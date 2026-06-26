@echo off
REM ============================================================
REM RUN_LAN_FIX_WINDOWS.bat
REM Menjalankan E-SmartLelang agar bisa dibuka perangkat lain
REM dalam satu jaringan WiFi.
REM ============================================================
cd /d "%~dp0"

echo.
echo [1/3] Mencoba membuka akses Windows Firewall untuk port 8000...
netsh advfirewall firewall add rule name="E-SmartLelang FastAPI 8000" dir=in action=allow protocol=TCP localport=8000 >nul 2>&1
if %errorlevel% neq 0 (
  echo Firewall belum bisa diubah otomatis. Jika device lain tidak bisa akses,
  echo jalankan file ini dengan klik kanan lalu Run as administrator.
) else (
  echo Firewall port 8000 sudah diizinkan.
)

echo.
echo [2/3] Daftar IPv4 di komputer ini. Pilih IPv4 pada adapter Wi-Fi:
ipconfig | findstr /R /C:"IPv4"

echo.
echo [3/3] Menjalankan server LAN...
echo Setelah server aktif, buka dari HP/laptop lain:
echo http://IP-WIFI-LAPTOP-INI:8000/web/index.html
echo Contoh: http://192.168.1.10:8000/web/index.html
echo.
npm run dev:lan
pause

