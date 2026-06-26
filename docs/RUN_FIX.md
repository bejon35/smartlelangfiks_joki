# Catatan Perbaikan Run Lokal

Masalah `This site can't be reached` biasanya terjadi karena browser membuka `http://127.0.0.1` tanpa port, atau proses Vite berhenti sehingga `concurrently` ikut mematikan API.

Pada versi ini, `npm run dev` menjalankan FastAPI saja dan frontend disajikan langsung dari:

```text
http://127.0.0.1:8000/web/index.html
```

Perintah utama:

```bash
npm install
npm run dev
```

Bila ingin memakai Vite, jalankan secara terpisah:

```bash
npm run dev:api
npm run dev:vite
```

Lalu buka:

```text
http://127.0.0.1:5173/
```
