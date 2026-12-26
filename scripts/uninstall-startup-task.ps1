# =========================================================================
# Automation Studio -- Uninstall Windows Startup Task
# Removes Task Scheduler task for Automation Studio
# =========================================================================
[CmdletBinding()]
param (
    [switch]$NoPause
)

# Check for Administrator elevation
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "[INFO] Administrator privileges are required to modify scheduled tasks." -ForegroundColor Yellow
    Write-Host "[INFO] Requesting elevation..." -ForegroundColor Cyan
    try {
        Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs -Wait
        exit 0
    } catch {
        Write-Host "[ERROR] Administrator approval was denied or cancelled." -ForegroundColor Red
        exit 1
    }
}

$TaskName = "AutomationStudioStartup"

Write-Host ""
Write-Host "=========================================================================" -ForegroundColor Cyan
Write-Host "  Automation Studio -- Task Scheduler Uninstaller" -ForegroundColor Cyan
Write-Host "=========================================================================" -ForegroundColor Cyan

try {
    $existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($existingTask) {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Host "[OK] Task '$TaskName' was successfully removed from Windows Task Scheduler." -ForegroundColor Green
    } else {
        Write-Host "[INFO] Task '$TaskName' does not exist in Windows Task Scheduler. Nothing to remove." -ForegroundColor Yellow
    }
} catch {
    Write-Host "[ERROR] Failed to unregister scheduled task: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

if (-not $NoPause) {
    Write-Host ""
    Write-Host "Press any key to exit . . ."
    [System.Console]::ReadKey($true) | Out-Null
}
