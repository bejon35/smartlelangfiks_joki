# Revisi Invoice, QRIS, dan Admin

Perubahan:

1. Invoice dibuat lebih rapi dengan kartu khusus invoice.
2. Tombol **Download PDF** tersedia pada setiap invoice.
3. Metode QRIS menampilkan QRIS simulasi visual, bukan payload mentah.
4. Tombol **Bayar QRIS Simulasi** memproses callback sandbox dan langsung mengubah status pembayaran menjadi `paid`.
5. Setelah pembayaran QRIS paid, transaksi ikut berubah menjadi `paid` dan shipping otomatis dibuat.
6. Admin dapat memantau:
   - seluruh lelang,
   - seluruh transaksi,
   - seluruh pembayaran/invoice,
   - konfirmasi COD,
   - simulasi pembayaran,
   - pengiriman,
   - akun pengguna.
7. Bug event handler tombol `data-create-payment` dan `data-simulate-payment` sudah diperbaiki.

Catatan: QRIS pada project ini adalah simulasi lokal untuk demo sistem, bukan integrasi payment gateway asli.
