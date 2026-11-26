@echo off
cd /d "%~dp0"
start "arxiu-server" /min cmd /c "node serve.mjs 8123"
timeout /t 2 >nul
start "" http://127.0.0.1:8123/
