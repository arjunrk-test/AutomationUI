@echo off
setlocal enabledelayedexpansion

REM =========================================================================
REM  Automation Studio -- Windows Startup Launcher
REM  Launches startup-controller.ps1 to verify prerequisites,
REM  manage Jenkins CI service, initiate backend supervisor,
REM  and open the default browser.
REM =========================================================================

title Automation Studio -- Starting

cd /d "%~dp0"
set "ROOT=%cd%"

echo.
echo =========================================================================
echo   Starting Automation Studio Lifecycle Controller
echo =========================================================================
echo.

where powershell >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo [ERROR] PowerShell is required to run Automation Studio lifecycle scripts.
  pause
  exit /b 1
)

set "ARGS=%*"
set "ARGS=!ARGS:--no-browser=-NoBrowser!"
set "ARGS=!ARGS:--headless=-Headless!"
set "ARGS=!ARGS:--no-pause=-NoPause!"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\startup-controller.ps1" -FrameworkRoot "%ROOT%" !ARGS!
set "EXIT_CODE=%ERRORLEVEL%"

if %EXIT_CODE% neq 0 (
  echo.
  echo [ERROR] Startup failed with exit code %EXIT_CODE%.
  echo Please inspect logs located at: %%TEMP%%\AutomationStudio\
  echo.
  pause
  exit /b %EXIT_CODE%
)

echo.
echo =========================================================================
echo   Automation Studio is running in the background with process supervision.
echo   You may close this terminal window safely.
echo =========================================================================
echo.

REM Automatically close after 3 seconds if launched interactively
timeout /t 3 /nobreak >nul 2>&1
exit /b 0
