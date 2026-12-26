# =========================================================================
# Automation Studio -- Shutdown Controller
# Orderly shutdown: Intentional Signal -> Backend -> Supervisor -> Jenkins
# =========================================================================
[CmdletBinding()]
param (
    [int]$Port = 20000,
    [switch]$Worker,
    [Alias("no-pause")][switch]$NoPause
)

$StateDir           = Join-Path $env:TEMP "AutomationStudio"
$ShutdownLogFile    = Join-Path $StateDir "shutdown.log"
$ShutdownSignalFile = Join-Path $StateDir "shutdown.signal"
$SupervisorPidFile  = Join-Path $StateDir "supervisor.pid"
$BackendPidFile     = Join-Path $StateDir "backend.pid"

if (-not (Test-Path $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
}

function Write-ShutdownLog {
    param(
        [Parameter(Mandatory=$true)][string]$Message,
        [ValidateSet("INFO", "OK", "WARN", "ERROR")][string]$Level = "INFO"
    )
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss.fff")
    $logLine = "[$timestamp] [$Level] $Message"
    try {
        Add-Content -Path $ShutdownLogFile -Value $logLine -ErrorAction SilentlyContinue
    } catch {}

    if (-not $Worker) {
        switch ($Level) {
            "OK"    { Write-Host $logLine -ForegroundColor Green }
            "WARN"  { Write-Host $logLine -ForegroundColor Yellow }
            "ERROR" { Write-Host $logLine -ForegroundColor Red }
            default { Write-Host $logLine }
        }
    }
}

# If initiated from interactive terminal, launch a detached worker so that
# even if the in-app terminal is terminated when Node exits, Jenkins and supervisor
# are guaranteed to be stopped cleanly without interruption.
if (-not $Worker) {
    try {
        $workerCmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Port $Port -Worker"
        $res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
            CommandLine      = $workerCmd
            CurrentDirectory = $PSScriptRoot
        }
        if ($res.ReturnValue -ne 0) {
            Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Port $Port -Worker" -WindowStyle Hidden | Out-Null
        }
    } catch {
        Write-ShutdownLog "Could not spawn detached background shutdown worker: $($_.Exception.Message)" "WARN"
    }
}

Write-ShutdownLog "=========================================================================" "INFO"
Write-ShutdownLog "Initiating Clean Shutdown of Automation Studio & Jenkins" "INFO"
Write-ShutdownLog "Port: $Port | User: $env:USERNAME | PID: $PID" "INFO"
Write-ShutdownLog "=========================================================================" "INFO"

# -------------------------------------------------------------------------
# Step 1: Signal supervisor that shutdown is intentional
# -------------------------------------------------------------------------
Write-ShutdownLog "Step 1: Setting intentional shutdown signal..." "INFO"
try {
    $signalData = @{
        Timestamp   = (Get-Date).ToString("o")
        Initiator   = $env:USERNAME
        CallerPid   = $PID
        IsWorker    = [bool]$Worker
    } | ConvertTo-Json
    Set-Content -Path $ShutdownSignalFile -Value $signalData -Force
    Write-ShutdownLog "Shutdown signal created successfully: $ShutdownSignalFile" "OK"
} catch {
    Write-ShutdownLog "Failed to write shutdown signal file: $($_.Exception.Message)" "WARN"
}

# -------------------------------------------------------------------------
# Step 2: Stop Automation Studio Backend
# -------------------------------------------------------------------------
Write-ShutdownLog "Step 2: Stopping Automation Studio backend..." "INFO"
$backendStopped = $false

# 2a. Check recorded backend PID
if (Test-Path $BackendPidFile) {
    try {
        $recordedPidStr = (Get-Content -Path $BackendPidFile -ErrorAction Stop).Trim()
        if ($recordedPidStr -match '^\d+$') {
            $backendPid = [int]$recordedPidStr
            $backendProc = Get-CimInstance Win32_Process -Filter "ProcessId = $backendPid" -ErrorAction SilentlyContinue
            if ($backendProc -and ($backendProc.Name -eq "node.exe") -and ($backendProc.CommandLine -like "*automation-ui*server.js*" -or $backendProc.CommandLine -like "*server.js*")) {
                Write-ShutdownLog "Terminating tracked backend process (PID $backendPid)..." "INFO"
                Stop-Process -Id $backendPid -Force -ErrorAction SilentlyContinue
                $backendStopped = $true
            }
        }
        Remove-Item -Path $BackendPidFile -Force -ErrorAction SilentlyContinue
    } catch {
        Write-ShutdownLog "Error handling backend PID file: $($_.Exception.Message)" "DEBUG"
    }
}

