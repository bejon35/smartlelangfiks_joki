# Revisi Autentikasi, Warna Role, dan Branding

Perubahan utama:

1. Halaman protected diberi autentikasi frontend sebelum konten utama ditampilkan.
   - Admin hanya dapat membuka `admin.html` setelah login sebagai `admin`.
   - Penjual hanya dapat membuka `petani.html` setelah login sebagai role backend `petani`.
   - Pembeli hanya dapat membuka `pembeli.html` setelah login sebagai `pembeli`.

2. Endpoint backend admin tetap dilindungi JWT dan role `admin` melalui `require_roles(UserRole.admin)`.

3. Warna penanda halaman:
   - Admin: kuning.
   - Penjual: hijau.
   - Pembeli: biru.

4. Branding frontend dan backend diubah menjadi `E-SmartLelang`.

Catatan teknis:
- Nilai role database tetap memakai `petani` agar kompatibel dengan backend sebelumnya, tetapi label UI ditampilkan sebagai `Penjual`.
