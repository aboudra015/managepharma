@echo off
REM Clic droit > Executer en tant qu administrateur
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0installer.ps1"
pause
