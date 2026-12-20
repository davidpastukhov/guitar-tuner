# Runs test pages in a headless browser and prints their results. No human needed.
# Keep this file ASCII: PowerShell 5.1 misreads UTF-8 without BOM.
#
#   powershell -ExecutionPolicy Bypass -File tools\run-tests.ps1                  # tests/pitch.html
#   powershell -ExecutionPolicy Bypass -File tools\run-tests.ps1 pitch replay     # several pages
#   powershell -ExecutionPolicy Bypass -File tools\run-tests.ps1 replay -Query "only=dad"
#
# Each page is opened as tests/<name>.html?report and sends its results to POST /__report
# (see tests/report.js). Results go to tests/out/<name>.json and tests/out/<name>.md;
# the Markdown is also printed. Exit code: 0 - all passed, 1 - failures, 2 - page error or timeout.
param(
    [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
    [string[]]$Pages = @('pitch'),
    [string]$Query = '',
    [int]$Port = 8765,
    [int]$TimeoutSec = 1200,
    [string]$Browser = '',
    [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$outDir = Join-Path $root 'tests\out'
New-Item -ItemType Directory -Force $outDir | Out-Null
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue

function Find-Browser {
    if ($Browser) { return $Browser }
    $candidates = @(
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
    )
    foreach ($path in $candidates) { if ($path -and (Test-Path $path)) { return $path } }
    throw 'Neither Chrome nor Edge found. Pass -Browser <path to chrome.exe or msedge.exe>.'
}

$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.wav'  = 'audio/wav'
}

# Serves one request. Returns the report body if this request was POST /__report.
function Invoke-Request($context) {
    $request = $context.Request
    $response = $context.Response
    $received = $null
    try {
        $relative = [Uri]::UnescapeDataString($request.Url.AbsolutePath).TrimStart('/')
        if ($request.HttpMethod -eq 'POST' -and $relative -eq '__report') {
            $reader = New-Object IO.StreamReader($request.InputStream, [Text.Encoding]::UTF8)
            $received = $reader.ReadToEnd()
            $reader.Close()
            $bytes = [byte[]]@()
        } elseif ($request.HttpMethod -eq 'POST' -and $relative -eq '__save') {
            # A file from the page (tests/replay-check.html?save): tests/out/files/<name>
            $name = [IO.Path]::GetFileName($request.QueryString['name'])
            if (-not $name) { throw 'no name' }
            $folder = Join-Path $outDir 'files'
            New-Item -ItemType Directory -Force $folder | Out-Null
            $file = [IO.File]::Create((Join-Path $folder $name))
            $request.InputStream.CopyTo($file)
            $file.Close()
            $bytes = [byte[]]@()
        } elseif ($request.HttpMethod -eq 'GET' -and $relative -eq '__recordings') {
            # List of recordings for tests/replay.html: tests/recordings/<instrument>/<file>.wav
            $folder = Join-Path $root 'tests\recordings'
            $files = @()
            if (Test-Path $folder) {
                $files = @(Get-ChildItem $folder -Recurse -Filter *.wav | Sort-Object FullName |
                    ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') })
            }
            $bytes = [Text.Encoding]::UTF8.GetBytes($json.Serialize($files))
            $response.ContentType = $mime['.json']
        } else {
            if ($relative -eq '' -or $relative.EndsWith('/')) { $relative += 'index.html' }
            $path = [IO.Path]::GetFullPath((Join-Path $root $relative))
            $inside = $path.StartsWith("$root\", [StringComparison]::OrdinalIgnoreCase)
            if ($inside -and [IO.File]::Exists($path)) {
                $type = $mime[[IO.Path]::GetExtension($path).ToLowerInvariant()]
                if (-not $type) { $type = 'application/octet-stream' }
                $response.ContentType = $type
                $bytes = [IO.File]::ReadAllBytes($path)
            } else {
                $response.StatusCode = 404
                $bytes = [Text.Encoding]::UTF8.GetBytes('404 Not Found')
            }
        }
        $response.Headers.Add('Cache-Control', 'no-store')
        $response.ContentLength64 = $bytes.Length
        if ($bytes.Length) { $response.OutputStream.Write($bytes, 0, $bytes.Length) }
    } catch {
        try { $response.StatusCode = 500 } catch { }
    } finally {
        try { $response.Close() } catch { }
    }
    return $received
}

function Invoke-Page($name, $browserPath, $listener) {
    $profileDir = Join-Path $env:TEMP ("tuner-tests-" + [Guid]::NewGuid().ToString('N'))
    $separator = '?'
    $url = "http://localhost:$Port/tests/$name.html?report"
    if ($Query) { $url += "&$Query" }
    $arguments = @(
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
        # Fake microphone (periodic beeps) without a permission prompt: for tests/record-check.html.
        '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
        "--user-data-dir=$profileDir", $url
    )
    $process = Start-Process -FilePath $browserPath -ArgumentList $arguments -PassThru
    $started = Get-Date
    $body = $null
    try {
        while (-not $body) {
            $left = $TimeoutSec - ((Get-Date) - $started).TotalSeconds
            if ($left -le 0) { break }
            $pending = $listener.GetContextAsync()
            while (-not $pending.Wait(250)) {
                if (((Get-Date) - $started).TotalSeconds -ge $TimeoutSec) { break }
            }
            if (-not $pending.IsCompleted) { break }
            $body = Invoke-Request $pending.Result
        }
    } finally {
        & taskkill.exe /PID $process.Id /T /F 2>&1 | Out-Null
        Start-Sleep -Milliseconds 300
        Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue
    }
    return $body
}

$browserPath = Find-Browser
$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
$exitCode = 0
try {
    foreach ($name in $Pages) {
        $name = $name -replace '\.html$', ''
        if (-not $Quiet) { Write-Host "Running tests/$name.html ..." }
        $started = Get-Date
        $body = Invoke-Page $name $browserPath $listener
        $seconds = [Math]::Round(((Get-Date) - $started).TotalSeconds)
        if (-not $body) {
            Write-Host "tests/${name}.html: no result in $TimeoutSec s" -ForegroundColor Red
            $exitCode = 2
            continue
        }
        [IO.File]::WriteAllText((Join-Path $outDir "$name.json"), $body, (New-Object Text.UTF8Encoding($false)))
        $result = $json.DeserializeObject($body)
        $markdown = [string]$result['markdown']
        [IO.File]::WriteAllText((Join-Path $outDir "$name.md"), $markdown, (New-Object Text.UTF8Encoding($false)))
        $passed = [int]$result['passed']
        $count = [int]$result['count']
        if ($result['error']) { $exitCode = 2 } elseif ($passed -ne $count -and $exitCode -eq 0) { $exitCode = 1 }
        if (-not $Quiet) {
            # The console may not show Cyrillic; the .md file is the reliable copy.
            [Console]::OutputEncoding = [Text.Encoding]::UTF8
            Write-Output $markdown
            Write-Output ''
        }
        $color = 'Green'
        if ($passed -ne $count -or $result['error']) { $color = 'Red' }
        Write-Host ("tests/{0}.html: {1} of {2} passed, {3} s -> tests/out/{0}.md" -f $name, $passed, $count, $seconds) -ForegroundColor $color
    }
} finally {
    $listener.Close()
}
exit $exitCode
