<<<<<<< HEAD

## Perbaikan NPM ETIMEDOUT

Versi ini sudah tidak memakai dependency Node eksternal untuk menjalankan aplikasi. `package-lock.json` dihapus agar `npm install` tidak lagi mencoba mengakses registry internal OpenAI.

Cara menjalankan:

```bash
npm install
npm run dev
```

Buka aplikasi:

```text
http://127.0.0.1:8000/web/index.html
```

Alternatif Windows tanpa NPM: klik dua kali `RUN_WINDOWS.bat`.

# E-SmartLelang — Production Ready Refactor

Platform lelang hasil pertanian berbasis **FastAPI + frontend existing** yang sudah direfactor ke pola clean architecture.

## Struktur Clean Architecture

```text
app/
  routers/      endpoint layer saja
  services/     business logic
  models/       SQLAlchemy database schema
  schemas/      Pydantic validation schema
  websockets/   real-time auction logic
  core/         config & security
```

## Role Sistem

Role yang aktif:

- `admin`
- `petani`
- `pembeli`

Semua endpoint utama memakai JWT. Endpoint yang tidak sesuai role mengembalikan `403`.

## Fitur Utama

- JWT authentication.
- Pemisahan dashboard petani, pembeli, admin.
- Tabel minimal: `users`, `products`, `auctions`, `bids`, `transactions`, `payments`, `shipping`.
- Validasi produk minimal 1 kg.
- AI harga: `min_price`, `recommended_price`, `max_price`.
- Saran harga AI hanya menjadi referensi; harga pembuka tetap ditentukan penjual.
- WebSocket auction room:
  - `bid_update`
  - `user_join`
  - `user_leave`
  - `auction_timer`
  - `auction_end`
- Auto winner saat auction selesai:
  - winner = highest bid
  - harga sama = earliest bid wins
  - status auction = `closed`
- Payment sandbox:
  - `cash` / COD → `waiting_confirmation`, admin konfirmasi → `paid`
  - `qris` → QR payload simulasi berisi transaction ID dan amount
  - `e_wallet` → payment URL simulasi
- Proteksi double payment.
- Shipping tracking: `packed`, `shipped`, `delivered`.
- Riwayat transaksi petani dan pembeli.

## Menjalankan Project Lokal

Cara paling aman untuk Windows/Git Bash:

```bash
npm install
npm run dev
```

Setelah terminal menampilkan `Uvicorn running`, buka:

```text
http://127.0.0.1:8000/web/index.html
```

Jangan membuka `http://127.0.0.1` saja, karena port default browser adalah 80 dan aplikasi ini berjalan di port `8000`.

Frontend sudah disajikan langsung oleh FastAPI melalui `/web/index.html`, sehingga Vite tidak wajib dijalankan. Bila tetap ingin menjalankan frontend Vite secara terpisah, gunakan dua terminal:

Terminal 1:

```bash
npm run dev:api
```

Terminal 2:

```bash
npm run dev:vite
```

Lalu buka `http://127.0.0.1:5173/`.

API Docs:

```text
http://127.0.0.1:8000/docs
```

## Akun Demo

| Role | Email | Password |
|---|---|---|
| Admin | `admin@lelangtani.local` | `Admin123!` |
| Petani | `petani@lelangtani.local` | `Petani123!` |
| Pembeli | `pembeli@lelangtani.local` | `Pembeli123!` |
| Pembeli 2 | `pembeli2@lelangtani.local` | `Pembeli123!` |

## Deployment Notes

Untuk deploy VPS / Railway / Render:

1. Set `SECRET_KEY` minimal 32 karakter acak.
2. Set `DATABASE_URL` ke PostgreSQL/MySQL bila production sungguhan.
3. Set `CORS_ORIGINS` ke domain frontend, contoh: `https://domainanda.com`.
4. Jalankan dengan server ASGI yang mendukung WebSocket, misalnya `uvicorn`.
5. Pastikan reverse proxy mendukung header upgrade WebSocket.

Contoh start command:

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

## Catatan Migrasi Lokal

Jika ditemukan file SQLite lama dari struktur sebelum refactor, aplikasi akan membackup file lama menjadi `*.legacy-YYYYMMDDHHMMSS.db` lalu membuat schema baru agar demo tidak error.


## Update Frontend Split Refresh

Frontend sudah dipisah menjadi beberapa halaman agar tidak semua fitur berada dalam satu dashboard:

- `/web/index.html` = beranda
- `/web/login.html` = login/register
- `/web/petani.html` = dashboard petani
- `/web/pembeli.html` = dashboard pembeli
- `/web/admin.html` = dashboard admin/pelelang
- `/web/lelang.html` = marketplace lelang
- `/web/transaksi.html` = payment dan invoice
- `/web/pengiriman.html` = shipping tracking

File frontend utama sudah diberi komentar berbahasa Indonesia agar fungsi kode lebih mudah dipahami.

## Revisi Final Akses Admin dan Layout

Versi ini memastikan URL utama membuka beranda, seluruh halaman operasional meminta login, admin dapat mengakses dan mengontrol seluruh proses penjualan, dan bid tetap eksklusif untuk pembeli. Layout admin, transaksi, pembayaran, invoice, QRIS, dan detail penjualan telah dirapikan serta dibuat responsif.

Dokumentasi perubahan: `docs/REVISI_FINAL_ADMIN_LAYOUT.md`.

## Revisi Bukti Cash, Batas 30 Menit, dan Admin Tunggal

Versi ini menambahkan tiga pengamanan utama:

- Area **Pilih Foto Bukti** untuk pembayaran cash tampil langsung pada Workspace Pembeli dan halaman Transaksi.
- Pembayaran memiliki batas waktu 30 menit sejak transaksi dibuat. Jika tidak dikonfirmasi admin, transaksi dibatalkan dan lelang dibuka kembali sebagai ronde baru selama 30 menit.
- Sistem hanya mengizinkan satu akun admin aktif. Pendaftaran publik hanya menyediakan akun penjual dan pembeli.

Dokumentasi lengkap: `docs/REVISI_BUKTI_CASH_TIMEOUT_ADMIN_TUNGGAL.md`.

## Revisi Akhir: Bukti Cash, Password, Kategori, dan Foto Produk

Versi `2.0.7` menambahkan perbaikan berikut:

- Area unggah bukti cash kini tampil untuk pembeli terkait dan admin pada kartu pembayaran cash yang belum lunas.
- Semua role dapat mengganti password melalui halaman **Pengaturan**.
- Kategori produk baru dibatasi menjadi radio **Sayur** atau **Buah** dan divalidasi kembali oleh backend.
- Foto produk penjual wajib dipilih, divalidasi, benar-benar disimpan di folder `uploads`, dan ditampilkan pada kartu serta detail lelang.
- Path frontend dan uploads menggunakan lokasi absolut project sehingga lebih stabil saat dijalankan dari Windows, terminal, atau npm script.

Dokumentasi lengkap: `docs/REVISI_AKHIR_UPLOAD_PASSWORD_KATEGORI.md`.
=======
# smartlelangfiks_joki
>>>>>>> 5cd17bd11f8e6bef969f456b279d4c30ef4de21d
