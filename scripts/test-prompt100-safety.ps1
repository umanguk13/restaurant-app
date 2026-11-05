$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'run-prompt100-browser.ps1'
$tokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($runner, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -ne 0) {
  throw 'The Prompt 100 runner could not be parsed.'
}
$names = @(
  'Assert-OwnedResource',
  'Assert-InventoryMatches',
  'Assert-InventoryDuringRun',
  'Assert-NoHostPortBindings',
  'Assert-IsolatedContainer',
  'Get-TopologyEvidence'
)
$definitions = $ast.FindAll({
  param($node)
  $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -in $names
}, $true)
if ($definitions.Count -ne $names.Count) {
  throw 'Expected Prompt 100 safety functions were not found.'
}
foreach ($definition in $definitions) {
  . ([scriptblock]::Create($definition.Extent.Text))
}

function Copy-Inventory {
  param($Inventory)
  return (ConvertFrom-Json -InputObject ($Inventory | ConvertTo-Json -Depth 10))
}

function Assert-Rejected {
  param([scriptblock]$Operation, [string]$Message)
  $rejected = $false
  try {
    & $Operation
  } catch {
    if ($_.Exception.Message -notlike "*$Message*") {
      throw
    }
    $rejected = $true
  }
  if (-not $rejected) {
    throw "Expected rejection containing '$Message'."
  }
}

$baseline = [pscustomobject]@{
  Containers = @([pscustomobject]@{ ID = 'baseline-container'; Names = 'existing'; State = 'running' })
  Networks = @('baseline-net')
  NetworkNames = @('baseline-net|bridge')
  Volumes = @('existing-volume')
  Images = @('sha256:existing')
  ImageTags = @('sha256:existing|existing:tag')
}
Assert-InventoryMatches -Expected $baseline -Actual (Copy-Inventory $baseline) -Phase 'Test'

$changed = Copy-Inventory $baseline
$changed.Networks = @()
Assert-Rejected { Assert-InventoryMatches -Expected $baseline -Actual $changed -Phase 'Test' } 'missing or changed'
$changed = Copy-Inventory $baseline
$changed.Images += 'sha256:unexpected'
Assert-Rejected { Assert-InventoryMatches -Expected $baseline -Actual $changed -Phase 'Test' } 'unexpected'
$changed = Copy-Inventory $baseline
$changed.ImageTags = @()
Assert-Rejected { Assert-InventoryMatches -Expected $baseline -Actual $changed -Phase 'Test' } 'missing or changed'
$changed = Copy-Inventory $baseline
$changed.Containers[0].State = 'exited'
Assert-Rejected { Assert-InventoryMatches -Expected $baseline -Actual $changed -Phase 'Test' } 'missing or changed'

