# Revisi Tombol Sesi dan Publikasi Penjual

Perubahan yang diterapkan:

1. Atribut `hidden` kini selalu menyembunyikan elemen, sehingga setelah login tombol **Masuk** hilang dan hanya tombol **Keluar** yang tampil.
2. Input **Harga Pembuka** memakai `step=1`, sehingga nominal Rupiah bulat apa pun yang dipilih penjual tidak lagi ditolak browser. Sebelumnya kombinasi `min=1` dan `step=1000` membuat angka seperti `2662000` dianggap tidak valid karena browser hanya menerima pola `1 + n × 1000`.
3. Publikasi lelang menerima harga saran maupun harga awal selama nominalnya positif.
4. Tombol publikasi dinonaktifkan sementara selama request untuk mencegah data ganda dan dikembalikan saat proses selesai.
5. Backend tetap menyimpan rentang AI sebagai referensi tanpa memaksa harga penjual berada di dalam rentang tersebut.
