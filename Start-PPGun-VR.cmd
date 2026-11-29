@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-VR.ps1" -OpenBrowser -PPGun
if errorlevel 1 pause
