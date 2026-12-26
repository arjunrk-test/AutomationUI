# =========================================================================
# Automation Studio -- Windows Startup Controller
# Manages system prerequisites, Jenkins service, backend supervisor,
# and initial browser launch on Windows user login.
# =========================================================================
[CmdletBinding()]
param (
    [string]$FrameworkRoot,
    [int]$Port = 20000,
    [Alias("no-browser")][switch]$NoBrowser,
    [switch]$Headless
)

# Resolve framework root if not supplied
if (-not $FrameworkRoot) {
    $FrameworkRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
}

$PortNum = $Port
$AppUrl  = "http://127.0.0.1:$PortNum"
$HealthUrl = "$AppUrl/api/health"

# Runtime state and log locations
$StateDir = Join-Path $env:TEMP "AutomationStudio"
if (-not (Test-Path $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
}

$StartupLogFile     = Join-Path $StateDir "startup.log"
$ShutdownSignalFile = Join-Path $StateDir "shutdown.signal"
$SupervisorScript   = Join-Path $PSScriptRoot "backend-supervisor.ps1"

# Logging helper
function Write-StartupLog {
    param(
        [Parameter(Mandatory=$true)][string]$Message,
        [ValidateSet("INFO", "OK", "WARN", "ERROR")][string]$Level = "INFO"
    )
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss.fff")
    $logLine = "[$timestamp] [$Level] $Message"
    try {
        Add-Content -Path $StartupLogFile -Value $logLine -ErrorAction SilentlyContinue
    } catch {}

    switch ($Level) {
        "OK"    { Write-Host $logLine -ForegroundColor Green }
        "WARN"  { Write-Host $logLine -ForegroundColor Yellow }
        "ERROR" { Write-Host $logLine -ForegroundColor Red }
        default { Write-Host $logLine }
    }
}

Write-StartupLog "=========================================================================" "INFO"
Write-StartupLog "Automation Studio -- Windows Startup Controller Initiated" "INFO"
Write-StartupLog "User: $env:USERNAME | Machine: $env:COMPUTERNAME | Port: $PortNum" "INFO"
Write-StartupLog "Framework Root: $FrameworkRoot" "INFO"
Write-StartupLog "=========================================================================" "INFO"

# 1. Clear any leftover intentional shutdown signal
if (Test-Path $ShutdownSignalFile) {
    Remove-Item -Path $ShutdownSignalFile -Force -ErrorAction SilentlyContinue
    Write-StartupLog "Cleared prior shutdown signal file." "INFO"
}

# 2. Check Node.js prerequisite
$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    # Check default Windows installation folder if PATH not updated
    if (Test-Path "C:\Program Files\nodejs\node.exe") {
        $env:PATH = "C:\Program Files\nodejs;" + $env:PATH
        $nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
    }
}

if (-not $nodeCmd) {
    Write-StartupLog "Node.js is not installed or not in system PATH." "ERROR"
    exit 1
}

$nodeVer = & node -v
Write-StartupLog "Node.js detected: $nodeVer ($($nodeCmd.Source))" "OK"

# 3. Check npm prerequisite
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npmCmd) {
    $npmCmd = Get-Command npm -ErrorAction SilentlyContinue
}
if (-not $npmCmd) {
    Write-StartupLog "npm is not installed or not in system PATH." "ERROR"
    exit 1
}
Write-StartupLog "npm detected: $($npmCmd.Source)" "OK"

# 4. Check Root dependencies
$rootModules = Join-Path $FrameworkRoot "node_modules"
if (-not (Test-Path $rootModules)) {
    Write-StartupLog "Framework root dependencies missing. Installing with npm install..." "WARN"
    Push-Location $FrameworkRoot
    & npm install
    Pop-Location
    if (-not (Test-Path $rootModules)) {
        Write-StartupLog "Failed to install framework root dependencies." "ERROR"
        exit 1
    }
}
Write-StartupLog "Root framework dependencies verified." "OK"

# 4b. First start: create .env.local from the template
$envLocal   = Join-Path $FrameworkRoot ".env.local"
$envExample = Join-Path $FrameworkRoot ".env.example"
if (-not (Test-Path $envLocal) -and (Test-Path $envExample)) {
    Copy-Item -Path $envExample -Destination $envLocal
    Write-StartupLog "Created .env.local from .env.example. Put your own settings and logins in it." "OK"
}

# 5. Check Backend dependencies
$backendDir     = Join-Path $FrameworkRoot "automation-ui\backend"
$backendModules = Join-Path $backendDir "node_modules"
if (-not (Test-Path $backendModules)) {
    Write-StartupLog "Studio backend dependencies missing. Installing with npm install..." "WARN"
    Push-Location $backendDir
    & npm install
    Pop-Location
    if (-not (Test-Path $backendModules)) {
        Write-StartupLog "Failed to install backend dependencies." "ERROR"
        exit 1
    }
}
Write-StartupLog "Backend dependencies verified." "OK"

# 6. Check Frontend build
$frontendDist = Join-Path $FrameworkRoot "automation-ui\frontend\dist\index.html"
if (-not (Test-Path $frontendDist)) {
    Write-StartupLog "Studio frontend production bundle missing. Building bundle..." "WARN"
    $frontendDir = Join-Path $FrameworkRoot "automation-ui\frontend"
    $frontendModules = Join-Path $frontendDir "node_modules"
    if (-not (Test-Path $frontendModules)) {
        Push-Location $frontendDir
        & npm install
        Pop-Location
    }
    Push-Location $frontendDir
    & npm run build
    Pop-Location
    if (-not (Test-Path $frontendDist)) {
        Write-StartupLog "Failed to build frontend bundle." "ERROR"
        exit 1
    }
}
Write-StartupLog "Frontend production bundle verified." "OK"

