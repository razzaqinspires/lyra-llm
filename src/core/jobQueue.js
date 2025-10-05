// Formatted by Razzaq-Formatter ✨

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const jobQueue = [];
let isProcessing = false;
const jobHandlers = new Map();

async function loadJobHandlers() {
  const __filename = fileURLToPath(import.meta.url);

  const jobsDir = path.join(__filename, '..', '..', 'jobs');

  try {
    const files = fs.readdirSync(jobsDir).filter((file) => file.endsWith('.js'));
    console.log(`[JobLoader] Menemukan ${files.length} file job handler.`);

    for (const file of files) {
      const handlerPath = path.join(jobsDir, file);
      const module = await import(`file://${handlerPath}?v=${Date.now()}`);
      const handler = module.default;

      if (handler && handler.key) {
        jobHandlers.set(handler.key, handler);
      }
    }
    console.log('[JobLoader] Semua job handler berhasil dimuat.');
  } catch (e) {
    console.error('[JobLoader] Gagal memuat job handler:', e);
  }
}

async function executeJob(job) {
  const handler = jobHandlers.get(job.type);
  if (handler) {
    console.log(`[JobQueue] Mengeksekusi job: ${job.type} menggunakan handler-nya.`);
    await handler.execute(job.data);
  } else {
    console.warn(`[JobQueue] Peringatan: Tidak ditemukan handler untuk job tipe '${job.type}'.`);
  }
}

async function processQueue() {
  if (isProcessing || jobQueue.length === 0) {
    return;
  }
  isProcessing = true;

  const job = jobQueue.shift();

  try {
    await executeJob(job);
  } catch (e) {
    console.error(`[JobQueue] Gagal total saat mengeksekusi job ${job.type}:`, e);
  }

  isProcessing = false;
  processQueue();
}

export function addJob(type, data) {
  jobQueue.push({ type, data });
  processQueue();
}

loadJobHandlers();
