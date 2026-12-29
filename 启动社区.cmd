@echo off
setlocal
cd /d "%~dp0"
set "URL=http://127.0.0.1:8787/"

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%URL%api/community/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch { }; exit 1"
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)

where node >nul 2>nul
if not errorlevel 1 (
  start "DDL Community" /min node "community-server\server.mjs"
  goto wait
)

set "BUNDLED=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if exist "%BUNDLED%" (
  start "DDL Community" /min "%BUNDLED%" "community-server\server.mjs"
  goto wait
)

echo.
echo Node.js was not found.
echo Install Node.js 22+ or start the community from DeepSeek Harness.
echo.
pause
exit /b 1

:wait
timeout /t 3 /nobreak >nul
start "" "%URL%"
exit /b 0
