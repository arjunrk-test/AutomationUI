# =========================================================================
# Automation Studio -- Backend Process Supervisor
# Owns, monitors, and recovers the Node.js backend process
# =========================================================================
[CmdletBinding()]
param (
    [string]$FrameworkRoot,
    [int]$Port = 20000
)

# Resolve framework root if not supplied
if (-not $FrameworkRoot) {
    $FrameworkRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
}

$BackendDir    = Join-Path $FrameworkRoot "automation-ui\backend"
$BackendScript = Join-Path $BackendDir "src\server.js"
$HealthUrl     = "http://127.0.0.1:$Port/api/health"
$env:PORT      = "$Port"   # read by the backend (src/config.js)

# Runtime state and log locations
$StateDir          = Join-Path $env:TEMP "AutomationStudio"
if (-not (Test-Path $StateDir)) {
    New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
}

$SupervisorPidFile  = Join-Path $StateDir "supervisor.pid"
$BackendPidFile     = Join-Path $StateDir "backend.pid"
$ShutdownSignalFile = Join-Path $StateDir "shutdown.signal"
$SupervisorLogFile  = Join-Path $StateDir "supervisor.log"
$BackendLogFile     = Join-Path $StateDir "backend.log"
$BackendErrFile     = Join-Path $StateDir "backend-error.log"

# Logging helper
function Write-SupervisorLog {
    param(
        [Parameter(Mandatory=$true)][string]$Message,
        [ValidateSet("INFO", "WARN", "ERROR", "DEBUG")][string]$Level = "INFO"
    )
    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss.fff")
    $logLine = "[$timestamp] [$Level] $Message"
    try {
        Add-Content -Path $SupervisorLogFile -Value $logLine -ErrorAction SilentlyContinue
    } catch {}
    Write-Host $logLine
}

Write-SupervisorLog "Supervisor starting up. PID: $PID" "INFO"
Write-SupervisorLog "Framework root: $FrameworkRoot" "INFO"

# 1. Single Instance Check: Avoid duplicate supervisors
if (Test-Path $SupervisorPidFile) {
    try {
        $existingPidStr = (Get-Content -Path $SupervisorPidFile -ErrorAction Stop).Trim()
        if ($existingPidStr -match '^\d+$') {
            $existingPid = [int]$existingPidStr
            if ($existingPid -ne $PID) {
                $existingProc = Get-CimInstance Win32_Process -Filter "ProcessId = $existingPid" -ErrorAction SilentlyContinue
                if ($existingProc -and $existingProc.CommandLine -like "*backend-supervisor*") {
                    Write-SupervisorLog "Another supervisor instance is already active (PID: $existingPid). Exiting duplicate supervisor." "WARN"
                    exit 0
                }
            }
        }
    } catch {
        Write-SupervisorLog "Unable to read existing supervisor PID file. Overwriting." "DEBUG"
    }
}

# Record current supervisor PID
Set-Content -Path $SupervisorPidFile -Value $PID -Force
Write-SupervisorLog "Registered supervisor PID: $PID" "INFO"

# Verify node availability
$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    # Check default install path
    if (Test-Path "C:\Program Files\nodejs\node.exe") {
        $nodeExe = "C:\Program Files\nodejs\node.exe"
    } else {
        Write-SupervisorLog "Node.js executable (node.exe) was not found in PATH." "ERROR"
        exit 1
    }
} else {
    $nodeExe = $nodeCmd.Source
}

# 2. Check for duplicate backend processes
$existingBackends = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*automation-ui*server.js*" }

