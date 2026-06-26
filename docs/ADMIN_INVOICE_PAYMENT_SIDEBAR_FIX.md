# Revisi Invoice, Bid Admin, dan Sidebar Pembayaran

Perubahan pada versi ini:

1. Invoice PDF hanya tampil dan dapat dicetak setelah admin mengonfirmasi pelunasan.
2. Pembayaran QRIS dan dompet digital dari pembeli masuk ke status `waiting_confirmation`, bukan langsung `paid`.
3. Backend menolak perubahan ke status `paid` apabila dilakukan selain oleh admin.
4. Admin tidak lagi memiliki kontrol bid, baik pada frontend maupun endpoint backend.
5. Warna kartu invoice diperjelas dengan header hijau kontras, border yang lebih tegas, dan catatan status cetak.
6. Sidebar pembayaran admin diperlebar dan detail invoice ditata dua kolom agar nomor invoice dan nominal tidak berantakan.