# 2b. Check and stop any process listening on port 20000 belonging to Studio
try {
    $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($conn in $connections) {
        $portPid = $conn.OwningProcess
        if ($portPid -gt 0) {
            $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $portPid" -ErrorAction SilentlyContinue
            if ($proc -and ($proc.Name -eq "node.exe")) {
                Write-ShutdownLog "Stopping backend process listening on port $Port (PID $portPid)..." "INFO"
                Stop-Process -Id $portPid -Force -ErrorAction SilentlyContinue
                $backendStopped = $true
            }
        }
    }
} catch {
    Write-ShutdownLog "Error querying port $Port listeners: $($_.Exception.Message)" "DEBUG"
}

# 2c. Sweep any remaining Studio backend node processes
$lingeringBackends = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*automation-ui*server.js*" }

foreach ($b in $lingeringBackends) {
    Write-ShutdownLog "Stopping lingering backend process (PID $($b.ProcessId))..." "INFO"
    Stop-Process -Id $b.ProcessId -Force -ErrorAction SilentlyContinue
    $backendStopped = $true
}

# Verify port is free
$portFreed = $false
for ($p = 1; $p -le 5; $p++) {
    $activeConn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if (-not $activeConn) {
        $portFreed = $true
        break
    }
    Start-Sleep -Seconds 1
}

if ($portFreed) {
    Write-ShutdownLog "Backend stopped and port $Port is free." "OK"
} else {
    Write-ShutdownLog "Port $Port is still in use by another process." "WARN"
}

# 2d. Stop code-server (God Mode runtime) if running
$codeServerPidFile = Join-Path $StateDir "code-server.pid"
if (Test-Path $codeServerPidFile) {
    try {
        $csPidStr = (Get-Content -Path $codeServerPidFile -ErrorAction Stop).Trim()
        if ($csPidStr -match '^\d+$') {
            $csPid = [int]$csPidStr
            Write-ShutdownLog "Stopping tracked code-server process (PID $csPid)..." "INFO"
            Stop-Process -Id $csPid -Force -ErrorAction SilentlyContinue
        }
        Remove-Item -Path $codeServerPidFile -Force -ErrorAction SilentlyContinue
    } catch {
        Write-ShutdownLog "Error stopping tracked code-server: $($_.Exception.Message)" "DEBUG"
    }
}