$script:purposeLabel = 'prompt100-restaurant-outlet-browser'
$script:runId = 'test-run'
$script:projectName = 'restaurant-prompt100-browser'
$script:containerNames = @('owned-container')
$script:networkName = 'owned-network'
$script:volumeName = 'owned-volume'
$script:imageNames = @('owned-image:test-run')
$labels = [pscustomobject]@{
  'com.restaurant.test-purpose' = $purposeLabel
  'com.restaurant.prompt100-run-id' = $runId
  'com.docker.compose.project' = $projectName
}
$script:resources = @{
  'container/owned-container' = [pscustomobject]@{
    Id = 'owned-container-id'
    Name = '/owned-container'
    Config = [pscustomobject]@{ Labels = $labels }
    State = [pscustomobject]@{ Status = 'running' }
    HostConfig = [pscustomobject]@{ PublishAllPorts = $false; PortBindings = $null; Privileged = $false }
    NetworkSettings = [pscustomobject]@{ Networks = [pscustomobject]@{ 'owned-network' = [pscustomobject]@{} } }
    Mounts = @()
  }
  'network/owned-network' = [pscustomobject]@{
    Id = '1234567890abcdef'
    Labels = $labels
    Driver = 'bridge'
    Internal = $true
    Containers = [pscustomobject]@{ fixture = [pscustomobject]@{ Name = 'owned-container' } }
  }
  'volume/owned-volume' = [pscustomobject]@{ Labels = $labels; Driver = 'local'; Options = $null }
  'image/owned-image:test-run' = [pscustomobject]@{
    Id = 'sha256:owned'
    Config = [pscustomobject]@{ Labels = $labels }
  }
}
function Get-DockerResource {
  param([string]$Kind, [string]$Name)
  return $script:resources["$Kind/$Name"]
}
function Get-Inventory {
  return $script:currentInventory
}
$script:currentInventory = Copy-Inventory $baseline
$script:currentInventory.Containers += [pscustomobject]@{
  ID = 'owned-container-id'; Names = 'owned-container'; State = 'running'
}
$script:currentInventory.Networks += '1234567890ab'
$script:currentInventory.NetworkNames += '1234567890ab|owned-network'
$script:currentInventory.Volumes += 'owned-volume'
$script:currentInventory.Images += 'sha256:owned'
$script:currentInventory.ImageTags += 'sha256:owned|owned-image:test-run'
Assert-InventoryDuringRun -Before $baseline
$topology = Get-TopologyEvidence -Network $script:resources['network/owned-network']
if (-not $topology.Network.Internal -or $topology.Containers.Count -ne 1 -or
    $topology.Containers[0].Privileged -or $topology.Containers[0].HostPortBindings.Count -ne 0 -or
    $topology.Containers[0].Mounts.Count -ne 0 -or $topology.Volume.HasDriverOptions) {
  throw 'Sanitized topology evidence did not reflect the inspected resources.'
}
$converted = ConvertFrom-Json -InputObject '["001-first","002-second"]'
$plainNames = @($converted | ForEach-Object { [string]$_ })
$serialized = [ordered]@{ RequiredMigrations = $plainNames } | ConvertTo-Json -Compress
if ($serialized -ne '{"RequiredMigrations":["001-first","002-second"]}') {
  throw 'Migration evidence was not serialized as a plain JSON array.'
}

$script:currentInventory.Networks += 'unexpected-net'
Assert-Rejected { Assert-InventoryDuringRun -Before $baseline } 'unexpected'
$script:currentInventory.Networks = @($script:currentInventory.Networks | Where-Object { $_ -ne 'unexpected-net' })
$script:resources['image/owned-image:test-run'].Config.Labels = [pscustomobject]@{
  'com.restaurant.test-purpose' = $purposeLabel
  'com.restaurant.prompt100-run-id' = 'another-run'
}
Assert-Rejected { Assert-InventoryDuringRun -Before $baseline } 'not owned'
$script:resources['image/owned-image:test-run'].Config.Labels = $labels

$container = $script:resources['container/owned-container']
Assert-IsolatedContainer -name 'owned-container'
$container.HostConfig.PublishAllPorts = $true
Assert-Rejected { Assert-IsolatedContainer -name 'owned-container' } 'publishes exposed ports'
$container.HostConfig.PublishAllPorts = $false
$container.HostConfig.PortBindings = [pscustomobject]@{
  '5432/tcp' = @([pscustomobject]@{ HostPort = '15432' })
}
Assert-Rejected { Assert-IsolatedContainer -name 'owned-container' } 'publishes a host port'
$container.HostConfig.PortBindings = $null
$container.HostConfig.Privileged = $true
Assert-Rejected { Assert-IsolatedContainer -name 'owned-container' } 'privileged'
$container.HostConfig.Privileged = $false
$container.NetworkSettings.Networks = [pscustomobject]@{ bridge = [pscustomobject]@{} }
Assert-Rejected { Assert-IsolatedContainer -name 'owned-container' } 'not isolated'
$container.NetworkSettings.Networks = [pscustomobject]@{ 'owned-network' = [pscustomobject]@{} }
$container.Mounts = @([pscustomobject]@{ Type = 'bind'; Destination = '/var/run/docker.sock' })
Assert-Rejected { Assert-IsolatedContainer -name 'owned-container' } 'unexpected host or Docker-socket mount'

Write-Output 'Prompt 100 safety checks passed: exact inventory, ownership, network, privilege, ports, and mounts.'
