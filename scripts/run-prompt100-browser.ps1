param(
  [switch]$Execute,
  [string]$BaselineEvidencePath
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$composeFile = Join-Path $repositoryRoot 'infrastructure\docker\docker-compose.prompt100-browser.yml'
$projectName = 'restaurant-prompt100-browser'
$purposeLabel = 'prompt100-restaurant-outlet-browser'
$runId = [Guid]::NewGuid().ToString('N')
$containerNames = @(
  'restaurant_prompt100_postgres',
  'restaurant_prompt100_api',
  'restaurant_prompt100_frontend',
  'restaurant_prompt100_browser'
)
$networkName = 'restaurant_prompt100_internal'
$volumeName = 'restaurant_prompt100_data'
$imageNames = @(
  "restaurant-prompt100-api:$runId",
  "restaurant-prompt100-frontend:$runId",
  "restaurant-prompt100-browser:$runId"
)
$evidenceDirectory = Join-Path $repositoryRoot "docs\implementation-reports\evidence\PROMPT-100\$runId"

function Invoke-DockerCapture {
  param([string[]]$Arguments)

  $previousPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $effectiveArguments = if ($Arguments[0] -eq 'context') {
      @($Arguments)
    } else {
      @('--context', 'desktop-linux') + $Arguments
    }
    $output = & docker @effectiveArguments 2>&1
    $exitCode = $LASTEXITCODE
    [pscustomobject]@{
      ExitCode = $exitCode
      Output = (@($output | ForEach-Object { $_.ToString() }) -join [Environment]::NewLine).Trim()
    }
  } finally {
    $ErrorActionPreference = $previousPreference
  }
}

function Invoke-Docker {
  param(
    [string[]]$Arguments,
    [switch]$Quiet,
    [switch]$Stream
  )

  if ($Stream) {
    & docker --context desktop-linux @Arguments
    $streamExitCode = $LASTEXITCODE
    if ($streamExitCode -ne 0) {
      throw "docker $($Arguments -join ' ') failed with exit code $streamExitCode."
    }
    return
  }
  $result = Invoke-DockerCapture -Arguments $Arguments
  if ($result.ExitCode -ne 0) {
    throw "docker $($Arguments -join ' ') failed with exit code $($result.ExitCode): $($result.Output)"
  }
  if (-not $Quiet -and $result.Output) {
    Write-Host $result.Output
  }
  return $result.Output
}

function Get-DockerResource {
  param(
    [ValidateSet('container', 'network', 'volume', 'image')]
    [string]$Kind,
    [string]$Name
  )

  $result = Invoke-DockerCapture -Arguments @($Kind, 'inspect', $Name)
  if ($result.ExitCode -ne 0) {
    if ($result.Output -match "(?i)(no such (container|network|volume|image)|$Kind .*(not found|does not exist))") {
      return $null
    }
    throw "Unable to inspect Docker $Kind '$Name': $($result.Output)"
  }
  $items = $result.Output | ConvertFrom-Json
  return $items[0]
}

function Assert-OwnedResource {
  param(
    [string]$Kind,
    [string]$Name
  )

  $resource = Get-DockerResource -Kind $Kind -Name $Name
  if ($null -eq $resource) {
    throw "Expected task-owned Docker $Kind '$Name' is absent."
  }
  $labels = switch ($Kind) {
    'container' { $resource.Config.Labels }
    'image' { $resource.Config.Labels }
    default { $resource.Labels }
  }
  if ($labels.'com.restaurant.test-purpose' -ne $purposeLabel -or
      $labels.'com.restaurant.prompt100-run-id' -ne $runId) {
    throw "Docker $Kind '$Name' is not owned by this Prompt 100 execution."
  }
  return $resource
}

