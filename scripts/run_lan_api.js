const os = require('os');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

// Menentukan folder utama project dari lokasi script ini.
const root = path.resolve(__dirname, '..');

// Mengecek apakah aplikasi dijalankan di Windows.
const isWin = process.platform === 'win32';

// Menentukan lokasi Python di virtual environment project.
const venvPython = isWin
  ? path.join(root, '.venv', 'Scripts', 'python.exe')
  : path.join(root, '.venv', 'bin', 'python');

// Host 0.0.0.0 wajib agar server bisa diakses perangkat lain dalam WiFi yang sama.
const HOST = process.env.HOST || '0.0.0.0';

// Port aplikasi FastAPI.
const PORT = process.env.PORT || '8000';

// Mengambil daftar IPv4 lokal beserta nama adapternya agar user tidak salah memilih IP.
function getLocalIPv4Addresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  // Membaca seluruh interface jaringan dari sistem operasi.
  for (const [name, items] of Object.entries(interfaces)) {
    // Melewati interface yang kosong.
    for (const item of items || []) {
      // Mengambil IPv4 non-internal saja karena IP 127.0.0.1 tidak bisa dipakai device lain.
      if (item.family === 'IPv4' && !item.internal) {
        // Menyimpan nama adapter dan alamat IP.
        addresses.push({ name, address: item.address });
      }
    }
  }

  return addresses;
}

// Menjalankan setup otomatis bila virtual environment belum tersedia.
function ensureSetup() {
  // Mengecek apakah Python virtual environment sudah ada.
  if (!fs.existsSync(venvPython)) {
    console.log('Virtual environment belum ada. Menjalankan setup otomatis...');
    // Memanggil script setup agar dependency Python terpasang.
    const result = spawnSync('node', [path.join(root, 'scripts', 'setup.js')], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
    });
    // Menghentikan proses bila setup gagal.
    if (result.status !== 0) process.exit(result.status || 1);
  }
}

// Memastikan virtual environment tersedia sebelum server dinyalakan.
ensureSetup();

// Mengambil IP lokal laptop/PC server.
const addresses = getLocalIPv4Addresses();

console.log('\n============================================================');
console.log(' E-SmartLelang MODE WIFI/LAN');
console.log(' Host server  : ' + HOST);
console.log(' Port server  : ' + PORT);
console.log(' Link laptop  : http://127.0.0.1:' + PORT + '/web/index.html');
console.log(' Health check : http://127.0.0.1:' + PORT + '/health');

// Menampilkan semua IP non-internal agar user bisa memilih IP WiFi yang benar.
if (addresses.length) {
  console.log('\n Link untuk HP/laptop lain dalam WiFi yang sama:');
  for (const item of addresses) {
    console.log(' - [' + item.name + '] http://' + item.address + ':' + PORT + '/web/index.html');
    console.log('   Test       http://' + item.address + ':' + PORT + '/health');
  }
} else {
  console.log('\n IP lokal tidak terdeteksi. Jalankan ipconfig lalu cari IPv4 Address pada adapter Wi-Fi.');
}

console.log('\n Catatan penting:');
console.log(' 1. Pakai IP pada adapter Wi-Fi, bukan 127.0.0.1.');
console.log(' 2. HP/laptop lain harus berada pada WiFi yang sama.');
console.log(' 3. Jika tidak bisa, izinkan port 8000 di Windows Firewall.');
console.log('============================================================\n');

// Menjalankan FastAPI tanpa --reload agar mode LAN lebih stabil di Windows.
const api = spawn(
  venvPython,
  ['-m', 'uvicorn', 'app.main:app', '--host', HOST, '--port', PORT],
  {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  }
);

// Mematikan server ketika terminal dihentikan.
function stop() {
  if (!api.killed) api.kill(isWin ? undefined : 'SIGTERM');
}

// Menangkap tombol Ctrl+C.
process.on('SIGINT', stop);

// Menangkap sinyal stop dari sistem.
process.on('SIGTERM', stop);

// Mengakhiri Node ketika server FastAPI berhenti.
api.on('exit', code => process.exit(code || 0));
