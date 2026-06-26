# Troubleshooting LAN E-SmartLelang

Gunakan file `RUN_LAN_FIX_WINDOWS.bat` agar server berjalan dalam mode WiFi/LAN.

## Link yang benar

- Di laptop server: `http://127.0.0.1:8000/web/index.html`
- Di HP/laptop lain: `http://IP-WIFI-LAPTOP:8000/web/index.html`

Jangan gunakan `127.0.0.1` di HP/laptop lain, karena alamat itu menunjuk ke perangkat itu sendiri.

## Cara mencari IP yang benar

Jalankan:

```bat
ipconfig
```

Cari bagian adapter **Wi-Fi**, lalu ambil nilai **IPv4 Address**. Contoh:

```text
IPv4 Address . . . . . . . . . . : 192.168.1.10
```

Maka link yang dibuka di HP adalah:

```text
http://192.168.1.10:8000/web/index.html
```

## Jika masih tidak bisa dari HP/device lain

1. Pastikan server dijalankan dengan `npm run dev:lan` atau `RUN_LAN_FIX_WINDOWS.bat`.
2. Pastikan HP/laptop lain berada dalam WiFi yang sama.
3. Matikan VPN sementara.
4. Coba buka test endpoint: `http://IP-WIFI-LAPTOP:8000/health`.
5. Jalankan `RUN_LAN_FIX_WINDOWS.bat` dengan **Run as administrator** agar Windows Firewall membuka port 8000.
6. Jika WiFi memakai **AP isolation / client isolation**, perangkat lain tidak akan bisa mengakses laptop server. Gunakan hotspot pribadi atau jaringan WiFi lain.
