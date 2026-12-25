@echo off
setlocal
set "PY=%~dp0..\..\.venv\Scripts\python.exe"
if not exist "%PY%" (
  echo Missing QwenPaw .venv - see README.md
  pause
  exit /b 1
)
"%PY%" -I -B "%~dp0dev.py" %*
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if "%~1"=="" pause
exit /b %RC%
