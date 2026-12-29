@echo off
setlocal
cd /d "%~dp0"
title DDL Community - LAN
set "LOCAL_URL=http://127.0.0.1:8790/"

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%LOCAL_URL%api/community/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch { }; exit 1"
if not errorlevel 1 (
  start "" "%LOCAL_URL%"
  echo LAN community is already running.
  echo Open http://YOUR-PC-IP:8790/ on phones connected to the same Wi-Fi.
  timeout /t 8 /nobreak >nul
  exit /b 0
)

echo Checking the local community service on 8787...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8787/api/community/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch { }; exit 1"
if errorlevel 1 (
  echo Starting the community service...
  call :start_server
  timeout /t 3 /nobreak >nul
)

echo Starting the LAN bridge on port 8790...
call :start_bridge
timeout /t 2 /nobreak >nul

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%LOCAL_URL%api/community/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch { }; exit 1"
if errorlevel 1 (
  echo.
  echo The LAN bridge did not start. Check the "DDL LAN Bridge" window.
  echo.
  timeout /t 12 /nobreak >nul
  exit /b 1
)

start "" "%LOCAL_URL%"
echo.
echo ============================================================
echo  On this PC:      http://127.0.0.1:8790/
echo  Same Wi-Fi:      http://YOUR-PC-IP:8790/
echo.
echo  To find YOUR-PC-IP:
echo    1. Press Win + R, type cmd, press Enter
echo    2. Type: ipconfig
echo    3. Use the IPv4 address, for example 192.168.1.23
echo.
echo  If a phone cannot open it:
echo    - allow Node.js in Windows Firewall
echo    - make sure both devices use the same Wi-Fi
echo    - campus / guest Wi-Fi may block device-to-device access;
echo      use a phone hotspot or home router instead.
echo.
echo  Keep the "DDL LAN Bridge" window open while classmates use it.
echo ============================================================
echo.
timeout /t 12 /nobreak >nul
exit /b 0

:start_server
set "NODE="
where node >nul 2>nul
if not errorlevel 1 set "NODE=node"
if defined NODE goto :server_launch
set "BUNDLED=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if exist "%BUNDLED%" set "NODE=%BUNDLED%"
:server_launch
if not defined NODE (
  echo Node.js was not found.
  echo Install Node.js 22+ or start the community from DeepSeek Harness.
  timeout /t 10 /nobreak >nul
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%NODE%' -ArgumentList 'community-server\server.mjs' -WorkingDirectory '%CD%' -WindowStyle Minimized"
exit /b 0

:start_bridge
set "NODE="
where node >nul 2>nul
if not errorlevel 1 set "NODE=node"
if defined NODE goto :bridge_launch
set "BUNDLED=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if exist "%BUNDLED%" set "NODE=%BUNDLED%"
:bridge_launch
if not defined NODE (
  echo Node.js was not found.
  timeout /t 10 /nobreak >nul
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%NODE%' -ArgumentList 'community-server\lan-bridge.mjs' -WorkingDirectory '%CD%' -WindowStyle Normal"
exit /b 0
