@echo off
setlocal enabledelayedexpansion

REM =========================================================================
REM  Automation Studio -- Windows Shutdown Stopper
REM  Delegates orderly shutdown to scripts\shutdown-controller.ps1
REM  Order: Signal Intentional -> Stop Backend -> Stop Supervisor -> Stop Jenkins
REM =========================================================================

title Stop Automation Studio

cd /d "%~dp0"
set "ROOT=%cd%"

echo.
echo =========================================================================
echo   Stopping Automation Studio ^& Jenkins CI Service
echo =========================================================================
echo.

where powershell >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo [ERROR] PowerShell is required to run Automation Studio lifecycle scripts.
  pause
  exit /b 1
)

set "ARGS=%*"
set "ARGS=!ARGS:--no-pause=-NoPause!"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\shutdown-controller.ps1" !ARGS!
set "EXIT_CODE=%ERRORLEVEL%"

exit /b %EXIT_CODE%
