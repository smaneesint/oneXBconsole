@echo off
rem oneXBconsole: puts the stock OneXConsole files back. Double-click this file; Windows asks for administrator rights.
setlocal
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Asking Windows for administrator rights...
  powershell -NoProfile -Command "try { Start-Process -FilePath '%~f0' -Verb RunAs -ErrorAction Stop } catch { Write-Host 'Administrator rights were not given, so nothing was changed.'; Start-Sleep 5 }"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0installer\Restore.ps1"
echo.
pause
