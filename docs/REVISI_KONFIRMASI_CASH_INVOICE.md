# Revisi Konfirmasi Pembayaran, Bukti Cash, dan Invoice

## Ringkasan

Revisi ini dilakukan secara terbatas pada modul pembayaran dan tampilan invoice tanpa mengubah struktur transaksi utama maupun sistem role yang sudah berjalan.

## Perubahan Fungsional

### 1. Tombol konfirmasi pembayaran untuk admin

Pada halaman admin, setiap pembayaran yang belum lunas sekarang menampilkan panel **Validasi Admin** dan tombol **Konfirmasi Pembayaran**.

- QRIS dan dompet digital dapat dikonfirmasi admin setelah data pembayaran tersedia.
- Pembayaran cash menampilkan tombol yang sama, tetapi tombol dinonaktifkan sampai gambar bukti transaksi diunggah.
- Konfirmasi status `paid` tetap divalidasi di backend dan hanya dapat dilakukan oleh role `admin`.

### 2. Bukti transaksi cash berupa gambar

Metode cash tidak lagi langsung berstatus menunggu konfirmasi. Alurnya menjadi:

1. Pembeli membuat pembayaran cash.
2. Status awal pembayaran adalah `pending`.
3. Pembeli mengunggah gambar bukti transaksi.
4. Sistem menyimpan gambar ke `uploads/payment-proofs/`.
5. Status otomatis berubah menjadi `waiting_confirmation`.
6. Admin memeriksa gambar dan menekan **Konfirmasi Pembayaran**.
7. Status berubah menjadi `paid`.

Ketentuan file:

- Format: JPG, PNG, atau WEBP.
- Ukuran maksimal: 5 MB.
- Penjual tidak dapat mengunggah bukti pembayaran pembeli.
- Pembeli hanya dapat mengunggah bukti untuk transaksinya sendiri.

### 3. Cetak invoice setelah konfirmasi admin

Tombol **Cetak Invoice PDF** hanya muncul apabila status pembayaran sudah `paid`.

Invoice PDF diperbarui dengan:

- latar putih dan hijau muda;
- nomor invoice yang lebih terbaca;
- nominal transaksi yang lebih tegas;
- stempel **LUNAS**;
- waktu konfirmasi admin;
- tabel detail transaksi yang terang;
- keterangan validasi pembayaran.

## File yang Diubah

- `app/routers/payments.py`
- `app/services/payment_service.py`
- `frontend/app.js`
- `frontend/styles.css`
- seluruh file HTML di folder `frontend/` untuk pembaruan cache aset
- `README.md`
- `package.json`

## Endpoint Baru

```text
POST /payments/{payment_id}/proof
```

Form field:

```text
proof
```

Endpoint menerima file gambar bukti transaksi cash dan otomatis mengubah status menjadi `waiting_confirmation`.

## Cara Memeriksa

1. Login sebagai pembeli.
2. Buka halaman transaksi.
3. Pilih metode **Cash (Unggah Bukti)**.
4. Buat pembayaran.
5. Unggah gambar bukti transaksi.
6. Login sebagai admin.
7. Buka **Dashboard Admin → Pembayaran & Invoice**.
8. Periksa gambar bukti transaksi.
9. Klik **Konfirmasi Pembayaran**.
10. Setelah status menjadi **Lunas**, klik **Cetak Invoice PDF**.

## Catatan Kompatibilitas

Pembayaran cash lama yang belum memiliki gambar bukti tetap dapat terlihat. Tombol konfirmasi admin akan dinonaktifkan sampai bukti gambar diunggah. Tidak ada perubahan tabel database karena path bukti menggunakan field `payment_url` yang sudah tersedia.
