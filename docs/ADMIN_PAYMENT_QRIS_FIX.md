# Revisi Admin, Layout Pembayaran, dan QRIS

Perubahan yang diterapkan:

1. Role admin diberi akses inspeksi penuh ke seluruh workspace frontend, termasuk halaman penjual, pembeli, transaksi, pengiriman, dan pengaturan.
2. Endpoint lelang diperluas agar admin dapat memakai alur demo penjual dan pembeli: membuat lelang dan melakukan bid pada lelang yang bukan dibuat oleh akun admin tersebut.
3. Tombol **Detail Live** sekarang berfungsi pada halaman admin dan penjual karena dialog live sudah ditambahkan pada kedua halaman tersebut.
4. Layout kartu pembayaran diperbaiki agar detail invoice, QRIS, dan tombol aksi tidak keluar dari kartu pada panel sempit maupun layar HP.
5. QRIS buatan grid diganti menjadi gambar QRIS dari file yang dikirim pengguna: `frontend/assets/qris-simulasi.png`.

Catatan: QRIS tetap bersifat simulasi karena alur pembayaran masih memakai endpoint sandbox lokal.

## Update QRIS
Gambar QRIS simulasi telah diganti menggunakan file QRIS terbaru dari pengguna. Asset yang digunakan: `frontend/assets/qris-simulasi.png`.
