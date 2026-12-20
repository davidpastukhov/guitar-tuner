# Static file server for local development. Reachable from this computer only.
# Keep this file ASCII: PowerShell 5.1 misreads UTF-8 without BOM.
param(
    [int]$Port = 8000,
    [switch]$Open
)

$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$url = "http://localhost:$Port/"
$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.ico'  = 'image/x-icon'
    '.wav'  = 'audio/wav'
}

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add($url)
try {
    $listener.Start()
} catch {
    Write-Host "Cannot start on port ${Port}: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'The server may already be running. Try another port: .\start.cmd -Port 8080'
    exit 1
}

Write-Host "Serving $root"
Write-Host "Open $url   (Ctrl+C to stop)"
if ($Open) { Start-Process $url }

try {
    while ($listener.IsListening) {
        # Wait in short steps so that Ctrl+C is handled.
        $pending = $listener.GetContextAsync()
        while (-not $pending.Wait(200)) { }
        $context = $pending.Result
        $response = $context.Response
        try {
            $relative = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
            if ($relative -eq '' -or $relative.EndsWith('/')) { $relative += 'index.html' }
            $path = [IO.Path]::GetFullPath((Join-Path $root $relative))
            $response.Headers.Add('Cache-Control', 'no-store')

            $inside = $path.StartsWith("$root\", [StringComparison]::OrdinalIgnoreCase)
            if ($relative -eq '__recordings') {
                # List of recordings for tests/replay.html, as a JSON array of paths.
                $folder = Join-Path $root 'tests\recordings'
                $files = @()
                if (Test-Path $folder) {
                    $files = @(Get-ChildItem $folder -Recurse -Filter *.wav | Sort-Object FullName |
                        ForEach-Object { '"' + $_.FullName.Substring($root.Length + 1).Replace('\', '/').Replace('"', '') + '"' })
                }
                $type = 'application/json; charset=utf-8'
                $bytes = [Text.Encoding]::UTF8.GetBytes('[' + ($files -join ',') + ']')
            } elseif ($inside -and [IO.File]::Exists($path)) {
                $type = $mime[[IO.Path]::GetExtension($path).ToLowerInvariant()]
                if (-not $type) { $type = 'application/octet-stream' }
                $bytes = [IO.File]::ReadAllBytes($path)
            } else {
                $response.StatusCode = 404
                $type = 'text/plain; charset=utf-8'
                $bytes = [Text.Encoding]::UTF8.GetBytes('404 Not Found')
            }
            $response.ContentType = $type
            $response.ContentLength64 = $bytes.Length
            if ($context.Request.HttpMethod -ne 'HEAD') {
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            }
        } catch {
            # A bad request or a closed connection must not stop the server.
            Write-Host "Request failed: $($_.Exception.Message)" -ForegroundColor Yellow
            try { $response.StatusCode = 500 } catch { }
        } finally {
            try { $response.Close() } catch { }
        }
    }
} finally {
    $listener.Close()
}
