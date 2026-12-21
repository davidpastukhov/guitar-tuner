# Copies new recordings (tests/record.html) into tests/recordings/<instrument>/ and to a backup folder.
# Keep this file ASCII: PowerShell 5.1 misreads UTF-8 without BOM.
#
#   powershell -ExecutionPolicy Bypass -File tools\pull-recordings.ps1                 # phone over USB (adb)
#   powershell -ExecutionPolicy Bypass -File tools\pull-recordings.ps1 -From "$env:USERPROFILE\Downloads\Telegram Desktop"
#   powershell -ExecutionPolicy Bypass -File tools\pull-recordings.ps1 -From "$env:USERPROFILE\Downloads"   # also *.zip from Google Drive
#
# Phone: USB debugging on (README, "Perevirka na telefoni"). If adb is missing, Android Platform Tools are
# downloaded from Google into %LOCALAPPDATA%\Android\platform-tools. Files stay on the phone.
# The instrument comes from the metadata inside the WAV (or from the file name: dad_1-strings_....wav).
# Output: the list of copied files; exit code 0, or 1 if nothing could be read.
param(
    [string]$From = '',
    [string]$PhoneFolder = '/sdcard/Download',
    [string]$Backup = '',
    [switch]$NoBackup
)

$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$target = Join-Path $root 'tests\recordings'
if (-not $Backup) { $Backup = Join-Path (Split-Path $root -Parent) 'tuner-recordings-backup' }
$namePattern = '^(?<instrument>[a-z0-9-]+)_(?<take>[1-3]-[a-z]+)_.*\.wav$'

# Instrument from the JSON in the LIST/INFO/ICMT chunk, or from the file name. $null - not our recording.
function Get-Instrument([string]$path) {
    $stream = [IO.File]::OpenRead($path)
    try {
        $length = [Math]::Min($stream.Length, 65536)
        $bytes = New-Object byte[] $length
        [void]$stream.Read($bytes, 0, $length)
    } finally {
        $stream.Close()
    }
    $text = [Text.Encoding]::UTF8.GetString($bytes)
    $match = [regex]::Match($text, 'ICMT[\s\S]{0,4}?(\{"format"[\s\S]*?\})\x00')
    if ($match.Success) {
        try {
            $meta = $match.Groups[1].Value | ConvertFrom-Json
            if ($meta.instrument) { return ([string]$meta.instrument).ToLowerInvariant() -replace '[^a-z0-9-]+', '-' }
        } catch { }
    }
    $name = [IO.Path]::GetFileName($path).ToLowerInvariant()
    $byName = [regex]::Match($name, $namePattern)
    if ($byName.Success) { return $byName.Groups['instrument'].Value }
    return $null
}

# Copies one file into tests/recordings/<instrument>/ (and the backup). Returns the new path or $null.
function Add-Recording([string]$path, [string]$fileName) {
    $instrument = Get-Instrument $path
    if (-not $instrument) {
        Write-Host "Skipped (not a recorder file): $fileName" -ForegroundColor Yellow
        return $null
    }
    # Already there, maybe moved by hand into another instrument folder (david2 -> david): the folder is the instrument.
    if (Test-Path $target) {
        $existing = Get-ChildItem $target -Recurse -Filter $fileName -ErrorAction SilentlyContinue |
            Where-Object { $_.Length -eq (Get-Item $path).Length }
        if ($existing) { return $null }
    }
    $folder = Join-Path $target $instrument
    New-Item -ItemType Directory -Force $folder | Out-Null
    $destination = Join-Path $folder $fileName
    if ((Test-Path $destination) -and (Get-Item $destination).Length -eq (Get-Item $path).Length) { return $null }
    Copy-Item $path $destination -Force
    if (-not $NoBackup) {
        $backupFolder = Join-Path $Backup $instrument
        New-Item -ItemType Directory -Force $backupFolder | Out-Null
        Copy-Item $path (Join-Path $backupFolder $fileName) -Force
    }
    return $destination
}

