@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo  E-SmartLelang - Windows Runner
echo  Aplikasi: http://127.0.0.1:8000/web/index.html
echo  API Docs : http://127.0.0.1:8000/docs
echo ============================================================
echo.

if not exist ".venv\Scripts\python.exe" (
  echo Membuat virtual environment Python...
  py -3 -m venv .venv
  if errorlevel 1 (
    echo Gagal membuat venv. Pastikan Python 3.10+ sudah terinstall.
    pause
    exit /b 1
  )
)

echo Install dependency Python...
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 (
  echo Gagal install dependency Python. Cek koneksi internet atau jalankan ulang.
  pause
  exit /b 1
)

echo.
echo Server berjalan. Buka: http://127.0.0.1:8000/web/index.html
echo.
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pause
