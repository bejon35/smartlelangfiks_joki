const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const venvPython = isWin
  ? path.join(root, '.venv', 'Scripts', 'python.exe')
  : path.join(root, '.venv', 'bin', 'python');

function ensureSetup() {
  if (!fs.existsSync(venvPython)) {
    console.log('Virtual environment belum ada. Menjalankan setup otomatis...');
    const result = spawnSync('node', [path.join(root, 'scripts', 'setup.js')], {
      cwd: root,
      stdio: 'inherit',
      shell: false,
    });
    if (result.status !== 0) process.exit(result.status || 1);
  }
}

ensureSetup();

console.log('\n============================================================');
console.log(' E-SmartLelang berjalan melalui FastAPI');
console.log(' Buka aplikasi: http://127.0.0.1:8000/web/index.html');
console.log(' API docs     : http://127.0.0.1:8000/docs');
console.log(' Jangan buka http://127.0.0.1 tanpa port.');
console.log('============================================================\n');

const api = spawn(
  venvPython,
  ['-m', 'uvicorn', 'app.main:app', '--reload', '--host', '127.0.0.1', '--port', '8000'],
  {
    cwd: root,
    stdio: 'inherit',
    shell: false,
  }
);

function stop() {
  if (!api.killed) api.kill(isWin ? undefined : 'SIGTERM');
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
api.on('exit', code => process.exit(code || 0));