function Get-Inventory {
  $containers = @()
  $containerRows = Invoke-Docker -Arguments @(
    'container', 'ls', '-a', '--no-trunc', '--format', '{{json .}}'
  ) -Quiet
  if ($containerRows) {
    $containers = @($containerRows -split "`r?`n" | ForEach-Object {
      $_ | ConvertFrom-Json | Select-Object ID, Names, State
    })
  }
  $networks = @(Invoke-Docker -Arguments @('network', 'ls', '-q') -Quiet)
  $networkNames = @(Invoke-Docker -Arguments @('network', 'ls', '--format', '{{.ID}}|{{.Name}}') -Quiet)
  $volumes = @(Invoke-Docker -Arguments @('volume', 'ls', '-q') -Quiet)
  $images = @(Invoke-Docker -Arguments @('image', 'ls', '--no-trunc', '-q') -Quiet)
  $imageTags = @(Invoke-Docker -Arguments @(
    'image', 'ls', '--no-trunc', '--format', '{{.ID}}|{{.Repository}}:{{.Tag}}'
  ) -Quiet)
  [pscustomobject]@{
    Containers = $containers
    Networks = @($networks -split "`r?`n" | Where-Object { $_ })
    NetworkNames = @($networkNames -split "`r?`n" | Where-Object { $_ })
    Volumes = @($volumes -split "`r?`n" | Where-Object { $_ })
    Images = @($images -split "`r?`n" | Where-Object { $_ } | Sort-Object -Unique)
    ImageTags = @($imageTags -split "`r?`n" | Where-Object { $_ } | Sort-Object -Unique)
  }
}

function Assert-InventoryMatches {
  param($Expected, $Actual, [string]$Phase)

  foreach ($property in @('Containers', 'Networks', 'NetworkNames', 'Volumes', 'Images', 'ImageTags')) {
    if ($null -eq $Expected.PSObject.Properties[$property] -or
        $null -eq $Actual.PSObject.Properties[$property]) {
      throw "$Phase inventory is missing '$property'."
    }
  }
  $groups = @(
    @{
      Name = 'container'
      Expected = @($Expected.Containers | ForEach-Object { "$($_.ID)|$($_.Names)|$($_.State)" })
      Actual = @($Actual.Containers | ForEach-Object { "$($_.ID)|$($_.Names)|$($_.State)" })
    },
    @{ Name = 'network'; Expected = @($Expected.Networks); Actual = @($Actual.Networks) },
    @{ Name = 'network name'; Expected = @($Expected.NetworkNames); Actual = @($Actual.NetworkNames) },
    @{ Name = 'volume'; Expected = @($Expected.Volumes); Actual = @($Actual.Volumes) },
    @{ Name = 'image'; Expected = @($Expected.Images); Actual = @($Actual.Images) },
    @{ Name = 'image tag'; Expected = @($Expected.ImageTags); Actual = @($Actual.ImageTags) }
  )
  foreach ($group in $groups) {
    foreach ($value in $group.Expected) {
      if ($value -notin $group.Actual) {
        throw "$Phase Docker $($group.Name) '$value' is missing or changed."
      }
    }
    foreach ($value in $group.Actual) {
      if ($value -notin $group.Expected) {
        throw "$Phase Docker $($group.Name) '$value' is unexpected."
      }
    }
  }
}

function Assert-InventoryDuringRun {
  param($Before)

  $expected = [ordered]@{
    Containers = @($Before.Containers)
    Networks = @($Before.Networks)
    NetworkNames = @($Before.NetworkNames)
    Volumes = @($Before.Volumes)
    Images = @($Before.Images)
    ImageTags = @($Before.ImageTags)
  }
  foreach ($name in $containerNames) {
    $container = Get-DockerResource -Kind container -Name $name
    if ($null -ne $container) {
      $container = Assert-OwnedResource -Kind container -Name $name
      if ($container.Config.Labels.'com.docker.compose.project' -ne $projectName) {
        throw "Container '$name' has an unexpected Compose project owner."
      }
      $expected.Containers += [pscustomobject]@{
        ID = $container.Id
        Names = $name
        State = $container.State.Status
      }
    }
  }
  $network = Get-DockerResource -Kind network -Name $networkName
  if ($null -ne $network) {
    $network = Assert-OwnedResource -Kind network -Name $networkName
    $shortId = $network.Id.Substring(0, 12)
    $expected.Networks += $shortId
    $expected.NetworkNames += "$shortId|$networkName"
  }
  $volume = Get-DockerResource -Kind volume -Name $volumeName
  if ($null -ne $volume) {
    Assert-OwnedResource -Kind volume -Name $volumeName | Out-Null
    $expected.Volumes += $volumeName
  }
  foreach ($name in $imageNames) {
    $image = Get-DockerResource -Kind image -Name $name
    if ($null -ne $image) {
      $image = Assert-OwnedResource -Kind image -Name $name
      $expected.Images += $image.Id
      $expected.ImageTags += "$($image.Id)|$name"
    }
  }
  $current = Get-Inventory
  Assert-InventoryMatches -Expected ([pscustomobject]$expected) -Actual $current -Phase 'During execution'
}

