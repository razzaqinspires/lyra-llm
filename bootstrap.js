// bootstrap.js (Versi Superior 3.1 - Auto-Start Redis Diperbaiki)
import 'dotenv/config';
import { exec, spawn } from 'child_process';
import util from 'util';
import chalk from 'chalk';
import net from 'net';
import os from 'os';

const execAsync = util.promisify(exec);
const MAIN_SCRIPT = 'index.js';
const NODE_ARGS = process.argv.slice(2);
const IS_WINDOWS = os.platform() === 'win32';

// --- Konfigurasi Bootstrap ---
const CHECK_PORTS = []; // Kosongkan jika tidak ada port aplikasi utama
const REDIS_PORT = 6379;
const RUN_PRETTIER = true;
const ATTEMPT_REDIS_START = true; // <-- PASTIKAN INI TRUE

// --- Fungsi Helper (logInfo, logSuccess, logWarn, logError, logMagenta, checkPort, killProcessOnPort) ---
// (Salin fungsi-fungsi helper dari versi sebelumnya ke sini, tidak ada perubahan)
function logInfo(message) {
  console.log(chalk.blue(`[Bootstrap] ${message}`));
}
function logSuccess(message) {
  console.log(chalk.green(`[Bootstrap] ${message}`));
}
function logWarn(message) {
  console.log(chalk.yellow(`[Bootstrap] ${message}`));
}
function logError(message, error = '') {
  console.error(chalk.red(`[Bootstrap] ${message}`), error);
}
function logMagenta(message) {
  console.log(chalk.bold.magenta(message));
}

function checkPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let status = null;
    const timeout = 1500;
    socket.setTimeout(timeout);

    socket.on('connect', () => {
      status = 'active'; // Terhubung = Aktif
      socket.destroy();
    });
    socket.on('timeout', () => {
      status = 'timeout'; // Gagal terhubung dalam waktu = Timeout (mungkin firewall?)
      socket.destroy();
    });
    socket.on('error', (err) => {
      // Hanya anggap 'inactive' jika errornya spesifik ECONNREFUSED
      status = err.code === 'ECONNREFUSED' ? 'inactive' : 'error';
      // Simpan pesan error jika bukan ECONNREFUSED
      if (status === 'error') socket.lastError = err.message;
    });
    socket.on('close', () => {
      resolve({ status, error: socket.lastError }); // Kembalikan objek status & error
    });
    socket.connect(port, host);
  });
}

// Fungsi untuk membunuh proses di port tertentu (lebih hati-hati)
async function killProcessOnPort(port) {
  console.log(
    chalk.yellow(`[Bootstrap] Mencoba menghentikan proses di port ${port}...`)
  );
  try {
    // Cari PID menggunakan lsof (Linux/macOS)
    const { stdout } = await execAsync(`lsof -t -i TCP:${port}`);
    const pids = stdout.split('\n').filter(Boolean);
    if (pids.length > 0) {
      console.log(
        chalk.yellow(
          `[Bootstrap] Menemukan PID: ${pids.join(', ')}. Mengirim sinyal TERM...`
        )
      );
      await execAsync(`kill ${pids.join(' ')}`); // Coba hentikan dengan baik dulu
      await new Promise((resolve) => setTimeout(resolve, 1000)); // Beri waktu
      // Periksa lagi
      const portStillInUse = !(await checkPort(port).catch(() => false));
      if (portStillInUse) {
        console.warn(
          chalk.red(
            `[Bootstrap] Proses masih berjalan. Mengirim sinyal KILL...`
          )
        );
        await execAsync(`kill -9 ${pids.join(' ')}`);
      }
      console.log(
        chalk.green(`[Bootstrap] Port ${port} berhasil dibersihkan.`)
      );
      return true;
    } else {
      console.log(chalk.blue(`[Bootstrap] Port ${port} sudah bersih.`));
      return true;
    }
  } catch (error) {
    // Abaikan error jika lsof tidak menemukan apa pun
    if (error.stdout === '' && error.stderr === '') {
      console.log(
        chalk.blue(
          `[Bootstrap] Port ${port} sudah bersih (lsof tidak menemukan proses).`
        )
      );
      return true;
    }
    console.error(
      chalk.red(`[Bootstrap] Gagal membersihkan port ${port}:`),
      error.message
    );
    return false;
  }
}

