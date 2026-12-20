@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org/en/download and try again.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"
if errorlevel 1 (
  echo Install Node.js 22 or newer from https://nodejs.org/en/download and try again.
  pause
  exit /b 1
)
if exist "Zyro Runtime\desktop.mjs" (
  node "Zyro Runtime\desktop.mjs"
) else (
  node desktop.mjs
)
if errorlevel 1 pause
