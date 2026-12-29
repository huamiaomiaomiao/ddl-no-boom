@echo off
setlocal
cd /d "%~dp0"
title DDL Community - Tests

set "NODE="
where node >nul 2>nul
if not errorlevel 1 set "NODE=node"
if defined NODE goto :run
set "BUNDLED=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if exist "%BUNDLED%" set "NODE=%BUNDLED%"
:run
if not defined NODE (
  echo Node.js was not found.
  echo Install Node.js 22+ or run this from DeepSeek Harness.
  timeout /t 10 /nobreak >nul
  exit /b 1
)

echo Running community regression tests...
echo.
"%NODE%" "community-server\test.mjs"
set "CODE=%ERRORLEVEL%"
echo.
if "%CODE%"=="0" (
  echo Tests passed.
) else (
  echo Tests failed with exit code %CODE%.
)
timeout /t 15 /nobreak >nul
exit /b %CODE%
