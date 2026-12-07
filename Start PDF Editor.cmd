@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 20.16 or later, then run this launcher again.
  pause
  exit /b 1
)
if not exist "node_modules\pdfjs-dist\build\pdf.mjs" goto install
if not exist "node_modules\pdf-lib\dist\pdf-lib.min.js" goto install
goto run

:install
(
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

:run
node server.mjs --open
if errorlevel 1 pause