async function formatCode() {
  logInfo('Menjalankan Prettier untuk memastikan format kode...');
  try {
    const { stdout, stderr } = await execAsync(
      'npx prettier --write "**/*.js"'
    );
    if (stderr) {
      logWarn(`Prettier melaporkan issue (mungkin tidak fatal): ${stderr}`);
    }
    logSuccess('Pemformatan kode selesai.');
    return true;
  } catch (error) {
    logError('Gagal menjalankan Prettier:', error.message);
    logWarn(
      'Pastikan Prettier terinstal (`npm install --save-dev prettier`) dan tidak ada error sintaks.'
    );
    return false;
  }
}

// --- PENINGKATAN: Fungsi startRedis dengan Logging Detail & Cek Sudo ---
async function startRedis() {
  logInfo('Mencoba memulai Redis server...');
  let command;
  let requiresSudo = false;

  if (IS_WINDOWS) {
    command = 'redis-server --service-start'; // Perintah Windows mungkin perlu disesuaikan
  } else {
    // Coba deteksi apakah sudo diperlukan (jika tidak berjalan sebagai root)
    requiresSudo = process.getuid && process.getuid() !== 0;
    const sudoPrefix = requiresSudo ? 'sudo ' : '';
    command = `${sudoPrefix}systemctl start redis-server || ${sudoPrefix}service redis-server start`;
    if (requiresSudo) {
      logWarn(
        "Mencoba menjalankan perintah start Redis dengan 'sudo'. Mungkin memerlukan konfigurasi NOPASSWD."
      );
    }
  }

  try {
    logInfo(`Menjalankan perintah: ${command.replace('sudo ', '')}`); // Jangan log 'sudo' secara eksplisit
    const { stdout, stderr } = await execAsync(command);
    if (stderr && !stderr.toLowerCase().includes('already running')) {
      // Log stderr jika bukan hanya pesan "sudah berjalan"
      logWarn(`Output potensial saat start Redis: ${stderr}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2500)); // Beri waktu Redis start

    const status = await checkPort(REDIS_PORT);
    if (status === 'active') {
      logSuccess('Redis server berhasil dimulai atau sudah berjalan.');
      return true;
    } else {
      logWarn(
        'Gagal memulai Redis server ATAU Redis tidak terinstal/dikonfigurasi dengan benar.'
      );
      logWarn(
        'Pastikan Redis terinstal (`sudo apt install redis-server`) dan service manager berfungsi.'
      );
      return false;
    }
  } catch (error) {
    logError('Gagal menjalankan perintah start Redis:', error.message);
    if (error.message.includes('command not found')) {
      logError(
        'KRITIS: Perintah `redis-server`, `systemctl`, atau `service` tidak ditemukan. Pastikan Redis terinstal.'
      );
    } else if (
      requiresSudo &&
      (error.stderr?.includes('password') ||
        error.message.includes('permission denied'))
    ) {
      logError(
        'KRITIS: Gagal karena membutuhkan password sudo. Konfigurasikan NOPASSWD untuk pengguna ini agar bisa menjalankan service Redis, atau jalankan bootstrap sebagai root.'
      );
    } else {
      logError(
        'Pastikan Redis terinstal dan service manager (systemd/service) berfungsi.'
      );
    }
    return false;
  }
}
// --- AKHIR PENINGKATAN ---

async function runBootstrap() {
  logMagenta('--- PROTOKOL BOOTSTRAP LYRA AI v3.2 (Resilien) DIMULAI ---');
  let proceed = true;

  // 1. Bersihkan Port Aplikasi Utama (jika dikonfigurasi)
  for (const port of CHECK_PORTS) {
    if (!(await killProcessOnPort(port))) {
      logError(
        `Gagal membersihkan port aplikasi kritis ${port}. Menghentikan bootstrap.`
      );
      proceed = false; // Tetap hentikan jika port APLIKASI gagal dibersihkan
      break;
    }
  }
  if (!proceed) return;

  // 2. Periksa & Coba Jalankan Redis
  logInfo(`Memeriksa status Redis di port ${REDIS_PORT}...`);
  try {
    const redisCheckResult = await checkPort(REDIS_PORT); // Tangkap hasil sebagai objek
    const redisStatus = redisCheckResult.status;

    if (redisStatus === 'active') {
      logInfo(`Redis terdeteksi aktif di port ${REDIS_PORT}.`);
    } else if (redisStatus === 'inactive') {
      logWarn(`Port Redis ${REDIS_PORT} tidak aktif (ECONNREFUSED).`);
      if (ATTEMPT_REDIS_START) {
        await startRedis();
      } else {
        logInfo('Percobaan auto-start Redis dinonaktifkan.');
      }
    } else {
      // Handle status 'error' atau 'timeout'
      logError(
        `Terjadi error (${redisStatus}) saat memeriksa port Redis ${REDIS_PORT}: ${redisCheckResult.error || 'Tidak ada detail'}. Melanjutkan startup...`
      );
    }
  } catch (checkErr) {
    logError(
      `Pengecekan port Redis gagal total: ${checkErr.message}. Melanjutkan startup...`
    );
  }

  // 3. Format Kode (jika dikonfigurasi)
  if (RUN_PRETTIER) {
    if (!(await formatCode())) {
      logWarn(
        'Pemformatan kode gagal. Melanjutkan startup, tetapi periksa error Prettier.'
      );
      // proceed = false; // Hapus atau jadikan komentar baris ini jika error format tidak boleh fatal
    }
  }
  if (!proceed) return;

  // 4. Verifikasi Lingkungan Tambahan
  logInfo('Memverifikasi variabel lingkungan penting...');
  let envOk = true;
  if (!process.env.OWNER_NUMBERS) {
    logWarn(
      'Variabel OWNER_NUMBERS tidak ditemukan di .env. Menggunakan default.'
    );
  }
  if (
    !process.env.GROQ_API_KEYS &&
    !process.env.OPENAI_API_KEYS &&
    !process.env.GEMINI_API_KEYS
  ) {
    logError('KRITIS: Tidak ada kunci API LLM yang ditemukan di .env!');
    envOk = false;
  }
  // Tambahkan pengecekan variabel penting lainnya di sini
  // if (!process.env.DB_HMAC_SECRET) { /* ... log error ... */ envOk = false; }

  if (!envOk) {
    logError('Validasi variabel lingkungan gagal. Menghentikan bootstrap.');
    return; // Hentikan jika variabel KRITIS hilang
  }
  logSuccess('Variabel lingkungan dasar terverifikasi.');

  logMagenta('--- BOOTSTRAP SELESAI. Meluncurkan Proses Utama Lyra AI... ---');

  // 5. Jalankan Proses Utama (index.js)
  const mainProcess = spawn('node', [MAIN_SCRIPT, ...NODE_ARGS], {
    stdio: 'inherit',
    shell: false,
  });
  mainProcess.on('error', (err) => {
    /* ... (logika sama) ... */
  });
  mainProcess.on('exit', (code) => {
    /* ... (logika sama) ... */
  });
}

// Tangkap sinyal keluar untuk cleanup (jika diperlukan di masa depan)
process.on('SIGINT', () => {
  logWarn('Sinyal SIGINT diterima. Menghentikan...');
  process.exit(0);
});
process.on('SIGTERM', () => {
  logWarn('Sinyal SIGTERM diterima. Menghentikan...');
  process.exit(0);
});

// Mulai Bootstrap
runBootstrap();
