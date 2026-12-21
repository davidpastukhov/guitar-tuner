# Compares two replay runs (tests/out/replay.json) metric by metric, per instrument.
# Keep this file ASCII: PowerShell 5.1 misreads UTF-8 without BOM.
#
#   powershell -ExecutionPolicy Bypass -File tools\compare-replay.ps1 base.json tests\out\replay.json
#
# A metric is "worse" if it grew by more than its tolerance (all metrics: lower is better).
# Exit code: 0 - nothing worse, 1 - something worse.
param([Parameter(Mandatory = $true)][string]$Base, [Parameter(Mandatory = $true)][string]$New)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$a = $json.DeserializeObject([IO.File]::ReadAllText($Base)).data.instruments
$b = $json.DeserializeObject([IO.File]::ReadAllText($New)).data.instruments

# name -> tolerance (absolute)
$metrics = [ordered]@{
    wrongStrikes = 0; extraSwitches = 0; missed = 0; latencyMedian = 0.005; latencyP90 = 0.01
    spreadMedian = 0.05; spreadP90 = 0.1; errorMedian = 0.05
    loudRed = 0; loudMax = 1; redStarts = 0; redMax = 2; redHeldEpisodes = 0; redHeldSeconds = 0.02
    freezes = 0; freezeSeconds = 0.05; jumps = 0; smoothErrorMedian = 0.1; smoothErrorP90 = 0.3
    noiseEpisodes = 0; noiseSeconds = 0.05
}
$worse = 0
foreach ($instrument in $b.Keys) {
    if (-not $a.ContainsKey($instrument)) { continue }
    Write-Output "== $instrument"
    foreach ($name in $metrics.Keys) {
        $x = $a[$instrument][$name]; $y = $b[$instrument][$name]
        if ($null -eq $x -or $null -eq $y) { continue }
        $x = [double]$x; $y = [double]$y
        $mark = ''
        if ($y -gt $x + $metrics[$name] + 1e-9) { $mark = 'WORSE'; $worse++ }
        elseif ($y -lt $x - 1e-9) { $mark = 'better' }
        Write-Output ('{0,-18} {1,10:0.###} -> {2,10:0.###}  {3}' -f $name, $x, $y, $mark)
    }
}
if ($worse) { Write-Output "Worse: $worse"; exit 1 }
Write-Output 'Nothing worse.'
exit 0