function New-RandomSecret {
  param([int]$ByteCount = 48)

  $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $bytes = New-Object byte[] $ByteCount
    $generator.GetBytes($bytes)
    return [Convert]::ToBase64String($bytes)
  } finally {
    $generator.Dispose()
  }
}

function Assert-NoHostPortBindings {
  param($Container)

  if ($Container.HostConfig.PublishAllPorts) {
    throw "Container '$($Container.Name)' publishes exposed ports."
  }
  $bindings = $Container.HostConfig.PortBindings
  if ($null -eq $bindings) {
    return
  }
  foreach ($protocol in $bindings.PSObject.Properties) {
    foreach ($binding in @($protocol.Value)) {
      if ($null -ne $binding -and $binding.HostPort) {
        throw "Container '$($Container.Name)' publishes a host port."
      }
    }
  }
}

function Assert-IsolatedContainer {
  param([string]$name)
    $container = Assert-OwnedResource -Kind container -Name $name
    if ($container.Config.Labels.'com.docker.compose.project' -ne $projectName) {
      throw "Container '$name' has an unexpected Compose project owner."
    }
    Assert-NoHostPortBindings -Container $container
    if ($container.HostConfig.Privileged) {
      throw "Container '$name' is privileged."
    }
    $networks = @($container.NetworkSettings.Networks.PSObject.Properties.Name)
    if ($networks.Count -ne 1 -or $networks[0] -ne $networkName) {
      throw "Container '$name' is not isolated to the Prompt 100 private network."
    }
    if ($name -eq 'restaurant_prompt100_postgres') {
      $mounts = @($container.Mounts)
      if ($mounts.Count -ne 1 -or $mounts[0].Type -ne 'volume' -or
          $mounts[0].Name -ne $volumeName -or $mounts[0].Destination -ne '/var/lib/postgresql') {
        throw 'PostgreSQL has an unexpected mount; refusing to run acceptance.'
      }
    } elseif (@($container.Mounts | Where-Object {
        $_.Type -ne 'tmpfs' -or $name -ne 'restaurant_prompt100_browser' -or $_.Destination -ne '/tmp'
      }).Count -ne 0) {
      throw "Container '$name' has an unexpected host or Docker-socket mount."
    }
}

function Assert-DatabaseBoundary {
  $network = Assert-OwnedResource -Kind network -Name $networkName
  if (-not $network.Internal -or $network.Driver -ne 'bridge' -or
      $network.Labels.'com.docker.compose.project' -ne $projectName) {
    throw 'The Prompt 100 Docker network is not an internal bridge.'
  }
  $volume = Assert-OwnedResource -Kind volume -Name $volumeName
  if ($volume.Labels.'com.docker.compose.project' -ne $projectName -or
      $volume.Driver -ne 'local' -or
      ($null -ne $volume.Options -and @($volume.Options.PSObject.Properties).Count -ne 0)) {
    throw 'The Prompt 100 database volume has an unexpected Compose owner.'
  }
  Assert-IsolatedContainer -name 'restaurant_prompt100_postgres'
  return $network
}

function Assert-Topology {
  $network = Assert-DatabaseBoundary
  foreach ($name in $containerNames) {
    Assert-IsolatedContainer -name $name
  }

  $networkAttachments = @($network.Containers.PSObject.Properties)
  if ($networkAttachments.Count -ne 4) {
    throw "Expected exactly four task containers on the private network; observed $($networkAttachments.Count)."
  }
  $attachedNames = @($networkAttachments | ForEach-Object { $_.Value.Name.TrimStart('/') })
  foreach ($name in $containerNames) {
    if ($name -notin $attachedNames) {
      throw "Container '$name' is not attached to the expected internal network."
    }
  }
  $browser = Get-DockerResource -Kind container -Name 'restaurant_prompt100_browser'
  if (-not $browser.HostConfig.ReadonlyRootfs -or
      $browser.HostConfig.CapDrop -notcontains 'ALL' -or
      $browser.HostConfig.SecurityOpt -notcontains 'no-new-privileges:true' -or
      $browser.HostConfig.ShmSize -lt 536870912) {
    throw 'The browser container does not match the required restricted runtime settings.'
  }

  foreach ($imageName in $imageNames) {
    $image = Assert-OwnedResource -Kind image -Name $imageName
    if ($image.Config.Labels.'com.docker.compose.project' -and
        $image.Config.Labels.'com.restaurant.prompt100-run-id' -ne $runId) {
      throw "Image '$imageName' is not owned by this execution."
    }
  }
  return $network
}

