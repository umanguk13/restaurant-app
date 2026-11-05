param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[0-9a-f]{32}$')]
  [string]$RunId,
  [Parameter(Mandatory = $true)]
  [string]$BaselineEvidencePath,
  [ValidatePattern('^[a-z0-9][a-z0-9-]*\.json$')]
  [string]$EvidenceName = 'cleanup-verification.json'
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$baselinePath = (Resolve-Path -LiteralPath $BaselineEvidencePath).Path
$baseline = Get-Content -LiteralPath $baselinePath -Raw | ConvertFrom-Json
if ($baseline.Purpose -ne 'prompt100-restaurant-outlet-browser' -or
    [string]::IsNullOrWhiteSpace($baseline.Approval) -or
    $baseline.Context -ne 'desktop-linux' -or $null -eq $baseline.Inventory) {
  throw 'The supplied evidence is not an approved Prompt 100 Docker baseline.'
}
foreach ($property in @('Containers', 'Networks', 'NetworkNames', 'Volumes', 'Images', 'ImageTags')) {
  if ($null -eq $baseline.Inventory.PSObject.Properties[$property] -or
      $null -eq $baseline.Inventory.$property) {
    throw "The approved baseline is missing '$property'."
  }
}
$evidenceDirectory = Join-Path $repositoryRoot "docs\implementation-reports\evidence\PROMPT-100\$RunId"
if (-not (Test-Path -LiteralPath $evidenceDirectory -PathType Container)) {
  throw 'The Prompt 100 run evidence directory does not exist.'
}
$runtimePath = Join-Path $evidenceDirectory 'runtime.json'
if (-not (Test-Path -LiteralPath $runtimePath -PathType Leaf)) {
  throw 'The Prompt 100 runtime evidence does not exist.'
}
$runtime = Get-Content -LiteralPath $runtimePath -Raw | ConvertFrom-Json
if ($runtime.RunId -ne $RunId -or $runtime.BaselineEvidencePath -ne $baselinePath) {
  throw 'The runtime evidence does not match the requested run and approved baseline.'
}
$evidencePath = Join-Path $evidenceDirectory $EvidenceName
if (Test-Path -LiteralPath $evidencePath) {
  throw 'Independent cleanup evidence already exists; refusing to overwrite it.'
}

function Invoke-DockerRead {
  param([string[]]$Arguments)
  $previousPreference = $ErrorActionPreference
  try {
    $ErrorActionPreference = 'Continue'
    $output = & docker @Arguments 2>&1
    if ($LASTEXITCODE -ne 0) {
      throw "Read-only Docker inspection failed (operation=$($Arguments -join ' '), exit=$LASTEXITCODE)."
    }
    return @($output | ForEach-Object { $_.ToString() })
  } finally {
    $ErrorActionPreference = $previousPreference
  }
}

$context = Invoke-DockerRead -Arguments @('context', 'show')
$engine = Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'info', '--format', '{{.OSType}}|{{.ServerVersion}}')
$rows = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'container', 'ls', '-a', '--no-trunc', '--format', '{{json .}}'))
$containers = @($rows | ForEach-Object { $_ | ConvertFrom-Json | Select-Object ID, Names, State })
$networks = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'network', 'ls', '-q') | Sort-Object)
$networkNames = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'network', 'ls', '--format', '{{.ID}}|{{.Name}}') | Sort-Object)
$volumes = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'volume', 'ls', '-q') | Sort-Object)
$images = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'image', 'ls', '--no-trunc', '-q') | Sort-Object -Unique)
$imageTags = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'image', 'ls', '--no-trunc', '--format', '{{.ID}}|{{.Repository}}:{{.Tag}}') | Sort-Object -Unique)
$label = "label=com.restaurant.prompt100-run-id=$RunId"
$ownedContainers = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'container', 'ls', '-a', '--no-trunc', '--filter', $label, '--format', '{{.ID}}|{{.Names}}'))
$ownedNetworks = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'network', 'ls', '--no-trunc', '--filter', $label, '--format', '{{.ID}}|{{.Name}}'))
$ownedVolumes = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'volume', 'ls', '--filter', $label, '--format', '{{.Name}}'))
$ownedImages = @(Invoke-DockerRead -Arguments @('--context', 'desktop-linux', 'image', 'ls', '--no-trunc', '--filter', $label, '--format', '{{.ID}}|{{.Repository}}:{{.Tag}}'))

