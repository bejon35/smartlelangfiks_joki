# Perbaikan Tampilan Live Auction

Perbaikan ini mengubah modal live auction agar tidak lagi menampilkan payload JSON mentah dari WebSocket.

## Yang diperbaiki

- Event `user_join`, `user_leave`, `auction_timer`, `bid_update`, dan `auction_end` diterjemahkan menjadi teks UI yang rapi.
- Timer tidak lagi memenuhi kotak log karena hanya memperbarui panel sisa waktu.
- Snapshot `state` dari WebSocket dipakai untuk memperbarui harga tertinggi, peserta live, status, dan riwayat bid.
- Nama peserta live memakai nama akun yang sedang login, bukan selalu `guest`.
- Modal live dipisah menjadi panel statistik, peserta, riwayat bid, dan log aktivitas.

## File yang berubah

- `frontend/app.js`
- `frontend/styles.css`
