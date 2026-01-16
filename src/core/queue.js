// src/core/queue.js
import { Queue, Worker, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';
import os from 'os';

// --- KONFIGURASI KONEKSI REDIS ---
const connection = new IORedis({
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: process.env.REDIS_PORT || 6379,
  maxRetriesPerRequest: null,
});

connection.on('connect', () =>
  console.log(chalk.green('[Sistem Saraf] Terhubung ke server Redis.'))
);
connection.on('error', (err) =>
  console.error(chalk.red.bold('[Sistem Saraf] Gagal terhubung ke Redis:'), err)
);

// --- DEFINISI ANTRIAN TUGAS ---
// Untuk saat ini, kita gunakan satu antrean utama.
// Di masa depan, kita bisa membuat antrean terpisah untuk prioritas berbeda.
export const taskQueue = new Queue('cognitive-tasks', { connection });

// --- MANAJEMEN JOB HANDLER ---
const jobHandlers = new Map();

// --- PENAMBAH PEKERJAAN (JOB ADDER) ---
// Fungsi terpusat untuk menambahkan pekerjaan ke antrean.
export async function add(jobName, data, options = {}) {
  try {
    await taskQueue.add(jobName, data, {
      removeOnComplete: true, // Hapus job setelah selesai untuk menjaga kebersihan
      removeOnFail: 50, // Simpan 50 job terakhir yang gagal untuk diinspeksi
      ...options,
    });
  } catch (error) {
    console.error(
      chalk.red(`[Sistem Saraf] Gagal menambahkan job '${jobName}':`),
      error
    );
  }
}

// --- INISIALISASI PEKERJA (WORKER INITIALIZER) ---
// Fungsi ini akan dipanggil dari index.js untuk memulai para pekerja.
export async function initializeWorkers() {
  console.log(chalk.blue('[Sistem Saraf] Menginisialisasi Kognisi Paralel...'));

  // Memuat semua job handler dari direktori /jobs
  const jobsDir = path.resolve('src/jobs');
  try {
    const files = (await fs.readdir(jobsDir)).filter((file) =>
      file.endsWith('.js')
    );
    for (const file of files) {
      const handlerPath = path.join(jobsDir, file);
      const module = await import(`file://${handlerPath}?v=${Date.now()}`);
      const handler = module.default;

      if (handler && handler.key) {
        jobHandlers.set(handler.key, handler.execute);
        console.log(
          `[JobLoader] Handler untuk '${handler.key}' berhasil dimuat.`
        );
      }
    }
    console.log(
      chalk.green(
        `[JobLoader] Total ${jobHandlers.size} job handler telah terdaftar.`
      )
    );
  } catch (e) {
    console.error(chalk.red.bold('[JobLoader] Gagal memuat job handler:'), e);
    return; // Hentikan inisialisasi jika handler gagal dimuat
  }

  // Tentukan jumlah pekerja berdasarkan jumlah inti CPU
  const workerCount = Math.max(1, os.cpus().length - 1);

  // Buat worker untuk memproses pekerjaan dari antrean
  for (let i = 0; i < workerCount; i++) {
    new Worker(
      'cognitive-tasks',
      async (job) => {
        const handler = jobHandlers.get(job.name);
        if (handler) {
          console.log(
            chalk.cyan(`[Worker #${i + 1}] Memproses job: '${job.name}'`)
          );
          await handler(job.data);
        } else {
          console.warn(
            chalk.yellow(
              `[Worker #${i + 1}] Tidak ditemukan handler untuk job '${job.name}'.`
            )
          );
        }
      },
      { connection }
    );
  }

  console.log(
    chalk.green.bold(
      `[Sistem Saraf] ${workerCount} pekerja kognitif telah aktif dan siap memproses tugas.`
    )
  );
}

// Opsional: Listener untuk event global pada antrean
const events = new QueueEvents('cognitive-tasks', { connection });
events.on('failed', ({ jobId, failedReason }) => {
  console.error(
    chalk.red(`[Sistem Saraf] Job ${jobId} GAGAL. Alasan:`),
    failedReason
  );
});
