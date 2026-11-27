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

echo [1/2] Installing all npm workspace dependencies...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed.
  exit /b 1
)
echo       Dependencies installed.

echo [2/2] Preparing .env...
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
echo Setup complete. You can now run run.bat.
exit /b 0
