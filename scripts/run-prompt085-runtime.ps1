[CmdletBinding()]
param(
  [switch]$Execute,
  [switch]$AuthContext
)

$ErrorActionPreference = 'Stop'
if (-not $Execute) { throw 'Explicit opt-in required: pass -Execute to create and remove disposable Prompt 085 resources.' }
$project = 'restaurant-prompt085-aggregator'
$purpose = 'prompt085-aggregator-runtime'
$networkName = 'restaurant_prompt085_internal'
$volumeName = 'restaurant_prompt085_claim_fencing_data'
$imageName = 'restaurant-prompt085-runtime:local'
$compose = Join-Path $PSScriptRoot '..\infrastructure\docker\docker-compose.prompt085-aggregator-runtime.yml'
$owned = @{}
$savedEnvironment = @{}
$variables = @('PROMPT085_DB_PASSWORD', 'PROMPT085_RESOURCES_VERIFIED', 'PROMPT085_POSTGRES_CONTAINER_ID', 'PROMPT085_SERVER_ADDRESS', 'PROMPT085_SYSTEM_IDENTIFIER', 'PROMPT085_AUTH_CONTEXT_RUNTIME')
foreach ($name in $variables) { $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }

function Invoke-Docker {
  $ErrorActionPreference = 'Continue'
  $Arguments = $args
  & docker @Arguments 2>&1 | ForEach-Object { $_.ToString() }
  if ($LASTEXITCODE -ne 0) { throw "Docker command failed (operation=$($Arguments[0]), exit=$LASTEXITCODE)." }
}
function Read-Resource {
  param([string]$Kind, [string]$Name)
  $ErrorActionPreference = 'Continue'
  $json = & docker $Kind inspect $Name 2>&1
  if ($LASTEXITCODE -ne 0) {
    $message = ($json | ForEach-Object { $_.ToString() }) -join "`n"
    if ($message -match '(?i)no such (container|object|image|network|volume)|network .+ not found') { return $null }
    throw "Cannot verify $Kind resource $Name; refusing to treat an inspection failure as absence."
  }
  return ($json | ConvertFrom-Json)[0]
}
function Assert-Owner {
  param($Resource, [string]$Kind)
  $labels = $Resource.Labels
  if ($Kind -eq 'container') { $labels = $Resource.Config.Labels }
  if ($labels.'com.docker.compose.project' -ne $project -or $labels.'com.restaurant.test-purpose' -ne $purpose) {
    throw "Unexpected $Kind resource owner; refusing execution or cleanup."
  }
}
function Assert-Container {
  param($Container, [string]$Service)
  Assert-Owner $Container 'container'
  $networks = @($Container.NetworkSettings.Networks.PSObject.Properties.Name)
  $bindings = @($Container.HostConfig.PortBindings.PSObject.Properties)
  if ($Container.Config.Labels.'com.docker.compose.service' -ne $Service -or
    $networks.Count -ne 1 -or $networks[0] -ne $networkName -or
    $bindings.Count -ne 0 -or $Container.HostConfig.Privileged) {
    throw 'Container service, network, port publishing, or privilege check failed.'
  }
}

