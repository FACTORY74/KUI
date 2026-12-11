@echo off
setlocal

cd /d "%~dp0"
start "KUI" /b py -3 kui_server.py %*
timeout /t 1 /nobreak >nul
py -3 examples\notepad\notepad.py

endlocal & exit /b %errorlevel%