# Also check port 4050 for code-server listeners
$csPort = 4050
try {
    $csConn = Get-NetTCPConnection -LocalPort $csPort -State Listen -ErrorAction SilentlyContinue
    foreach ($conn in $csConn) {
        if ($conn.OwningProcess -gt 0) {
            Write-ShutdownLog "Stopping process listening on code-server port $csPort (PID $($conn.OwningProcess))..." "INFO"
            Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
} catch {}

# Sweep any remaining code-server processes
$lingeringCodeServers = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*code-server*" }

foreach ($cs in $lingeringCodeServers) {
    Write-ShutdownLog "Stopping lingering code-server node process (PID $($cs.ProcessId))..." "INFO"
    Stop-Process -Id $cs.ProcessId -Force -ErrorAction SilentlyContinue
}

# -------------------------------------------------------------------------
# Step 3: Stop Backend Process Supervisor
# -------------------------------------------------------------------------
Write-ShutdownLog "Step 3: Stopping Backend Supervisor..." "INFO"

# 3a. Check recorded supervisor PID
if (Test-Path $SupervisorPidFile) {
    try {
        $supPidStr = (Get-Content -Path $SupervisorPidFile -ErrorAction Stop).Trim()
        if ($supPidStr -match '^\d+$') {
            $supPid = [int]$supPidStr
            if ($supPid -ne $PID) {
                $supProc = Get-CimInstance Win32_Process -Filter "ProcessId = $supPid" -ErrorAction SilentlyContinue
                if ($supProc -and $supProc.CommandLine -like "*backend-supervisor*") {
                    Write-ShutdownLog "Stopping tracked supervisor process (PID $supPid)..." "INFO"
                    Stop-Process -Id $supPid -Force -ErrorAction SilentlyContinue
                }
            }
        }
        Remove-Item -Path $SupervisorPidFile -Force -ErrorAction SilentlyContinue
    } catch {
        Write-ShutdownLog "Error handling supervisor PID file: $($_.Exception.Message)" "DEBUG"
    }
}

# 3b. Sweep any supervisor powershell processes
$lingeringSupervisors = Get-CimInstance Win32_Process -Filter "Name like 'powershell%'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like "*backend-supervisor.ps1*" }

foreach ($s in $lingeringSupervisors) {
    Write-ShutdownLog "Stopping supervisor process (PID $($s.ProcessId))..." "INFO"
    Stop-Process -Id $s.ProcessId -Force -ErrorAction SilentlyContinue
}

Write-ShutdownLog "Backend supervisor stopped." "OK"

# -------------------------------------------------------------------------
# Step 4: Stop Jenkins Windows Service
# -------------------------------------------------------------------------
Write-ShutdownLog "Step 4: Stopping Jenkins Windows service..." "INFO"
$jenkinsService = Get-Service -Name "Jenkins" -ErrorAction SilentlyContinue

if ($jenkinsService) {
    if ($jenkinsService.Status -eq "Running") {
        Write-ShutdownLog "Jenkins service is running. Stopping..." "INFO"
        try {
            Stop-Service -Name "Jenkins" -Force -ErrorAction Stop
        } catch {
            Write-ShutdownLog "Standard stop failed. Elevating to stop Jenkins service..." "INFO"
            try {
                Start-Process cmd -ArgumentList "/c net stop Jenkins" -Verb RunAs -Wait -WindowStyle Hidden
            } catch {
                Write-ShutdownLog "Could not elevate to stop Jenkins: $($_.Exception.Message)" "WARN"
            }
        }

        # Poll until Jenkins reaches STOPPED state (up to 15 seconds)
        $jenkinsStopped = $false
        for ($k = 1; $k -le 15; $k++) {
            $status = (Get-Service -Name "Jenkins" -ErrorAction SilentlyContinue).Status
            if ($status -eq "Stopped") {
                $jenkinsStopped = $true
                break
            }
            Start-Sleep -Seconds 1
        }

        if ($jenkinsStopped) {
            Write-ShutdownLog "Jenkins Windows service stopped successfully." "OK"
        } else {
            Write-ShutdownLog "Jenkins service could not be confirmed in STOPPED state." "WARN"
        }
    } else {
        Write-ShutdownLog "Jenkins service is already $($jenkinsService.Status)." "OK"
    }
} else {
    Write-ShutdownLog "Jenkins Windows service not registered. Skipping." "INFO"
}

# -------------------------------------------------------------------------
# Step 5: Verify Both Stopped
# -------------------------------------------------------------------------
Write-ShutdownLog "Step 5: Verifying termination status..." "INFO"

$activeBackendConn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
$statusBackend = if (-not $activeBackendConn) { "STOPPED" } else { "ACTIVE" }

$activeSupervisor = Get-CimInstance Win32_Process -Filter "Name like 'powershell%'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*backend-supervisor.ps1*" }
$statusSupervisor = if (-not $activeSupervisor) { "STOPPED" } else { "ACTIVE" }

$jenkinsCheck = Get-Service -Name "Jenkins" -ErrorAction SilentlyContinue
$statusJenkins = if (-not $jenkinsCheck) {
    "NOT INSTALLED"
} elseif ($jenkinsCheck.Status -eq "Stopped") {
    "STOPPED"
} else {
    $jenkinsCheck.Status.ToString().ToUpper()
}

# -------------------------------------------------------------------------
# Step 6: Display Clean Shutdown Summary
# -------------------------------------------------------------------------
$summary = @"

=========================================================================
  Automation Studio -- Shutdown Summary
=========================================================================
  Automation Studio UI [Port $Port]:  $statusBackend
  Backend Process Supervisor:        $statusSupervisor
  Jenkins CI Windows Service:        $statusJenkins
=========================================================================
"@

Write-Host $summary -ForegroundColor Cyan
try {
    Add-Content -Path $ShutdownLogFile -Value $summary -ErrorAction SilentlyContinue
} catch {}

if (-not $Worker -and -not $NoPause) {
    Write-Host "`nPress any key to exit . . ."
    [System.Console]::ReadKey($true) | Out-Null
}

exit 0
