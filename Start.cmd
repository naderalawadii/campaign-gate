@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Campaign Gate by Nader Al-Awadi
pushd "%~dp0" || goto fail
echo.
echo =======================================
echo   Campaign Gate by Nader Al-Awadi
echo =======================================
echo.
if exist ".runtime\node\node.exe" set "PATH=%CD%\.runtime\node;%PATH%"
set "NODE_MAJOR="
where node.exe >nul 2>nul
if not errorlevel 1 for /f %%V in ('node -p "process.versions.node.split('.')[0]"') do set "NODE_MAJOR=%%V"
if not "%NODE_MAJOR%"=="24" (
  echo Installing required Node.js 24 and dependencies for this user...
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%CD%\Install-Windows.ps1" -InstallDir "%CD%" -PrepareOnly
  if errorlevel 1 goto fail
  if exist ".runtime\node\node.exe" set "PATH=%CD%\.runtime\node;%PATH%"
)
where npm.cmd >nul 2>nul || goto fail
if not exist "node_modules\pg\package.json" (
  echo Installing Campaign Gate dependencies...
  call npm.cmd ci --ignore-scripts
  if errorlevel 1 goto fail
)
if not exist ".env" (
  echo Starting the private installation wizard...
  call npm.cmd run setup
  if errorlevel 1 goto fail
)
echo Opening Campaign Gate. Keep this window open while you use the local app.
call npm.cmd start
if errorlevel 1 goto fail
goto done
:fail
echo.
echo Could not start Campaign Gate. Read docs\WINDOWS.md or open a GitHub issue.
pause
:done
popd
endlocal
