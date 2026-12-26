# =========================================================================
# Automation Studio -- Ensure code-server is installed & ready
# =========================================================================
[CmdletBinding()]
param (
    [string]$TargetVersion = "4.144.0"
)

$ErrorActionPreference = "Stop"

function Find-CodeServer {
    # 1. Check in PATH
    $cmd = Get-Command "code-server.cmd" -ErrorAction SilentlyContinue
    if ($cmd -and (Test-Path $cmd.Source)) {
        return $cmd.Source
    }
    $cmdExe = Get-Command "code-server.exe" -ErrorAction SilentlyContinue
    if ($cmdExe -and (Test-Path $cmdExe.Source)) {
        return $cmdExe.Source
    }

    # 2. Check in LocalAppData\Programs\code-server
    $localAppPath = Join-Path $env:LOCALAPPDATA "Programs\code-server\bin\code-server.cmd"
    if (Test-Path $localAppPath) {
        return $localAppPath
    }

    # 3. Check in UserProfile\.code-server
    $userProfPath = Join-Path $env:USERPROFILE ".code-server\bin\code-server.cmd"
    if (Test-Path $userProfPath) {
        return $userProfPath
    }

    # 4. Check in AppData\Roaming\npm\code-server.cmd
    $npmPath = Join-Path $env:APPDATA "npm\code-server.cmd"
    if (Test-Path $npmPath) {
        return $npmPath
    }

    return $null
}

$existing = Find-CodeServer
if ($existing) {
    Write-Host "[OK] code-server already present: $existing" -ForegroundColor Green
    & "$existing" --version
    exit 0
}

$installDir = Join-Path $env:LOCALAPPDATA "Programs\code-server"
Write-Host "[INFO] code-server not found. Downloading standalone release v$TargetVersion for Windows..." -ForegroundColor Cyan

if (-not (Test-Path $installDir)) {
    New-Item -ItemType Directory -Path $installDir -Force | Out-Null
}

$archiveName = "code-server-$TargetVersion-windows-amd64.tar.gz"
$downloadUrl = "https://github.com/coder/code-server/releases/download/v$TargetVersion/$archiveName"
$tempArchive = Join-Path $env:TEMP $archiveName

Write-Host "[INFO] Downloading from $downloadUrl to $tempArchive..."
$curlCmd = Get-Command curl.exe -ErrorAction SilentlyContinue
if ($curlCmd) {
    & curl.exe -L --retry 5 --retry-delay 2 --retry-connrefused -f --progress-bar -o "$tempArchive" "$downloadUrl"
} else {
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13
    Invoke-WebRequest -Uri $downloadUrl -OutFile $tempArchive -UseBasicParsing
}

if (-not (Test-Path $tempArchive)) {
    Write-Host "[ERROR] Download failed or archive file not found: $tempArchive" -ForegroundColor Red
    exit 1
}

$archiveSize = (Get-Item $tempArchive).Length
Write-Host "[INFO] Archive downloaded ($([Math]::Round($archiveSize / 1MB, 2)) MB). Extracting..." -ForegroundColor Cyan

& tar.exe -xzf "$tempArchive" -C "$installDir" --strip-components 1

Remove-Item -Path $tempArchive -Force -ErrorAction SilentlyContinue

$installedCmd = Join-Path $installDir "bin\code-server.cmd"
if (Test-Path $installedCmd) {
    Write-Host "[OK] code-server successfully installed at: $installedCmd" -ForegroundColor Green
    & "$installedCmd" --version
    exit 0
} else {
    Write-Host "[ERROR] Extraction finished but $installedCmd was not found." -ForegroundColor Red
    exit 1
}
