@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Open %*
if errorlevel 1 pause
