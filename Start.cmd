@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 first & pause & exit /b 1)
if not exist node_modules call npm ci --ignore-scripts || goto error
if not exist .env call npm run setup || goto error
call npm start
:error
pause
