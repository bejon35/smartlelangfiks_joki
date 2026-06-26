# Revisi Final Akses Admin dan Layout

## Tujuan

Revisi ini bersifat minimal dan mempertahankan struktur database serta alur transaksi utama. Fokusnya adalah memastikan admin memiliki akses penuh untuk mengawasi dan mengontrol penjualan, tetapi tetap **tidak dapat mengajukan bid**.

## File yang Diubah

- `app/main.py`
  - URL utama `/` sekarang mengarah ke beranda `/web/index.html`.
  - Health check dipindahkan ke `/health`.
- `frontend/app.js`
  - Halaman operasional mewajibkan login.
  - Redirect setelah login divalidasi berdasarkan role.
  - Admin mendapat akses frontend ke seluruh halaman operasional.
  - Bid dibatasi secara eksplisit hanya untuk role `pembeli`.
  - Detail penjualan menampilkan data produk dan lelang yang lebih lengkap.
  - Struktur kartu invoice dirapikan agar nomor invoice dan nominal tidak bertabrakan.
  - Logout kembali ke beranda.
- `frontend/admin.html`
  - Ditambahkan navigasi kontrol admin untuk penjualan, transaksi, invoice, dan pengiriman.
  - Panel transaksi dan pembayaran disusun ulang agar invoice tidak terpotong.
- `frontend/index.html`
  - Beranda menjadi titik awal aplikasi.
  - Link operasional meminta login terlebih dahulu.
  - Tombol masuk tidak tampil lagi setelah sesi aktif.
- `frontend/lelang.html`
  - Marketplace hanya dapat dibuka setelah login.
- `frontend/styles.css`
  - Layout admin, transaksi, pembayaran, invoice, QRIS, detail lelang, serta responsivitas diperbaiki.
  - Kontrol bid disembunyikan secara paksa untuk tema admin sebagai perlindungan UI tambahan.
- Seluruh file `frontend/*.html`
  - Ditambahkan versi cache pada CSS dan JavaScript agar browser tidak memakai file lama.

## Kontrol Role

- **Admin**: dapat melihat seluruh lelang, detail lelang, transaksi, pembayaran, invoice, dan pengiriman; dapat menutup lelang, mengonfirmasi pelunasan, dan memperbarui pengiriman.
- **Pembeli**: tetap menjadi satu-satunya role yang dapat mengajukan bid.
- **Penjual**: tetap dapat membuat dan mengelola lelang miliknya sendiri.
- Endpoint bid tetap dilindungi oleh backend menggunakan `require_roles(UserRole.pembeli)` dan pemeriksaan tambahan pada service.

## Pengujian yang Dilakukan

- Kompilasi seluruh file Python.
- Pemeriksaan sintaks JavaScript dengan `node --check`.
- Parsing seluruh file HTML.
- Pengujian integrasi FastAPI:
  - root mengarah ke beranda;
  - admin dapat melihat seluruh lelang dan detailnya;
  - admin dan penjual ditolak saat mencoba bid;
  - pembeli dapat bid;
  - admin dapat menutup lelang;
  - admin dapat melihat transaksi dan pembayaran;
  - admin dapat membuat invoice, mengonfirmasi pelunasan, serta memperbarui pengiriman;
  - pembeli dan penjual ditolak saat mengakses endpoint khusus admin.

## Cara Menjalankan

1. Ekstrak ZIP.
2. Buka terminal pada folder hasil ekstrak.
3. Jalankan:

```bash
npm install
npm run dev
```

Alternatif Windows: klik dua kali `RUN_WINDOWS.bat`.

4. Buka:

```text
http://127.0.0.1:8000
```

Alamat tersebut otomatis membuka beranda.

## Catatan Cache

Versi CSS dan JavaScript sudah diperbarui. Jika browser masih menampilkan tampilan lama, tutup tab lama lalu buka kembali `http://127.0.0.1:8000`.