function Get-TopologyEvidence {
  param($Network)

  $volume = Assert-OwnedResource -Kind volume -Name $volumeName
  $containers = @(foreach ($name in $containerNames) {
    $container = Assert-OwnedResource -Kind container -Name $name
    $portBindings = @()
    if ($null -ne $container.HostConfig.PortBindings) {
      foreach ($port in $container.HostConfig.PortBindings.PSObject.Properties) {
        foreach ($binding in @($port.Value)) {
          if ($null -ne $binding -and $binding.HostPort) {
            $portBindings += [pscustomobject]@{ ContainerPort = $port.Name; HostPort = $binding.HostPort }
          }
        }
      }
    }
    $tmpfs = @()
    if ($null -ne $container.HostConfig.Tmpfs) {
      $tmpfs = @($container.HostConfig.Tmpfs.PSObject.Properties.Name)
    }
    [pscustomobject]@{
      Name = $name
      Id = $container.Id
      State = $container.State.Status
      ComposeProject = $container.Config.Labels.'com.docker.compose.project'
      Networks = @($container.NetworkSettings.Networks.PSObject.Properties.Name)
      Privileged = [bool]$container.HostConfig.Privileged
      PublishAllPorts = [bool]$container.HostConfig.PublishAllPorts
      HostPortBindings = $portBindings
      Mounts = @($container.Mounts | ForEach-Object {
        [pscustomobject]@{ Type = $_.Type; Name = $_.Name; Destination = $_.Destination }
      })
      TmpfsDestinations = $tmpfs
      ReadonlyRootfs = [bool]$container.HostConfig.ReadonlyRootfs
      CapDrop = @($container.HostConfig.CapDrop)
      SecurityOpt = @($container.HostConfig.SecurityOpt)
    }
  })
  $images = @(foreach ($name in $imageNames) {
    $image = Assert-OwnedResource -Kind image -Name $name
    [pscustomobject]@{ Tag = $name; Id = $image.Id }
  })
  [pscustomobject]@{
    Network = [pscustomobject]@{
      Name = $networkName
      Id = $Network.Id
      Driver = $Network.Driver
      Internal = [bool]$Network.Internal
      ComposeProject = $Network.Labels.'com.docker.compose.project'
      AttachedContainers = @($Network.Containers.PSObject.Properties | ForEach-Object { $_.Value.Name.TrimStart('/') })
    }
    Volume = [pscustomobject]@{
      Name = $volumeName
      Driver = $volume.Driver
      ComposeProject = $volume.Labels.'com.docker.compose.project'
      HasDriverOptions = $null -ne $volume.Options -and @($volume.Options.PSObject.Properties).Count -ne 0
    }
    Containers = $containers
    Images = $images
  }
}

if (-not $Execute) {
  Write-Output 'Dry run only. Review the runner, then pass -Execute and -BaselineEvidencePath to provision the disposable environment.'
  exit 0
}

Set-Location $repositoryRoot
if ([string]::IsNullOrWhiteSpace($BaselineEvidencePath)) {
  throw 'An explicitly approved Docker baseline evidence file is required before provisioning.'
}
$baselinePath = (Resolve-Path -LiteralPath $BaselineEvidencePath).Path
$approvedBaseline = Get-Content -LiteralPath $baselinePath -Raw | ConvertFrom-Json
$context = Invoke-Docker -Arguments @('context', 'show') -Quiet
if ($context -ne 'desktop-linux') {
  throw "Docker context '$context' is not the previously verified desktop-linux context; no resources were changed."
}
$engine = Invoke-Docker -Arguments @('info', '--format', '{{.OSType}}|{{.ServerVersion}}') -Quiet
if ($engine -notmatch '^linux\|') {
  throw "Docker Linux engine health check failed: $engine"
}
if ($approvedBaseline.Purpose -ne $purposeLabel -or
    [string]::IsNullOrWhiteSpace($approvedBaseline.Approval) -or
    $approvedBaseline.Context -ne $context -or $approvedBaseline.Engine -ne $engine -or
    $null -eq $approvedBaseline.Inventory) {
  throw 'The approved baseline evidence does not match the Docker context, engine, or task.'
}
Write-Output "Docker context and engine verified: $context, $engine"

