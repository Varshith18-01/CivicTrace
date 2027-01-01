@echo off
cd /d "%~dp0backend"
where node >nul 2>&1
if errorlevel 1 (
 echo This demo needs Node.js 24. Install it and reopen this file.
 pause
 exit /b 1
)
set PORT=4000
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:4000/"
node demo.cjs
pause
