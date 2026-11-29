[CmdletBinding()]
param([ValidateRange(5, 120)][int] $Seconds = 25, [switch] $Legacy)

$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'native\TrackerProbe.cs'
$actionSource = Join-Path $PSScriptRoot 'native\SteamVrActionProbe.cs'
$manifest = Join-Path $PSScriptRoot 'native\actions\actions.json'
$library = Join-Path $PSScriptRoot 'native\vendor\openvr_api.dll'
$reportPath = Join-Path $PSScriptRoot ('tracker-report-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.txt')

try {
    foreach ($file in @($source, $actionSource, $manifest, $library)) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) {
            throw 'Extract the entire ZIP before opening Test-Tracker.cmd.'
        }
    }
    Write-Host 'Leave SteamVR running, with both original controllers turned off.'
    Write-Host 'Exit browser VR and the SteamVR dashboard before starting.'
    [void](Read-Host 'When the tracker shows connected in SteamVR, press Enter to begin')
    Add-Type -LiteralPath @($source, $actionSource)
    $actionPath = if ($Legacy) { '' } else { $manifest }
    $report = [TrackerProbe]::Run($library, $Seconds, $actionPath)
} catch {
    $report = 'Tracker diagnostic could not complete: ' + $_.Exception.Message
    Write-Host $report
} finally {
    Set-Content -LiteralPath $reportPath -Encoding UTF8 -Value $report
    Write-Host "Report saved: $reportPath"
}