if (Test-Path $evidenceDirectory) {
  throw "Evidence directory already exists; refusing to overwrite it: $evidenceDirectory"
}
foreach ($name in $containerNames) {
  if ($null -ne (Get-DockerResource -Kind container -Name $name)) {
    throw "Container name collision '$name'; refusing to reuse or remove a pre-existing resource."
  }
}
if ($null -ne (Get-DockerResource -Kind network -Name $networkName)) {
  throw "Network name collision '$networkName'; refusing to reuse or remove a pre-existing resource."
}
if ($null -ne (Get-DockerResource -Kind volume -Name $volumeName)) {
  throw "Volume name collision '$volumeName'; refusing to reuse or remove a pre-existing resource."
}
foreach ($imageName in $imageNames) {
  if ($null -ne (Get-DockerResource -Kind image -Name $imageName)) {
    throw "Image tag collision '$imageName'; refusing to reuse or remove a pre-existing image."
  }
}

$initialInventory = Get-Inventory
Assert-InventoryMatches -Expected $approvedBaseline.Inventory -Actual $initialInventory -Phase 'Approved baseline'
Write-Output "Exact approved Docker baseline verified: $baselinePath"
$envKeys = @(
  'PROMPT100_RUN_ID',
  'PROMPT100_DB_PASSWORD',
  'PROMPT100_JWT_ACCESS_SECRET',
  'PROMPT100_JWT_REFRESH_SECRET',
  'PROMPT100_SYSTEM_IDENTIFIER',
  'PROMPT100_SERVER_ADDRESS'
)
$oldEnvironment = @{}
foreach ($key in $envKeys) {
  $oldEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
}
$taskResourcesMayExist = $false
$failure = $null
$cleanupErrors = @()
$testResult = $null
$identity = $null
$migrationOutput = $null
$requiredMigrations = @()
$appliedMigrations = @()
$topologyEvidence = $null

