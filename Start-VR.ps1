[CmdletBinding()]
param(
    [ValidateRange(1024, 65535)]
    [int] $Port = 8127,
    [switch] $OpenBrowser,
    [switch] $PPGun
)

$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot 'prototype'
$files = @{
    '/' = 'index.html'
    '/index.html' = 'index.html'
    '/xr-check.html' = 'xr-check.html'
    '/pc-input-check.html' = 'pc-input-check.html'
    '/style.css' = 'style.css'
    '/main.mjs' = 'main.mjs'
    '/arena.mjs' = 'arena.mjs'
    '/game.mjs' = 'game.mjs'
    '/xr-check.mjs' = 'xr-check.mjs'
    '/xr-probe.mjs' = 'xr-probe.mjs'
    '/xr-stereo.mjs' = 'xr-stereo.mjs'
    '/pc-input-check.mjs' = 'pc-input-check.mjs'
    '/ppgun-input.mjs' = 'ppgun-input.mjs'
    '/ppgun-model.mjs' = 'ppgun-model.mjs'
    '/ppgun-movement.mjs' = 'ppgun-movement.mjs'
    '/assets/rifle.ogg' = 'assets/rifle.ogg'
    '/assets/grenade.ogg' = 'assets/grenade.ogg'
    '/assets/explosion.ogg' = 'assets/explosion.ogg'
    '/assets/enemy-shout-1.wav' = 'assets/enemy-shout-1.wav'
    '/assets/enemy-shout-2.wav' = 'assets/enemy-shout-2.wav'
    '/assets/enemy-shout-3.wav' = 'assets/enemy-shout-3.wav'
    '/assets/enemy-shout-4.wav' = 'assets/enemy-shout-4.wav'
    '/assets/enemy-shout-5.wav' = 'assets/enemy-shout-5.wav'
    '/assets/enemy-down-1.wav' = 'assets/enemy-down-1.wav'
    '/assets/enemy-down-2.wav' = 'assets/enemy-down-2.wav'
    '/assets/enemy-down-3.wav' = 'assets/enemy-down-3.wav'
    '/vendor/three.module.min.js' = 'vendor/three.module.min.js'
    '/vendor/three.core.min.js' = 'vendor/three.core.min.js'
    '/vendor/LICENSE.three.txt' = 'vendor/LICENSE.three.txt'
}
$types = @{
    '.html' = 'text/html; charset=utf-8'
    '.css' = 'text/css; charset=utf-8'
    '.mjs' = 'text/javascript; charset=utf-8'
    '.js' = 'text/javascript; charset=utf-8'
    '.txt' = 'text/plain; charset=utf-8'
    '.ogg' = 'audio/ogg'
    '.wav' = 'audio/wav'
}
$ascii = [System.Text.Encoding]::ASCII

function Send-PreviewFile($Client) {
    $Client.ReceiveTimeout = 750
    $Client.SendTimeout = 4000
    $stream = $Client.GetStream()
    $buffer = [byte[]]::new(2048)
    $request = [System.Text.StringBuilder]::new()

    while ($request.Length -lt 16384) {
        $count = $stream.Read($buffer, 0, $buffer.Length)
        if ($count -eq 0) { return }
        [void] $request.Append($ascii.GetString($buffer, 0, $count))
        if ($request.ToString().Contains("`r`n`r`n")) { break }
    }

    $header = $request.ToString()
    if ($header.Length -ge 16384 -or -not $header.Contains("`r`n`r`n")) { return }
    $firstLine = $header.Substring(0, $header.IndexOf("`r`n"))
    $requestLine = [regex]::Match($firstLine, '^(GET|HEAD) (/[!-~]*) HTTP/1\.[01]$')
    if (-not $requestLine.Success) { return }
    $method = $requestLine.Groups[1].Value
    $route = ($requestLine.Groups[2].Value -split '\?', 2)[0]

    $status = '404 Not Found'
    $contentType = 'text/plain; charset=utf-8'
    $body = $ascii.GetBytes('Not found')
    if ($PPGun -and $route -ceq '/ppgun-state.json') {
        $hostPattern = '(?im)^Host:[ \t]*127\.0\.0\.1:' + $Port + '[ \t]*\r?$'
        if ([regex]::IsMatch($header, $hostPattern) -and
            [regex]::IsMatch($header, '(?im)^Sec-Fetch-Site:[ \t]*same-origin[ \t]*\r?$')) {
            $status = '200 OK'
            $contentType = 'application/json; charset=utf-8'
            $body = $ascii.GetBytes([TrackerProbe]::ReadBridge())
        }
    } elseif ($files.ContainsKey($route)) {
        $file = Join-Path $root $files[$route]
        if ([System.IO.File]::Exists($file)) {
            $status = '200 OK'
            $contentType = $types[[System.IO.Path]::GetExtension($file)]
            $body = [System.IO.File]::ReadAllBytes($file)
        }
    }

    $response = $ascii.GetBytes("HTTP/1.1 $status`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nCache-Control: no-store`r`nCross-Origin-Resource-Policy: same-origin`r`nConnection: close`r`n`r`n")
    $stream.Write($response, 0, $response.Length)
    if ($method -ceq 'GET') { $stream.Write($body, 0, $body.Length) }
}

if (-not [System.IO.File]::Exists((Join-Path $root 'xr-check.html'))) {
    throw 'Extract the entire ZIP. Keep Start-VR.cmd, Start-VR.ps1 and prototype in the same folder.'
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
$listener.ExclusiveAddressUse = $true
try {
    $listener.Start()
} catch [System.Net.Sockets.SocketException] {
    throw "Could not open 127.0.0.1:$Port. Close any previous preview window and try again. $($_.Exception.Message)"
}

$url = "http://127.0.0.1:$Port/xr-check.html"
$bridgeStarted = $false
$pollDelay = 25
try {
    if ($PPGun) {
        $native = Join-Path $PSScriptRoot 'native'
        $sources = @('TrackerProbe.cs', 'SteamVrActionProbe.cs', 'PPGunBridge.cs') | ForEach-Object { Join-Path $native $_ }
        Add-Type -LiteralPath $sources
        [TrackerProbe]::StartBridge((Join-Path $native 'vendor\openvr_api.dll'), (Join-Path $native 'actions\actions.json'))
        $bridgeStarted = $true
        $pollDelay = 5
        $url = "http://127.0.0.1:$Port/?ppgun=1"
        Write-Host "PPGun game: $url"
    } else {
        Write-Host "VR input test: $url"
        Write-Host "Game: http://127.0.0.1:$Port/"
    }
    $buildFile = Join-Path $PSScriptRoot 'BUILD.txt'
    if (Test-Path -LiteralPath $buildFile -PathType Leaf) {
        Write-Host (Get-Content -LiteralPath $buildFile -TotalCount 1)
    }
    Write-Host 'Keep this window open while playing. Press Ctrl+C to stop.'
    if ($OpenBrowser) {
        try { Start-Process -FilePath $url }
        catch { Write-Host "Open this URL in Edge or Chrome: $url" }
    }

    while ($true) {
        if (-not $listener.Pending()) {
            Start-Sleep -Milliseconds $pollDelay
            continue
        }
        $client = $listener.AcceptTcpClient()
        try { Send-PreviewFile $client }
        catch { Write-Verbose $_.Exception.Message }
        finally { $client.Close() }
    }
} finally {
    $listener.Stop()
    if ($bridgeStarted) { [TrackerProbe]::StopBridge() }
}
