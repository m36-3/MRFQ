@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if %errorlevel%==0 (
  start "MARFAQ Local Server" cmd /k "cd /d %~dp0 && py -m http.server 8080"
) else (
  start "MARFAQ Local Server" cmd /k "cd /d %~dp0 && python -m http.server 8080"
)
timeout /t 1 /nobreak >nul
start "" "http://localhost:8080/"
endlocal