# 6b. Verify God Mode (VS Code code-server) runtime availability
Write-StartupLog "Checking God Mode (code-server) runtime availability..." "INFO"
$codeServerEnsureScript = Join-Path $PSScriptRoot "ensure-code-server.ps1"
if (Test-Path $codeServerEnsureScript) {
    try {
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $codeServerEnsureScript
        Write-StartupLog "God Mode (code-server) runtime verified." "OK"
    } catch {
        Write-StartupLog "Could not verify code-server runtime: $($_.Exception.Message)" "WARN"
    }
}

# 7. Start Jenkins Windows service if installed and stopped
Write-StartupLog "Checking Jenkins Windows service status..." "INFO"
$jenkinsService = Get-Service -Name "Jenkins" -ErrorAction SilentlyContinue

if ($jenkinsService) {
    if ($jenkinsService.Status -eq "Running") {
        Write-StartupLog "Jenkins service is already running." "OK"
    } else {
        Write-StartupLog "Jenkins service is $($jenkinsService.Status). Starting service..." "INFO"
        try {
            Start-Service -Name "Jenkins" -ErrorAction Stop
        } catch {
            Write-StartupLog "Standard start failed. Requesting administrative privilege to start Jenkins..." "WARN"
            try {
                Start-Process cmd -ArgumentList "/c net start Jenkins" -Verb RunAs -Wait -WindowStyle Hidden
            } catch {
                Write-StartupLog "Could not elevate to start Jenkins: $($_.Exception.Message)" "WARN"
            }
        }

        # Poll until Jenkins reaches RUNNING state (up to 20 seconds)
        $jenkinsRunning = $false
        for ($j = 1; $j -le 20; $j++) {
            $currentStatus = (Get-Service -Name "Jenkins" -ErrorAction SilentlyContinue).Status
            if ($currentStatus -eq "Running") {
                $jenkinsRunning = $true
                break
            }
            Start-Sleep -Seconds 1
        }

        if ($jenkinsRunning) {
            Write-StartupLog "Jenkins service successfully reached RUNNING state." "OK"
        } else {
            Write-StartupLog "Jenkins service could not be confirmed in RUNNING state within timeout. Proceeding..." "WARN"
        }
    }
} else {
    Write-StartupLog "Jenkins Windows service is not registered on this system. Skipping." "INFO"
}

# 8. Start Automation Studio backend via supervisor (if not already running)
Write-StartupLog "Checking Automation Studio backend health on $HealthUrl..." "INFO"
$alreadyRunning = $false
try {
    $res = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2 -ErrorAction Stop
    if ($res.status -eq "ok") {
        $alreadyRunning = $true
        $runningRoot = $res.frameworkRoot
    }
} catch {
    $alreadyRunning = $false
}

if ($alreadyRunning -and $runningRoot -and ($runningRoot.TrimEnd('\') -ne $FrameworkRoot.TrimEnd('\'))) {
    Write-StartupLog "Another project's Automation Studio is running on $AppUrl ($runningRoot). Run stop-automation.bat in that project first." "ERROR"
    exit 1
}

if ($alreadyRunning) {
    Write-StartupLog "Automation Studio backend is already running and healthy on $AppUrl. Skipping backend spawn." "OK"
} else {
    Write-StartupLog "Launching Automation Studio Backend Supervisor..." "INFO"
    
    # Launch supervisor as an independent detached background process
    $supCmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$SupervisorScript`" -Port $PortNum -FrameworkRoot `"$FrameworkRoot`""
    $supPid = $null

    try {
        $res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
            CommandLine      = $supCmd
            CurrentDirectory = $FrameworkRoot
        }
        if ($res.ReturnValue -eq 0 -and $res.ProcessId -gt 0) {
            $supPid = $res.ProcessId
        }
    } catch {
        Write-StartupLog "WMI process spawn failed: $($_.Exception.Message). Falling back to Start-Process..." "WARN"
    }

    if (-not $supPid) {
        $p = Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$SupervisorScript`" -Port $PortNum -FrameworkRoot `"$FrameworkRoot`"" -WindowStyle Hidden -PassThru
        $supPid = $p.Id
    }

    Write-StartupLog "Supervisor process initiated (PID: $supPid)." "INFO"

    # 9. Wait for backend health endpoint to return status: ok (up to 30s)
    Write-StartupLog "Waiting for backend health endpoint ($HealthUrl) to report status: ok..." "INFO"
    $serverReady = $false
    for ($i = 1; $i -le 30; $i++) {
        try {
            $res = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 1 -ErrorAction Stop
            if ($res.status -eq "ok") {
                $serverReady = $true
                break
            }
        } catch {}
        Start-Sleep -Seconds 1
    }

    if ($serverReady) {
        Write-StartupLog "Automation Studio is online and healthy!" "OK"
    } else {
        Write-StartupLog "Backend failed to report healthy status within 30 seconds. Check logs in $StateDir." "ERROR"
        exit 1
    }
}

# 10. Automatically open default browser once
if (-not $NoBrowser -and -not $Headless) {
    Write-StartupLog "Opening default browser at $AppUrl..." "INFO"
    try {
        Start-Process $AppUrl
        Write-StartupLog "Browser launched successfully." "OK"
    } catch {
        Write-StartupLog "Failed to launch browser: $($_.Exception.Message)" "WARN"
    }
}

Write-StartupLog "Startup sequence completed successfully." "OK"
exit 0