if ($existingBackends) {
    foreach ($proc in $existingBackends) {
        Write-SupervisorLog "Detected existing unmanaged backend process (PID $($proc.ProcessId)). Stopping to ensure clean supervision..." "WARN"
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 1
}

# Restart Policy: Max 5 unexpected restarts within rolling 10 minutes (600 seconds)
$MaxRestarts      = 5
$WindowSeconds    = 600
$CooldownSeconds  = 5
$RestartHistory   = [System.Collections.Generic.List[DateTime]]::new()

try {
    while ($true) {
        # Check if shutdown was requested
        if (Test-Path $ShutdownSignalFile) {
            Write-SupervisorLog "Intentional shutdown signal detected. Supervisor exiting." "INFO"
            break
        }

        Write-SupervisorLog "Starting Node.js backend: $nodeExe `"$BackendScript`"" "INFO"

        # Rotate/prepare log files
        $startHeader = "`n=== Session Started: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===`n"
        try {
            Add-Content -Path $BackendLogFile -Value $startHeader -ErrorAction SilentlyContinue
            Add-Content -Path $BackendErrFile -Value $startHeader -ErrorAction SilentlyContinue
        } catch {}

        # Launch backend process with stdout/stderr redirection
        $backendProcess = Start-Process -FilePath $nodeExe `
            -ArgumentList "`"$BackendScript`"" `
            -WorkingDirectory $BackendDir `
            -RedirectStandardOutput $BackendLogFile `
            -RedirectStandardError $BackendErrFile `
            -WindowStyle Hidden `
            -PassThru

        if (-not $backendProcess -or $backendProcess.HasExited) {
            Write-SupervisorLog "Failed to launch Node.js backend process." "ERROR"
        } else {
            $backendPid = $backendProcess.Id
            Set-Content -Path $BackendPidFile -Value $backendPid -Force
            Write-SupervisorLog "Node.js backend started successfully (PID: $backendPid)." "INFO"

            # Check initial health
            $healthOk = $false
            for ($attempt = 1; $attempt -le 30; $attempt++) {
                if ($backendProcess.HasExited) {
                    break
                }
                try {
                    $resp = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 1 -ErrorAction Stop
                    if ($resp.status -eq "ok") {
                        $healthOk = $true
                        break
                    }
                } catch {
                    Start-Sleep -Seconds 1
                }
            }

            if ($healthOk) {
                Write-SupervisorLog "Health check verified: Backend is responsive and healthy on $HealthUrl (PID: $backendPid)." "INFO"
            } else {
                if (-not $backendProcess.HasExited) {
                    Write-SupervisorLog "Backend is running but did not report healthy status within 30 seconds." "WARN"
                }
            }

            # Supervise: Wait for process to exit
            $backendProcess.WaitForExit()
            $exitCode = $backendProcess.ExitCode
            Write-SupervisorLog "Node.js backend (PID: $backendPid) terminated with exit code: $exitCode." "WARN"
        }

        # Clear backend PID file since process is gone
        if (Test-Path $BackendPidFile) {
            Remove-Item -Path $BackendPidFile -Force -ErrorAction SilentlyContinue
        }

        # Check if termination was intentional via shutdown signal
        if (Test-Path $ShutdownSignalFile) {
            Write-SupervisorLog "Intentional shutdown confirmed via signal file. Supervisor exiting cleanly." "INFO"
            break
        }

        # Unexpected termination handling
        $now = Get-Date
        $cutoff = $now.AddSeconds(-$WindowSeconds)

        # Filter out restarts older than rolling window
        $filtered = [System.Collections.Generic.List[DateTime]]::new()
        foreach ($t in $RestartHistory) {
            if ($t -ge $cutoff) {
                $filtered.Add($t)
            }
        }
        $RestartHistory = $filtered

        if ($RestartHistory.Count -ge $MaxRestarts) {
            Write-SupervisorLog "Restart limit reached: $MaxRestarts unexpected restarts within $($WindowSeconds / 60) minutes. Halting automatic recovery." "ERROR"
            exit 1
        }

        $RestartHistory.Add($now)
        $attemptNum = $RestartHistory.Count
        Write-SupervisorLog "Unexpected crash detected (Crash $attemptNum of $MaxRestarts in $($WindowSeconds / 60) min). Waiting $CooldownSeconds seconds before automatic restart..." "WARN"

        # Cooldown sleep with cancellation check
        for ($i = 0; $i -lt $CooldownSeconds; $i++) {
            if (Test-Path $ShutdownSignalFile) {
                Write-SupervisorLog "Intentional shutdown signal received during restart cooldown. Exiting supervisor." "INFO"
                exit 0
            }
            Start-Sleep -Seconds 1
        }
    }
}
finally {
    # Clean up supervisor PID
    if (Test-Path $SupervisorPidFile) {
        try {
            $curr = (Get-Content -Path $SupervisorPidFile -ErrorAction SilentlyContinue).Trim()
            if ($curr -eq "$PID") {
                Remove-Item -Path $SupervisorPidFile -Force -ErrorAction SilentlyContinue
            }
        } catch {}
    }
    Write-SupervisorLog "Supervisor shutdown complete." "INFO"
}
