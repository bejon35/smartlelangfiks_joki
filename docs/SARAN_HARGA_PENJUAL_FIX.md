# Perbaikan Saran Harga Penjual

Perubahan ini menjadikan rekomendasi harga sebagai acuan opsional, bukan batas wajib bagi harga pembuka lelang.

## Alur baru

1. Penjual mengisi Harga Pembuka sesuai pilihannya.
2. Tombol **Hitung Harga** menampilkan estimasi pasar.
3. Setelah estimasi tersedia, muncul dua pilihan:
   - **Gunakan Saran** untuk mengisi Harga Pembuka memakai nilai rekomendasi.
   - **Gunakan Harga Awal** untuk mempertahankan nilai yang sebelumnya dimasukkan penjual.
4. Penjual tetap dapat mengubah Harga Pembuka secara manual sebelum memublikasikan lelang.

## Perubahan backend

Validasi yang sebelumnya menolak harga pembuka di luar rentang rekomendasi AI telah dihapus. Backend tetap menyimpan nilai minimum, rekomendasi, dan maksimum sebagai referensi, sedangkan `base_price` dan `current_price` mengikuti keputusan penjual.
