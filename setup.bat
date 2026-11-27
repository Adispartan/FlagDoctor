@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ============================================
echo  FlagDoctor - setup
echo ============================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found on PATH. Install Node.js 22.12+ and npm 10+ first.
  exit /b 1
)

echo [1/3] Installing all npm workspace dependencies...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed.
  exit /b 1
)
echo       Dependencies installed.

echo [2/3] Preparing .env...
if not exist ".env.example" (
  echo [WARN] .env.example not found; skipping .env creation.
) else if exist ".env" (
  echo       .env already exists; keeping it unchanged.
) else (
  copy /Y ".env.example" ".env" >nul
  if errorlevel 1 (
    echo [ERROR] Failed to create .env from .env.example.
    exit /b 1
  )
  echo       Created .env from .env.example. Fill in any secrets locally; never commit it.
)

echo.
echo [3/3] Running guided configuration...
if exist "flagdoctor.yaml" (
  echo       flagdoctor.yaml already exists; skipping guided setup.
) else (
  call npm run flagdoctor -- init
  if errorlevel 1 (
    echo [ERROR] Guided setup did not complete. Run "run.bat init" to try again.
    exit /b 1
  )
)

echo.
echo Setup complete. Next: run.bat scan --env development
exit /b 0
