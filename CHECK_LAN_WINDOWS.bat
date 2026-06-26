@echo off
REM File diagnosis koneksi LAN E-SmartLelang.
echo ===== IP ADDRESS =====
ipconfig | findstr /R /C:"IPv4"
echo.
echo ===== PORT 8000 =====
netstat -ano | findstr :8000
echo.
echo Jika tidak ada LISTENING pada 0.0.0.0:8000, jalankan RUN_LAN_FIX_WINDOWS.bat.
pause
