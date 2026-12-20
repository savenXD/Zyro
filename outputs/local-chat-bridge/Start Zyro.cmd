@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org/en/download
  echo Then close this window and double-click Start Zyro again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"
if errorlevel 1 (
  echo Please update Node.js to version 22 or newer at https://nodejs.org/en/download
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
