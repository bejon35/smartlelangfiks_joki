# Revisi Bukti Cash, Timeout Pembayaran, dan Admin Tunggal

## 1. Unggah Foto Bukti Pembayaran Cash

Area unggah bukti cash sekarang ditampilkan langsung pada **Workspace Pembeli** di bagian **Pembayaran & Bukti Cash**, serta tetap tersedia pada halaman **Transaksi**.

Alur:

1. Pembeli memenangkan lelang.
2. Pembeli memilih metode **Cash — unggah foto bukti**.
3. Pembeli menekan **Buat Pembayaran**.
4. Kartu pembayaran cash menampilkan tombol **Pilih Foto Bukti**.
5. Pembeli memilih JPG, PNG, atau WEBP maksimal 5 MB.
6. Pembeli menekan **Unggah dan Ajukan ke Admin**.
7. Status berubah menjadi **Menunggu Konfirmasi**.
8. Admin memeriksa bukti dan mengonfirmasi pembayaran.

Perbaikan tambahan: bila invoice masih berstatus pending dan pengguna mengganti metode dari QRIS/dompet digital ke cash, konfigurasi invoice aktif ikut berubah sehingga area unggah foto benar-benar muncul.

## 2. Batas Pembayaran 30 Menit

Batas waktu dihitung sejak transaksi terbentuk setelah lelang ditutup dan pemenang ditentukan.

Jika 30 menit terlewati sebelum admin mengonfirmasi pelunasan:

- transaksi berubah menjadi `cancelled`;
- invoice yang belum lunas berubah menjadi `failed`;
- lelang berubah menjadi `open`;
- pemenang lama dikosongkan;
- harga berjalan kembali ke harga pembuka;
- ronde lelang baru berlangsung selama 30 menit;
- bid lama tetap tersimpan sebagai riwayat, tetapi tidak dipakai untuk menentukan pemenang ronde baru.

Backend memeriksa tenggat secara periodik setiap 10 detik dan juga pada saat endpoint transaksi, pembayaran, atau lelang diakses. Frontend menampilkan hitung mundur `MM:SS`; saat waktu habis, data dimuat ulang dan status terbaru ditampilkan.

## 3. Satu Akun Admin Aktif

- Pendaftaran publik hanya menampilkan role pembeli dan penjual.
- Backend menolak pembuatan admin kedua.
- Saat startup, bila database lama memiliki lebih dari satu admin aktif, akun admin aktif paling lama dipertahankan dan admin aktif lainnya dinonaktifkan tanpa menghapus datanya.
- Akun demo admin tetap tersedia pada instalasi baru saat `SEED_DEMO_DATA=true`.

## File yang Diubah

- `app/main.py`
- `app/models/payment.py`
- `app/models/transaction.py`
- `app/schemas/transaction.py`
- `app/services/auth_service.py`
- `app/services/auction_service.py`
- `app/services/payment_service.py`
- `app/services/transaction_service.py`
- `frontend/app.js`
- `frontend/styles.css`
- `frontend/login.html`
- `frontend/pembeli.html`
- seluruh HTML frontend untuk pembaruan cache aset
- `README.md`
- `package.json`

## Pemeriksaan

- Kompilasi Python berhasil.
- Sintaks JavaScript berhasil.
- Parsing HTML berhasil.
- Registrasi admin kedua ditolak.
- Invoice pending dapat diganti ke metode cash.
- Unggah gambar cash berhasil dan status menjadi menunggu konfirmasi.
- Pelunasan oleh pembeli ditolak; admin dapat mengonfirmasi.
- Transaksi lewat 30 menit dibatalkan dan lelang dibuka kembali.
- Ronde lelang baru menggunakan bid yang dibuat setelah waktu pembukaan ulang.
