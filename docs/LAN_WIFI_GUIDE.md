# Panduan Menjalankan E-SmartLelang di Device Lain dalam 1 WiFi

## Tujuan

Panduan ini dipakai jika aplikasi E-SmartLelang ingin dibuka dari HP atau laptop lain menggunakan jaringan WiFi yang sama.

## Cara paling mudah

Klik dua kali file berikut di Windows:

```bat
RUN_LAN_WINDOWS.bat
```

Atau jalankan melalui terminal:

```bash
npm run dev:lan
```

Server akan berjalan pada:

```text
0.0.0.0:8000
```

Terminal akan menampilkan alamat seperti:

```text
http://192.168.1.10:8000/web/index.html
```

Alamat itulah yang dibuka dari HP atau laptop lain.

## Cara cek IP manual di Windows

Jalankan:

```bat
ipconfig
```

Cari bagian WiFi, lalu ambil nilai:

```text
IPv4 Address
```

Contoh:

```text
192.168.1.10
```

Maka URL aplikasi adalah:

```text
http://192.168.1.10:8000/web/index.html
```

## Syarat penting

1. Laptop server dan device lain harus berada pada WiFi yang sama.
2. Jangan gunakan URL `127.0.0.1` di device lain karena itu menunjuk ke device itu sendiri.
3. Izinkan akses Windows Firewall untuk Python/Uvicorn ketika muncul pop-up.
4. Jika firewall tidak muncul tetapi device lain tetap gagal akses, buka port 8000 di Windows Firewall.

## Membuka port 8000 melalui CMD Administrator

Jalankan CMD sebagai Administrator, lalu masukkan:

```bat
netsh advfirewall firewall add rule name="E-SmartLelang FastAPI 8000" dir=in action=allow protocol=TCP localport=8000
```

## Catatan teknis

Frontend sudah memakai `window.location.origin`, sehingga ketika dibuka dari:

```text
http://192.168.1.10:8000/web/index.html
```

request API dan WebSocket otomatis diarahkan ke:

```text
http://192.168.1.10:8000
ws://192.168.1.10:8000
```
