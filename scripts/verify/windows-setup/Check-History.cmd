@echo off
setlocal
title UGSci Windows Setup History
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -File "%~dp0Check-UGSci.ps1" -Mode History
set "result=%ERRORLEVEL%"
echo.
pause
exit /b %result%