function Find-Adb {
    $command = Get-Command adb -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $candidates = @(
        "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe",
        "$env:LOCALAPPDATA\Android\platform-tools\adb.exe",
        "$env:ProgramFiles\Android\platform-tools\adb.exe"
    )
    foreach ($path in $candidates) { if (Test-Path $path) { return $path } }
    Write-Host 'adb not found: downloading Android Platform Tools from dl.google.com ...'
    $zip = Join-Path $env:TEMP 'platform-tools-latest-windows.zip'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip' -OutFile $zip -UseBasicParsing
    $destination = Join-Path $env:LOCALAPPDATA 'Android'
    New-Item -ItemType Directory -Force $destination | Out-Null
    Expand-Archive $zip -DestinationPath $destination -Force
    Remove-Item $zip -Force
    $adb = Join-Path $destination 'platform-tools\adb.exe'
    if (-not (Test-Path $adb)) { throw 'Platform Tools downloaded, but adb.exe is missing.' }
    Write-Host "Installed: $adb"
    return $adb
}

$added = @()
if ($From) {
    if (-not (Test-Path $From)) { Write-Host "Folder not found: $From" -ForegroundColor Red; exit 1 }
    foreach ($file in Get-ChildItem $From -Filter *.wav) {
        $result = Add-Recording $file.FullName $file.Name
        if ($result) { $added += $result }
    }
    # Google Drive packs several downloaded files into a zip: take the recordings from inside.
    foreach ($zip in Get-ChildItem $From -Filter *.zip) {
        $unpacked = Join-Path $env:TEMP ('tuner-zip-' + [Guid]::NewGuid().ToString('N'))
        try {
            Expand-Archive $zip.FullName -DestinationPath $unpacked -Force
            foreach ($file in Get-ChildItem $unpacked -Recurse -Filter *.wav) {
                $result = Add-Recording $file.FullName $file.Name
                if ($result) { $added += $result }
            }
        } catch {
            Write-Host "Could not read $($zip.Name): $($_.Exception.Message)" -ForegroundColor Yellow
        } finally {
            Remove-Item -Recurse -Force $unpacked -ErrorAction SilentlyContinue
        }
    }
} else {
    $adb = Find-Adb
    & $adb start-server 2>&1 | Out-Null
    $devices = @(& $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\S' })
    $ready = @($devices | Where-Object { $_ -match '\tdevice$' })
    if ($ready.Count -eq 0) {
        if ($devices | Where-Object { $_ -match 'unauthorized' }) {
            Write-Host 'Phone found, but USB debugging is not allowed: confirm the prompt on the phone and run again.' -ForegroundColor Red
        } else {
            Write-Host 'No phone: connect it with a cable and turn on USB debugging (README).' -ForegroundColor Red
        }
        exit 1
    }
    if ($ready.Count -gt 1) { Write-Host 'Several devices connected; using the first one.' -ForegroundColor Yellow }
    $serial = ($ready[0] -split '\t')[0]
    $names = @(& $adb -s $serial shell ls -1 "$PhoneFolder/" 2>$null | ForEach-Object { $_.Trim() } |
        Where-Object { $_.ToLowerInvariant() -match '_[1-3]-[a-z]+_.*\.wav$' })
    $temp = Join-Path $env:TEMP ('tuner-pull-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $temp | Out-Null
    try {
        foreach ($name in $names) {
            $local = Join-Path $temp $name
            & $adb -s $serial pull "$PhoneFolder/$name" "$local" 2>&1 | Out-Null
            if (-not (Test-Path $local)) { Write-Host "Could not pull $name" -ForegroundColor Yellow; continue }
            $result = Add-Recording $local $name
            if ($result) { $added += $result }
        }
    } finally {
        Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
    }
}

if ($added.Count) {
    Write-Host "New recordings: $($added.Count)"
    foreach ($path in $added) { Write-Output $path.Substring($root.Length + 1) }
} else {
    Write-Host 'No new recordings.'
}
if (Test-Path $target) {
    $instruments = @(Get-ChildItem $target -Directory | ForEach-Object { $_.Name })
    Write-Host ("Instruments in tests/recordings: " + ($instruments -join ', '))
}
exit 0
