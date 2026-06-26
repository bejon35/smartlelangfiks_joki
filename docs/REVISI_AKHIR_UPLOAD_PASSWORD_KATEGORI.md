# Revisi Akhir: Bukti Cash, Password, Kategori, dan Foto Produk

## Ringkasan

Revisi ini dilakukan secara minimal pada versi terakhir tanpa mengubah struktur database dan tanpa mengganti alur transaksi utama.

## 1. Unggah Bukti Cash

- Area unggah gambar tampil pada kartu pembayaran cash selama status belum lunas.
- Area tersebut tersedia untuk pembeli terkait dan admin.
- Pembeli dapat mengunggah bukti sendiri, sedangkan admin dapat mengunggah bukti apabila gambar diterima secara langsung/offline.
- Format yang diterima: JPG, PNG, dan WEBP.
- Ukuran maksimal: 5 MB.
- Setelah unggahan berhasil, status pembayaran menjadi `waiting_confirmation`.
- Admin tetap harus menekan tombol konfirmasi pembayaran agar status menjadi `paid`.

## 2. Ganti Password Semua Role

- Form tersedia pada halaman `Pengaturan` untuk admin, penjual, dan pembeli.
- Pengguna wajib memasukkan password saat ini.
- Password baru minimal 8 karakter.
- Konfirmasi password harus sama.
- Password baru harus berbeda dari password lama.
- Password disimpan kembali dalam bentuk hash; tidak ada perubahan struktur database.

Endpoint baru:

```text
PATCH /auth/password
```

## 3. Kategori Produk

- Kategori pada form penjual diubah menjadi radio button.
- Pilihan hanya:
  - Sayur
  - Buah
- Backend juga memvalidasi dua kategori tersebut agar input tidak dapat dimanipulasi dari luar antarmuka.
- Filter kategori pasar lelang diubah menjadi pilihan Sayur/Buah.

## 4. Unggah Foto Produk Penjual

- Foto produk diwajibkan sebelum publikasi.
- Frontend memvalidasi format dan ukuran sebelum request dikirim.
- Backend memvalidasi ulang MIME type dan ukuran file.
- Format yang diterima: JPG, PNG, dan WEBP.
- Ukuran maksimal: 8 MB.
- Lokasi penyimpanan dibuat absolut terhadap folder project agar tidak bergantung pada folder terminal saat aplikasi dijalankan.
- Setelah upload, frontend memeriksa bahwa `image_url` benar-benar dikembalikan backend.
- Foto tampil pada kartu lelang dan detail penjualan.

## File Utama yang Diubah

- `app/core/paths.py`
- `app/main.py`
- `app/routers/auth.py`
- `app/routers/auctions.py`
- `app/schemas/auth.py`
- `app/schemas/auction.py`
- `app/services/auth_service.py`
- `app/services/auction_service.py`
- `app/services/payment_service.py`
- `frontend/app.js`
- `frontend/styles.css`
- `frontend/petani.html`
- `frontend/pengaturan.html`
- `frontend/lelang.html`
- seluruh HTML frontend untuk pembaruan cache aset

## Pemeriksaan

Pemeriksaan yang dilakukan:

- Kompilasi seluruh file Python.
- Pemeriksaan sintaks JavaScript.
- Parsing seluruh HTML.
- Pemeriksaan keseimbangan kurung CSS.
- Login admin, penjual, dan pembeli.
- Ganti password dan login ulang menggunakan password baru.
- Penolakan kategori selain Sayur/Buah.
- Pembuatan lelang dengan kategori valid.
- Unggah foto produk dan akses file melalui URL statis.
- Pembuatan pembayaran cash.
- Unggah bukti cash.
- Konfirmasi pembayaran oleh admin.