Push-Location (Join-Path $PSScriptRoot '..')
try {
  Invoke-Docker @('info', '--format', 'Docker engine={{.ServerVersion}} os={{.OSType}}')
  foreach ($entry in @(
    @('container', 'restaurant_prompt085_postgres'), @('container', 'restaurant_prompt085_runner'),
    @('network', $networkName), @('volume', $volumeName), @('image', $imageName)
  )) {
    if (Read-Resource $entry[0] $entry[1]) { throw "Task resource already exists: $($entry[1]); refusing reuse." }
  }
  $bytes = New-Object byte[] 32
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $random.GetBytes($bytes); $env:PROMPT085_DB_PASSWORD = [Convert]::ToBase64String($bytes) }
  finally { $random.Dispose() }
  $env:PROMPT085_RESOURCES_VERIFIED = '0'
  $env:PROMPT085_SYSTEM_IDENTIFIER = ''
  $env:PROMPT085_SERVER_ADDRESS = ''
  $env:PROMPT085_POSTGRES_CONTAINER_ID = ''
  $env:PROMPT085_AUTH_CONTEXT_RUNTIME = if ($AuthContext) { '1' } else { '0' }
  Invoke-Docker @('compose', '-f', $compose, 'config', '--quiet')
  Invoke-Docker @('compose', '-f', $compose, 'build', 'runner')
  $image = Read-Resource 'image' $imageName
  if ($image.Config.Labels.'com.restaurant.test-purpose' -ne $purpose) { throw 'Unexpected runner image purpose.' }
  $owned.image = $image.Id

  Invoke-Docker @('compose', '-f', $compose, 'create', 'prompt085-postgres')
  $db = Read-Resource 'container' 'restaurant_prompt085_postgres'
  Assert-Container $db 'prompt085-postgres'
  $owned.postgres = $db.Id
  $network = Read-Resource 'network' $networkName
  Assert-Owner $network 'network'
  if (-not $network.Internal -or $network.Driver -ne 'bridge') { throw 'Task network is not an internal bridge.' }
  $owned.network = $network.Id
  $volume = Read-Resource 'volume' $volumeName
  Assert-Owner $volume 'volume'
  $owned.volume = $volume.Name
  if (@($db.Mounts).Count -ne 1 -or $db.Mounts[0].Type -ne 'volume' -or
    $db.Mounts[0].Name -ne $volumeName -or $db.Mounts[0].Destination -ne '/var/lib/postgresql') {
    throw 'Unexpected PostgreSQL data mount.'
  }
  Invoke-Docker @('start', $db.Id)
  $healthy = $false
  for ($i = 0; $i -lt 60; $i++) {
    $db = Read-Resource 'container' $owned.postgres
    if ($db.State.Health.Status -eq 'healthy') { $healthy = $true; break }
    if ($db.State.Status -eq 'exited') { throw 'Disposable PostgreSQL exited during initialization.' }
    Start-Sleep -Seconds 2
  }
  if (-not $healthy) { throw 'Disposable PostgreSQL did not become healthy.' }
  Assert-Container $db 'prompt085-postgres'
  $identity = Invoke-Docker @('exec', $db.Id, 'psql', '-X', '-w', '-U', 'prompt085_runtime', '-d', 'restaurant_prompt085_claim_fencing', '-Atc',
    "SELECT current_database() || '|' || current_user || '|' || (SELECT system_identifier::text FROM pg_control_system())")
  if ($identity -notmatch '^restaurant_prompt085_claim_fencing\|prompt085_runtime\|(\d+)$') { throw 'Unexpected container-side PostgreSQL identity.' }
  $env:PROMPT085_SYSTEM_IDENTIFIER = $Matches[1]
  $env:PROMPT085_SERVER_ADDRESS = $db.NetworkSettings.Networks.$networkName.IPAddress
  $env:PROMPT085_POSTGRES_CONTAINER_ID = $db.Id
  $env:PROMPT085_RESOURCES_VERIFIED = '1'
  Write-Output "Verified PostgreSQL container=$($db.Id); database=restaurant_prompt085_claim_fencing; user=prompt085_runtime; address=$($env:PROMPT085_SERVER_ADDRESS):5432; system-id=$($env:PROMPT085_SYSTEM_IDENTIFIER); internal=true; published-ports=none"

  Invoke-Docker @('compose', '-f', $compose, 'create', '--no-build', 'runner')
  $runner = Read-Resource 'container' 'restaurant_prompt085_runner'
  Assert-Container $runner 'runner'
  $owned.runner = $runner.Id
  if ($runner.Image -ne $owned.image -or -not $runner.HostConfig.ReadonlyRootfs -or
    @($runner.Mounts | Where-Object { $_.Type -ne 'tmpfs' }).Count -ne 0) {
    throw 'Unexpected runner image, filesystem or mounts.'
  }
  Invoke-Docker @('start', $runner.Id)
  $attachments = @( (Read-Resource 'network' $networkName).Containers.PSObject.Properties.Name )
  if ($attachments.Count -ne 2 -or $attachments -notcontains $owned.postgres -or $attachments -notcontains $owned.runner) {
    throw 'Unexpected container attached to the task network.'
  }
  Write-Output 'Verified runner image, project/purpose/service labels, internal-only network and no source/host/Docker-socket mounts.'
  Invoke-Docker @('exec', $runner.Id, 'node', '--import', 'tsx', 'server/tests/helpers/prompt085-runner.ts')
  Write-Output 'Prompt 085 PostgreSQL runner completed successfully.'
} finally {
  try {
    foreach ($key in @('runner', 'postgres')) {
      if ($owned.ContainsKey($key)) {
        $container = Read-Resource 'container' $owned[$key]
        if ($container) {
          Assert-Owner $container 'container'
          Invoke-Docker @('rm', '--force', $owned[$key])
        }
      }
    }
    if ($owned.ContainsKey('network')) {
      $network = Read-Resource 'network' $owned.network
      if ($network) {
        Assert-Owner $network 'network'
        if (@($network.Containers.PSObject.Properties).Count -ne 0) { throw 'Task network still has attachments; cleanup refused.' }
        Invoke-Docker @('network', 'rm', $owned.network)
      }
    }
    if ($owned.ContainsKey('volume')) {
      $volume = Read-Resource 'volume' $owned.volume
      if ($volume) { Assert-Owner $volume 'volume'; Invoke-Docker @('volume', 'rm', $owned.volume) }
    }
    if ($owned.ContainsKey('image')) {
      $image = Read-Resource 'image' $imageName
      if ($image) {
        if ($image.Id -ne $owned.image -or $image.Config.Labels.'com.restaurant.test-purpose' -ne $purpose) { throw 'Runner image identity changed; cleanup refused.' }
        Invoke-Docker @('image', 'rm', $imageName)
      }
    }
    foreach ($entry in @(
      @('container', 'restaurant_prompt085_postgres'), @('container', 'restaurant_prompt085_runner'),
      @('network', $networkName), @('volume', $volumeName), @('image', $imageName)
    )) {
      if (Read-Resource $entry[0] $entry[1]) { throw "Task resource remains: $($entry[1]). Inspect ownership before cleanup." }
    }
    Write-Output 'Verified task containers, volume, network and runner image absent after cleanup.'
  } finally {
    foreach ($name in $variables) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process') }
    Pop-Location
  }
}
