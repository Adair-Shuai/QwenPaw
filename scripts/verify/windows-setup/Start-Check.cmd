@echo off
setlocal
title UGSci Windows Setup Check
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -File "%~dp0Check-UGSci.ps1" -Mode Guided
set "result=%ERRORLEVEL%"
echo.
pause
exit /b %result%
