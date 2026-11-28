@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================
echo  FlagDoctor - seed demo flags to Flagsmith
echo ============================================
echo.

set "BASE=https://api.flagsmith.com/api/v1"
set "PROJECT=56836"
rem Placeholder: replace with the real environment id when you have it.
set "ENV_ID="

if not exist ".env" (
  echo [ERROR] .env not found. Run setup.bat first.
  exit /b 1
)

set "TOKEN="
for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
  if /I "%%A"=="FLAGSMITH_TOKEN" set "TOKEN=%%B"
)
set "TOKEN=%TOKEN:"=%"
if not defined TOKEN (
  echo [ERROR] FLAGSMITH_TOKEN is empty in .env.
  exit /b 1
)

echo Project:      %PROJECT%
echo Environment:  %ENV_ID% ^(placeholder - fill in later^)
echo Token:        loaded from .env ^(not displayed^)
echo.

echo Reading existing flags...
curl.exe -sS -f "%BASE%/projects/%PROJECT%/features/?page_size=100" -H "Authorization: Api-Key %TOKEN%" > "%TEMP%\flagdoctor-features.json" 2>"%TEMP%\flagdoctor-features.err"
if errorlevel 1 (
  echo [ERROR] Could not read existing flags. Check FLAGSMITH_TOKEN and the project id.
  type "%TEMP%\flagdoctor-features.err"
  exit /b 1
)

echo.
echo Creating flags:
set /a FAILED=0
call :add new_user_onboarding true
call :add signup_rate_limit true
call :add question_search_v2 true
call :add ai_answer_enabled true
call :add interview_create_beta true
call :add interview_review_v2 true
call :add signup_max_attempts 5
call :add question_page_size 20
call :add welcome_banner_text "Welcome to Intquo"

echo.
echo Intentional typos left out on purpose ^(these should be flagged FD001^):
echo   new_user_onbording, question_serach_v2, interview_crete_beta
echo.
echo Done. %FAILED% failed.
echo Verify with: run.bat scan --env development --ci
echo.
echo Optional FD004 demo, after you know the real ids:
echo   PUT %BASE%/features/featurestates/^<STATE_ID^>/ with
echo   {"feature":^<FEATURE_ID^>,"environment":^<ENV_ID^>,"enabled":true,"feature_state_value":{"type":"bool","boolean_value":true}}

del "%TEMP%\flagdoctor-features.json" >nul 2>&1
del "%TEMP%\flagdoctor-features.err" >nul 2>&1
del "%TEMP%\flagdoctor-create.out" >nul 2>&1
exit /b 0

:add
set "FLAG=%~1"
set "INITIAL=%~2"
findstr /I /C:"!FLAG!" "%TEMP%\flagdoctor-features.json" >nul 2>&1
if not errorlevel 1 (
  echo   skip    !FLAG! ^(already exists^)
  exit /b 0
)
set "BODY={\"name\":\"!FLAG!\",\"type\":\"STANDARD\",\"default_enabled\":true,\"initial_value\":\"!INITIAL!\"}"
curl.exe -sS -f -X POST "%BASE%/projects/%PROJECT%/features/" -H "Authorization: Api-Key %TOKEN%" -H "Content-Type: application/json" -d "%BODY%" > "%TEMP%\flagdoctor-create.out" 2>&1
if errorlevel 1 (
  echo   FAILED  !FLAG!
  type "%TEMP%\flagdoctor-create.out"
  set /a FAILED+=1
) else (
  echo   created !FLAG!
)
exit /b 0
