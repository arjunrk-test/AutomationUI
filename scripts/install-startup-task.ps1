# =========================================================================
# Automation Studio -- Install Windows Startup Task
# Registers Task Scheduler task to launch Automation Studio at User Logon
# =========================================================================
[CmdletBinding()]
param (
    [string]$FrameworkRoot,
    [switch]$NoPause
)

# Check for Administrator elevation
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "[INFO] Administrator privileges are required to register a scheduled task with highest privileges." -ForegroundColor Yellow
    Write-Host "[INFO] Requesting elevation..." -ForegroundColor Cyan
    try {
        $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
        if ($FrameworkRoot) { $argList += " -FrameworkRoot `"$FrameworkRoot`"" }
        Start-Process powershell.exe -ArgumentList $argList -Verb RunAs -Wait
        exit 0
    } catch {
        Write-Host "[ERROR] Administrator approval was denied or cancelled." -ForegroundColor Red
        exit 1
    }
}

if (-not $FrameworkRoot) {
    $FrameworkRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
}

$StartupScript = Join-Path $PSScriptRoot "startup-controller.ps1"
$TaskName      = "AutomationStudioStartup"

Write-Host ""
Write-Host "=========================================================================" -ForegroundColor Cyan
Write-Host "  Automation Studio -- Task Scheduler Installer" -ForegroundColor Cyan
Write-Host "=========================================================================" -ForegroundColor Cyan
Write-Host "Task Name:      $TaskName"
Write-Host "Target User:    $env:USERNAME"
Write-Host "Startup Script: $StartupScript"
Write-Host "Trigger:        At Windows User Logon (Interactive)"
Write-Host "Run Level:      Highest Available (Elevated for Service Management)"
Write-Host "=========================================================================" -ForegroundColor Cyan
Write-Host ""

# Verify startup script exists
if (-not (Test-Path $StartupScript)) {
    Write-Host "[ERROR] Startup script not found at: $StartupScript" -ForegroundColor Red
    exit 1
}

try {
    # 1. Remove existing task if already registered
    $existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($existingTask) {
        Write-Host "[INFO] Existing task '$TaskName' detected. Updating..." -ForegroundColor Yellow
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    }

    # 2. Define Action (hidden powershell running startup-controller.ps1)
    $actionArgs = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$StartupScript`""
    $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $actionArgs

    # 3. Define Trigger: AtLogon for current user
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME

    # 4. Define Principal: Highest privileges to manage Windows services
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -RunLevel Highest -LogonType Interactive

    # 5. Define Settings: Ignore new instances, don't stop on battery
    $settings = New-ScheduledTaskSettingsSet `
        -AllowStartIfOnBatteries `
        -DontStopIfGoingOnBatteries `
        -MultipleInstances IgnoreNew `
        -ExecutionTimeLimit (New-TimeSpan -Hours 2)

    # 6. Register Task
    Register-ScheduledTask `
        -TaskName $TaskName `
        -Action $action `
        -Trigger $trigger `
        -Principal $principal `
        -Settings $settings `
        -Description "Automation Studio Auto-Startup, Service Check and Supervision on Windows User Login" | Out-Null

    # 7. Verify Registration
    $verified = Get-ScheduledTask -TaskName $TaskName -ErrorAction Stop

    Write-Host "[OK] Task '$TaskName' successfully registered in Windows Task Scheduler!" -ForegroundColor Green
    Write-Host "[OK] State: $($verified.State)" -ForegroundColor Green
    Write-Host ""
    Write-Host "Automation Studio will now launch automatically each time '$env:USERNAME' logs in." -ForegroundColor White
} catch {
    Write-Host "[ERROR] Failed to register scheduled task: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

if (-not $NoPause) {
    Write-Host ""
    Write-Host "Press any key to exit . . ."
    [System.Console]::ReadKey($true) | Out-Null
}
