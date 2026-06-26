# Perbaikan NPM ETIMEDOUT

Error `npm ERR! ETIMEDOUT` terjadi karena `package-lock.json` versi sebelumnya masih menunjuk ke registry internal:

`packages.applied-caas-gateway1.internal.api.openai.org`

Registry tersebut tidak bisa diakses dari komputer lokal pengguna.

## Solusi pada versi ini

1. `package-lock.json` sudah dihapus.
2. Dependency Node eksternal sudah dihapus karena aplikasi sekarang disajikan langsung oleh FastAPI.
3. `.npmrc` diset ke registry publik npm dan `package-lock=false`.

## Cara jalan cepat

```bash
npm install
npm run dev
```

Buka:

```text
http://127.0.0.1:8000/web/index.html
```

## Alternatif tanpa NPM

Klik dua kali file:

```text
RUN_WINDOWS.bat
```

atau jalankan manual:

```bash
py -3 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
