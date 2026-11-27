@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ============================================
echo  FlagDoctor - run
echo ============================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found on PATH. Install Node.js 22.12+ and npm 10+ first.
  exit /b 1
)

if not exist "node_modules" (
  echo [WARN] Dependencies not found. Run setup.bat first; attempting npm install now...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    exit /b 1
  )
)

echo [1/2] Building all packages...
call npm run build
if errorlevel 1 (
  echo [ERROR] Build failed.
  exit /b 1
)

echo [2/2] Starting the CLI...
echo       Tip: pass arguments through, e.g. run.bat scan --env development
call npm run flagdoctor -- %*
set "EXITCODE=%ERRORLEVEL%"

echo.
echo FlagDoctor exited with code %EXITCODE%.
exit /b %EXITCODE%