$actual = [ordered]@{
  Containers = $containers
  Networks = $networks
  NetworkNames = $networkNames
  Volumes = $volumes
  Images = $images
  ImageTags = $imageTags
}
$sets = @(
  @{
    Name = 'containers'
    Expected = @($baseline.Inventory.Containers | ForEach-Object { "$($_.ID)|$($_.Names)|$($_.State)" })
    Actual = @($containers | ForEach-Object { "$($_.ID)|$($_.Names)|$($_.State)" })
  },
  @{ Name = 'networks'; Expected = @($baseline.Inventory.Networks); Actual = $networks },
  @{ Name = 'network names'; Expected = @($baseline.Inventory.NetworkNames); Actual = $networkNames },
  @{ Name = 'volumes'; Expected = @($baseline.Inventory.Volumes); Actual = $volumes },
  @{ Name = 'images'; Expected = @($baseline.Inventory.Images); Actual = $images },
  @{ Name = 'image tags'; Expected = @($baseline.Inventory.ImageTags); Actual = $imageTags }
)
$differences = @()
foreach ($set in $sets) {
  foreach ($value in $set.Expected) {
    if ($value -notin $set.Actual) { $differences += "$($set.Name) missing or changed: $value" }
  }
  foreach ($value in $set.Actual) {
    if ($value -notin $set.Expected) { $differences += "$($set.Name) unexpected: $value" }
  }
}
if ($context -ne $baseline.Context -or $engine -ne $baseline.Engine) {
  $differences += 'Docker context or engine differs from the approved baseline.'
}
foreach ($group in @(
  @{ Name = 'container'; Values = $ownedContainers },
  @{ Name = 'network'; Values = $ownedNetworks },
  @{ Name = 'volume'; Values = $ownedVolumes },
  @{ Name = 'image'; Values = $ownedImages }
)) {
  foreach ($value in $group.Values) { $differences += "Run-owned $($group.Name) remains: $value" }
}
$fixedNames = @('restaurant_prompt100_postgres', 'restaurant_prompt100_api', 'restaurant_prompt100_frontend', 'restaurant_prompt100_browser')
foreach ($container in $containers) {
  if ($container.Names -in $fixedNames) { $differences += "Task container name remains: $($container.Names)" }
}
if (@($networkNames | Where-Object { $_ -match '\|restaurant_prompt100_internal$' }).Count -ne 0) {
  $differences += 'Task network name remains.'
}
if ('restaurant_prompt100_data' -in $volumes) { $differences += 'Task volume name remains.' }
foreach ($kind in @('api', 'frontend', 'browser')) {
  if (@($imageTags | Where-Object { $_ -like "*|restaurant-prompt100-$kind`:$RunId" }).Count -ne 0) {
    $differences += "Task image tag remains: $kind"
  }
}

$outcome = if ($differences.Count -eq 0) { 'PASS' } else { 'FAIL' }
$evidence = [ordered]@{
  RunId = $RunId
  VerifiedAt = (Get-Date).ToString('o')
  Verification = 'Independent read-only Docker inventory and ownership-label queries'
  Outcome = $outcome
  ApprovedBaseline = $baselinePath
  PriorBaselineDiscrepancy = $baseline.PriorBaselineDiscrepancy
  Context = $context
  Engine = $engine
  Differences = $differences
  OwnedContainers = $ownedContainers
  OwnedNetworks = $ownedNetworks
  OwnedVolumes = $ownedVolumes
  OwnedImages = $ownedImages
  Actual = $actual
}
$stream = New-Object IO.FileStream($evidencePath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
try {
  $writer = New-Object IO.StreamWriter($stream, (New-Object Text.UTF8Encoding($false)))
  try {
    $writer.Write(($evidence | ConvertTo-Json -Depth 10))
    $writer.WriteLine()
  } finally {
    $writer.Dispose()
  }
} finally {
  $stream.Dispose()
}
Write-Output "Independent cleanup verification: $outcome; discrepancies=$($differences.Count); run-owned containers=$($ownedContainers.Count), networks=$($ownedNetworks.Count), volumes=$($ownedVolumes.Count), images=$($ownedImages.Count)."
Write-Output "Evidence: $evidencePath"
if ($differences.Count -ne 0) {
  throw "Independent Docker cleanup verification failed: $($differences -join '; ')"
}
