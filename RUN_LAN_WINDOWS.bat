@echo off
REM File ini menjalankan E-SmartLelang agar bisa dibuka dari perangkat lain dalam 1 WiFi.
cd /d "%~dp0"
npm run dev:lan
pause
