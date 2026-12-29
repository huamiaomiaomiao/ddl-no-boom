@echo off
setlocal
cd /d "%~dp0"
title DDL Community - Firewall

net session >nul 2>&1
if errorlevel 1 (
  echo Requesting administrator permission...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

echo Opening Windows Firewall for the LAN bridge on TCP 8790...
netsh advfirewall firewall delete rule name="DDL Community LAN 8790" >nul 2>&1
netsh advfirewall firewall add rule name="DDL Community LAN 8790" dir=in action=allow protocol=TCP localport=8790 profile=any
if errorlevel 1 (
  echo.
  echo Failed to add the firewall rule. Right-click this file and choose
  echo "Run as administrator", then try again.
  timeout /t 12 /nobreak >nul
  exit /b 1
)

echo.
echo Done. TCP 8790 is now allowed for the local network.
echo Keep 启动局域网社区.cmd running, then open:
echo   http://YOUR-PC-IP:8790/
echo.
timeout /t 10 /nobreak >nul
exit /b 0
