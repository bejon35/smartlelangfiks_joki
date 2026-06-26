const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const venvDir = path.join(root, '.venv');
const venvPython = isWin
  ? path.join(venvDir, 'Scripts', 'python.exe')
  : path.join(venvDir, 'bin', 'python');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(' ')}`);
  }
}

function canRun(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'ignore',
    shell: false,
  });
  return result.status === 0;
}

function findPython() {
  const candidates = isWin
    ? [
        { command: 'python', args: ['--version'] },
        { command: 'py', args: ['-3', '--version'], prefixArgs: ['-3'] },
        { command: 'python3', args: ['--version'] },
      ]
    : [
        { command: 'python3', args: ['--version'] },
        { command: 'python', args: ['--version'] },
      ];

  for (const candidate of candidates) {
    if (canRun(candidate.command, candidate.args)) {
      return {
        command: candidate.command,
        prefixArgs: candidate.prefixArgs || [],
      };
    }
  }

  throw new Error('Python tidak ditemukan. Install Python 3.10+ lalu ulangi npm install.');
}

function copyEnvIfNeeded() {
  const envPath = path.join(root, '.env');
  const envExamplePath = path.join(root, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
    fs.copyFileSync(envExamplePath, envPath);
    console.log('Created .env from .env.example');
  }
}

function ensureVenv() {
  if (!fs.existsSync(venvPython)) {
    const py = findPython();
    console.log('Creating Python virtual environment...');
    run(py.command, [...py.prefixArgs, '-m', 'venv', '.venv']);
  }
}

function installPythonDeps() {
  console.log('Installing Python dependencies into .venv...');
  run(venvPython, ['-m', 'pip', 'install', '-r', 'requirements.txt']);
}

try {
  copyEnvIfNeeded();
  ensureVenv();
  installPythonDeps();
  console.log('\nSetup selesai. Jalankan: npm run dev');
} catch (error) {
  console.error('\nSetup gagal:', error.message);
  process.exit(1);
}