try {
  [Environment]::SetEnvironmentVariable('PROMPT100_RUN_ID', $runId, 'Process')
  [Environment]::SetEnvironmentVariable('PROMPT100_DB_PASSWORD', (New-RandomSecret), 'Process')
  [Environment]::SetEnvironmentVariable('PROMPT100_JWT_ACCESS_SECRET', (New-RandomSecret), 'Process')
  [Environment]::SetEnvironmentVariable('PROMPT100_JWT_REFRESH_SECRET', (New-RandomSecret), 'Process')

  Invoke-Docker -Arguments @('compose', '--project-name', $projectName, '--file', $composeFile, 'config', '--quiet') -Quiet | Out-Null
  Assert-InventoryMatches -Expected $initialInventory -Actual (Get-Inventory) -Phase 'Before provisioning'
  $taskResourcesMayExist = $true
  Invoke-Docker -Arguments @('compose', '--project-name', $projectName, '--file', $composeFile, 'build') -Stream
  Assert-InventoryDuringRun -Before $initialInventory

  $postgresStarted = Invoke-DockerCapture -Arguments @(
    'compose', '--project-name', $projectName, '--file', $composeFile, 'create', 'prompt100-postgres'
  )
  if ($postgresStarted.ExitCode -ne 0) {
    throw "PostgreSQL provisioning failed with exit code $($postgresStarted.ExitCode): $($postgresStarted.Output)"
  }
  Assert-DatabaseBoundary | Out-Null
  $postgres = Assert-OwnedResource -Kind container -Name 'restaurant_prompt100_postgres'
  Invoke-Docker -Arguments @('start', $postgres.Id) -Quiet | Out-Null
  $postgresHealth = $null
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    $postgres = Get-DockerResource -Kind container -Name 'restaurant_prompt100_postgres'
    if ($null -ne $postgres -and $postgres.State.Health.Status -eq 'healthy') {
      $postgresHealth = $postgres
      break
    }
    Start-Sleep -Seconds 2
  }
  if ($null -eq $postgresHealth) {
    throw 'The disposable PostgreSQL container did not become healthy within 120 seconds.'
  }
  Assert-OwnedResource -Kind container -Name 'restaurant_prompt100_postgres' | Out-Null
  $schemaQuery = "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
  $initialSchema = Invoke-Docker -Arguments @(
    'exec', 'restaurant_prompt100_postgres', 'psql', '-X', '-w', '-U', 'prompt100_runtime',
    '-d', 'restaurant_prompt100_acceptance', '-Atc', $schemaQuery
  ) -Quiet
  if ($initialSchema) {
    throw "Fresh PostgreSQL database was not empty before migrations: $initialSchema"
  }
  $identityQuery = "SELECT system_identifier::text, current_database(), current_user, current_setting('server_version_num') FROM pg_control_system()"
  $identity = Invoke-Docker -Arguments @(
    'exec', 'restaurant_prompt100_postgres', 'psql', '-X', '-w', '-U', 'prompt100_runtime',
    '-d', 'restaurant_prompt100_acceptance', '-Atc', $identityQuery
  ) -Quiet
  $postgresNetwork = $postgresHealth.NetworkSettings.Networks.PSObject.Properties[$networkName].Value
  $serverAddress = $postgresNetwork.IPAddress
  $identityFields = $identity -split '\|'
  if ($identityFields.Count -ne 4 -or
      $identityFields[1] -ne 'restaurant_prompt100_acceptance' -or
      $identityFields[2] -ne 'prompt100_runtime' -or
      $identityFields[0] -notmatch '^\d+$' -or
      $serverAddress -notmatch '^\d{1,3}(\.\d{1,3}){3}$' -or
      $identityFields[3] -notmatch '^18\d{4}$') {
    throw "Unexpected independently observed PostgreSQL identity: $identity"
  }
  [Environment]::SetEnvironmentVariable('PROMPT100_SYSTEM_IDENTIFIER', $identityFields[0], 'Process')
  [Environment]::SetEnvironmentVariable('PROMPT100_SERVER_ADDRESS', $serverAddress, 'Process')
  Write-Output "Disposable PostgreSQL identity verified: database=$($identityFields[1]), user=$($identityFields[2]), server=$serverAddress`:5432, version_num=$($identityFields[3]), system_identifier=$($identityFields[0])"
  Write-Output 'Initial application schema is empty.'
  Assert-InventoryDuringRun -Before $initialInventory

  $servicesStarted = Invoke-DockerCapture -Arguments @(
    'compose', '--project-name', $projectName, '--file', $composeFile, 'create', '--no-build', '--no-recreate',
    'prompt100-api', 'prompt100-frontend', 'prompt100-browser'
  )
  if ($servicesStarted.ExitCode -ne 0) {
    throw "Application topology provisioning failed with exit code $($servicesStarted.ExitCode): $($servicesStarted.Output)"
  }
  foreach ($name in $containerNames) {
    Assert-IsolatedContainer -name $name
  }
  foreach ($name in @('restaurant_prompt100_api', 'restaurant_prompt100_frontend', 'restaurant_prompt100_browser')) {
    $container = Assert-OwnedResource -Kind container -Name $name
    Invoke-Docker -Arguments @('start', $container.Id) -Quiet | Out-Null
    $ready = $false
    for ($attempt = 0; $attempt -lt 90; $attempt++) {
      $container = Get-DockerResource -Kind container -Name $name
      if ($null -ne $container -and $container.State.Status -eq 'running' -and
          ($null -eq $container.State.Health -or $container.State.Health.Status -eq 'healthy')) {
        $ready = $true
        break
      }
      if ($null -ne $container -and $container.State.Status -eq 'exited') {
        throw "Container '$name' exited before readiness: $($container.State.Error)"
      }
      Start-Sleep -Seconds 2
    }
    if (-not $ready) {
      throw "Container '$name' did not become ready within 180 seconds."
    }
  }
  $network = Assert-Topology
  $topologyEvidence = Get-TopologyEvidence -Network $network
  Assert-InventoryDuringRun -Before $initialInventory
  $migrationRegistryJson = Invoke-Docker -Arguments @(
    'exec', 'restaurant_prompt100_api', 'node', '-e',
    "process.stdout.write(JSON.stringify(require('./dist/server/infrastructure/database/migration-runner').migrations.map(m=>m.name).sort()))"
  ) -Quiet
  $requiredMigrations = ConvertFrom-Json -InputObject $migrationRegistryJson
  if ($requiredMigrations -isnot [array] -or $requiredMigrations.Count -ne 36 -or
      @($requiredMigrations | Sort-Object -Unique).Count -ne 36 -or
      @($requiredMigrations | Where-Object { $_ -isnot [string] -or $_ -notmatch '^\d{3}-[a-z0-9-]+$' }).Count -ne 0) {
    throw 'The deployed migration registry does not contain 36 unique, valid migration names.'
  }
  $requiredMigrations = @($requiredMigrations | ForEach-Object { [string]$_ })
  $migrationRows = Invoke-Docker -Arguments @(
    'exec', 'restaurant_prompt100_postgres', 'psql', '-X', '-w', '-U', 'prompt100_runtime',
    '-d', 'restaurant_prompt100_acceptance', '-Atc', 'SELECT name FROM schema_migrations ORDER BY name'
  ) -Quiet
  $appliedMigrations = @($migrationRows -split "`r?`n" | Where-Object { $_ })
  if ($appliedMigrations.Count -ne 36 -or
      @(Compare-Object -ReferenceObject $requiredMigrations -DifferenceObject $appliedMigrations).Count -ne 0) {
    throw 'Applied PostgreSQL migrations do not exactly match the deployed repository migration registry.'
  }
  $migrationOutput = "$($appliedMigrations.Count)|$($appliedMigrations[0])|$($appliedMigrations[-1])"
  $migrationRegistryEncoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($migrationRegistryJson))
  Write-Output "Repository migration evidence: count=$($appliedMigrations.Count), first=$($appliedMigrations[0]), last=$($appliedMigrations[-1]); all names matched."
  Write-Output "Private network verified: internal=$($network.Internal), attached containers=$(@($network.Containers.PSObject.Properties).Count), PostgreSQL host ports=none."

  $frontendCheck = Invoke-DockerCapture -Arguments @(
    'exec', 'restaurant_prompt100_browser', 'node', '-e',
    "fetch(process.env.BASE_URL).then(r=>{if(!r.ok)process.exit(1);return r.text()}).then(t=>{if(!t.includes('window.__RESTAURANT_APP_CONFIG__'))process.exit(2);console.log('Frontend reachable through private network')}).catch(e=>{console.error(e.message);process.exit(3)})"
  )
  if ($frontendCheck.ExitCode -ne 0) {
    throw "Browser-to-frontend topology check failed: $($frontendCheck.Output)"
  }
  Write-Output $frontendCheck.Output

  $testResult = Invoke-DockerCapture -Arguments @(
    'exec', '--env', "PROMPT100_EXPECTED_MIGRATIONS_B64=$migrationRegistryEncoded",
    'restaurant_prompt100_browser', 'npm', 'test'
  )
  if ($testResult.Output) {
    Write-Host $testResult.Output
  }
  if ($testResult.ExitCode -ne 0) {
    throw "Playwright browser acceptance failed with exit code $($testResult.ExitCode)."
  }
  if ($testResult.Output -notmatch '(?m)^\s*12 passed\b') {
    throw "Playwright did not confirm all 12 acceptance tests passed: $($testResult.Output)"
  }
  Write-Output 'Playwright browser result: 12 passed, 0 failed.'

  $network = Assert-Topology
  $topologyEvidence = Get-TopologyEvidence -Network $network
  Assert-InventoryDuringRun -Before $initialInventory
} catch {
  $failure = $_.Exception.Message
  Write-Host "Prompt 100 runtime error: $failure"
} finally {
  [IO.Directory]::CreateDirectory($evidenceDirectory) | Out-Null
  if ($null -ne $testResult) {
    [IO.File]::WriteAllText((Join-Path $evidenceDirectory 'browser-output.txt'), $testResult.Output)
    try {
      $browser = Assert-OwnedResource -Kind container -Name 'restaurant_prompt100_browser'
      $exportScript = "const fs=require('fs'),p=require('path'),root='/tmp/prompt100-evidence',files=[];function walk(dir){for(const name of fs.readdirSync(dir)){const full=p.join(dir,name),s=fs.lstatSync(full);if(s.isDirectory())walk(full);else if(s.isFile()&&/\.(json|png)$/.test(name))files.push({name:p.relative(root,full),data:fs.readFileSync(full).toString('base64')});}}walk(root);console.log(JSON.stringify(files));"
      $exported = Invoke-Docker -Arguments @('exec', $browser.Id, 'node', '-e', $exportScript) -Quiet
      $exportedFiles = ConvertFrom-Json -InputObject $exported
      foreach ($file in $exportedFiles) {
        if ($file.name -match '(^|[\\/])\.\.?([\\/]|$)' -or [IO.Path]::IsPathRooted($file.name)) {
          throw 'Browser evidence export contains an invalid relative path.'
        }
        $target = Join-Path $evidenceDirectory $file.name.Replace('/', '\')
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
        [IO.File]::WriteAllBytes($target, [Convert]::FromBase64String($file.data))
      }
      if ($testResult.ExitCode -eq 0) {
        foreach ($expectedFile in @('results.json', 'database.json', '01-authenticated-restaurant-list.png', '04-created-restaurant-detail.png')) {
          if (-not (Test-Path (Join-Path $evidenceDirectory $expectedFile) -PathType Leaf)) {
            throw "Required browser evidence was not exported: $expectedFile"
          }
        }
      }
    } catch {
      $cleanupErrors += "Browser evidence collection: $($_.Exception.Message)"
    }
  }
  if ($taskResourcesMayExist) {
    foreach ($name in $containerNames) {
      try {
        $resource = Get-DockerResource -Kind container -Name $name
        if ($null -ne $resource) {
          Assert-OwnedResource -Kind container -Name $name | Out-Null
          Invoke-Docker -Arguments @('container', 'rm', '--force', $resource.Id) -Quiet | Out-Null
        }
      } catch {
        $cleanupErrors += "Container cleanup '$name': $($_.Exception.Message)"
      }
    }
    foreach ($name in @($networkName, $volumeName)) {
      $kind = if ($name -eq $networkName) { 'network' } else { 'volume' }
      try {
        $resource = Get-DockerResource -Kind $kind -Name $name
        if ($null -ne $resource) {
          Assert-OwnedResource -Kind $kind -Name $name | Out-Null
          if ($kind -eq 'network' -and @($resource.Containers.PSObject.Properties).Count -ne 0) {
            throw 'Task network has remaining attachments; refusing removal.'
          }
          $verb = if ($kind -eq 'network') { 'network' } else { 'volume' }
          Invoke-Docker -Arguments @($verb, 'rm', $name) -Quiet | Out-Null
        }
      } catch {
        $cleanupErrors += "$kind cleanup '$name': $($_.Exception.Message)"
      }
    }
    foreach ($name in $imageNames) {
      try {
        $image = Get-DockerResource -Kind image -Name $name
        if ($null -ne $image) {
          Assert-OwnedResource -Kind image -Name $name | Out-Null
          Invoke-Docker -Arguments @('image', 'rm', $name) -Quiet | Out-Null
        }
      } catch {
        $cleanupErrors += "Image cleanup '$name': $($_.Exception.Message)"
      }
    }
    foreach ($name in $containerNames) {
      if ($null -ne (Get-DockerResource -Kind container -Name $name)) {
        $cleanupErrors += "Task container remains after cleanup: $name"
      }
    }
    foreach ($kindName in @(@('network', $networkName), @('volume', $volumeName))) {
      if ($null -ne (Get-DockerResource -Kind $kindName[0] -Name $kindName[1])) {
        $cleanupErrors += "Task $($kindName[0]) remains after cleanup: $($kindName[1])"
      }
    }
    foreach ($name in $imageNames) {
      if ($null -ne (Get-DockerResource -Kind image -Name $name)) {
        $cleanupErrors += "Task image remains after cleanup: $name"
      }
    }
  }
  foreach ($key in $envKeys) {
    [Environment]::SetEnvironmentVariable($key, $oldEnvironment[$key], 'Process')
  }
  try {
    $finalInventory = Get-Inventory
    Assert-InventoryMatches -Expected $initialInventory -Actual $finalInventory -Phase 'Post-cleanup'
  } catch {
    $cleanupErrors += "Pre-existing inventory verification: $($_.Exception.Message)"
  }
  $evidence = [ordered]@{
    RunId = $runId
    BaselineEvidencePath = $baselinePath
    Context = $context
    Engine = $engine
    DatabaseIdentity = $identity
    Migrations = $migrationOutput
    RequiredMigrations = $requiredMigrations
    AppliedMigrations = $appliedMigrations
    Topology = $topologyEvidence
    BrowserExitCode = if ($null -eq $testResult) { $null } else { $testResult.ExitCode }
    Failure = $failure
    CleanupErrors = $cleanupErrors
    Before = $initialInventory
    After = $finalInventory
  }
  $json = ($evidence | ConvertTo-Json -Depth 10) + [Environment]::NewLine
  [IO.File]::WriteAllText((Join-Path $evidenceDirectory 'runtime.json'), $json, (New-Object Text.UTF8Encoding($false)))
  Write-Output "Runtime and browser evidence: $evidenceDirectory"
}

if ($cleanupErrors.Count -gt 0) {
  throw "Ownership-checked cleanup or resource verification failed: $($cleanupErrors -join '; ')"
}
Write-Output "Ownership-checked cleanup verified: all Prompt 100 containers, network, volume, and images absent; pre-existing Docker resources preserved (containers=$($initialInventory.Containers.Count), networks=$($initialInventory.Networks.Count), volumes=$($initialInventory.Volumes.Count), image_ids=$($initialInventory.Images.Count))."
if ($failure) {
  throw $failure
}
Write-Output 'Prompt 100 isolated browser runtime completed successfully.'
