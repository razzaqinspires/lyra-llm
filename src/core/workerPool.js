// src/core/workerPool.js (Versi Final Absolut - Sintaks Diperbaiki)
import { Worker } from 'worker_threads';
import path from 'path';
import os from 'os';
import { EventEmitter } from 'events';
import chalk from 'chalk'; // Tambahkan chalk untuk logging

const WORKER_COUNT = Math.max(1, os.cpus().length - 1); // Gunakan CPU Core - 1
const WORKER_FILE = path.resolve('src/workers/code_generator.js'); // Pastikan ini path yang benar

class WorkerPool extends EventEmitter {
  constructor() {
    super();
    this.workers = [];
    this.jobQueue = [];
    this.activeJobs = new Map(); // Map<Worker, { jobData, resolve, reject }>
    this.respawnDelay = 1000; // Jeda awal 1 detik

    console.log(
      chalk.blue(
        `[Sistem Saraf] Menginisialisasi Kognisi Paralel dengan ${WORKER_COUNT} pekerja...`
      )
    );
    for (let i = 0; i < WORKER_COUNT; i++) {
      this.addNewWorker();
    }
  }

  addNewWorker() {
    const worker = new Worker(WORKER_FILE);

    worker.on('message', (result) => {
      this.respawnDelay = 1000; // Reset jeda jika worker berhasil bekerja
      this.onJobFinished(worker, result, null); // Kirim null untuk error
    });

    worker.on('error', (error) => {
      console.error(
        chalk.red(`[WorkerPool] Pekerja mengalami error tidak tertangkap:`),
        error
      );
      // Tetap panggil onJobFinished untuk membersihkan job jika ada
      this.onJobFinished(worker, null, error);
      // Pertimbangkan untuk tidak langsung respawn jika ada error serius
      this.handleWorkerExit(worker, 1); // Panggil handler exit
    });

    worker.on('exit', (code) => {
      this.handleWorkerExit(worker, code);
    });

    this.workers.push({ worker, isIdle: true });
    console.log(
      chalk.green(
        `[Sistem Saraf] Pekerja kognitif baru (ID: ${worker.threadId}) telah aktif.`
      )
    );
  }

  handleWorkerExit(worker, code) {
    console.error(
      chalk.red(
        `[WorkerPool] Pekerja (ID: ${worker.threadId}) berhenti dengan kode: ${code}`
      )
    );
    // Hapus worker dari daftar aktif
    this.workers = this.workers.filter((w) => w.worker !== worker);

    // Jika ada job yang sedang berjalan di worker ini, gagalkan job tersebut
    if (this.activeJobs.has(worker)) {
      const job = this.activeJobs.get(worker);
      console.error(
        chalk.red(`[WorkerPool] Job aktif pada pekerja yang mati digagalkan.`)
      );
      job.reject(new Error(`Worker exited unexpectedly with code ${code}`));
      this.activeJobs.delete(worker);
    }

    // Jangan langsung hidupkan kembali jika exit code bukan 0 (menandakan error)
    // untuk mencegah loop jika ada error persisten. Gunakan jeda eksponensial.
    if (code !== 0) {
      setTimeout(() => {
        console.log(
          chalk.yellow(
            `[WorkerPool] Mencoba menghidupkan kembali pekerja setelah jeda ${this.respawnDelay}ms...`
          )
        );
        this.addNewWorker();
      }, this.respawnDelay);
      this.respawnDelay = Math.min(this.respawnDelay * 1.5, 60000); // Max 1 menit
    } else {
      // Jika exit code 0 (berhenti normal), bisa respawn lebih cepat atau sesuai kebutuhan
      console.log(
        chalk.blue(
          `[WorkerPool] Pekerja (ID: ${worker.threadId}) berhenti normal. Membuat pengganti...`
        )
      );
      this.addNewWorker();
    }
  }

  onJobFinished(worker, result, error) {
    const job = this.activeJobs.get(worker);
    if (job) {
      if (error) {
        job.reject(error); // Gagalkan Promise jika ada error
      } else {
        job.resolve(result); // Selesaikan Promise dengan hasil
      }
      this.activeJobs.delete(worker);
    } else {
      // Ini bisa terjadi jika worker mengirim pesan tak terduga
      console.warn(
        `[WorkerPool] Pesan diterima dari pekerja (ID: ${worker.threadId}) tanpa job aktif terkait.`
      );
    }

    const workerWrapper = this.workers.find((w) => w.worker === worker);
    if (workerWrapper) workerWrapper.isIdle = true;

    this.processQueue(); // Cek antrean untuk pekerjaan berikutnya
  }

  submitJob(jobData) {
    return new Promise((resolve, reject) => {
      // Tambahkan reject
      this.jobQueue.push({ jobData, resolve, reject });
      this.processQueue();
    });
  }

  processQueue() {
    if (this.jobQueue.length === 0) return;

    const idleWorkerWrapper = this.workers.find((w) => w.isIdle);
    if (idleWorkerWrapper) {
      const job = this.jobQueue.shift();
      idleWorkerWrapper.isIdle = false;
      this.activeJobs.set(idleWorkerWrapper.worker, job);
      try {
        idleWorkerWrapper.worker.postMessage(job.jobData);
      } catch (postError) {
        console.error(
          chalk.red(`[WorkerPool] Gagal mengirim job ke worker:`),
          postError
        );
        idleWorkerWrapper.isIdle = true; // Set idle lagi
        job.reject(postError); // Gagalkan job
        this.activeJobs.delete(idleWorkerWrapper.worker);
        // Coba proses job berikutnya jika ada
        setTimeout(() => this.processQueue(), 100);
      }
    } else {
      // console.log(chalk.grey("[WorkerPool] Semua pekerja sedang sibuk... Job menunggu."));
    }
  }
} // <-- Kurung kurawal penutup kelas HARUS ada di sini

export default new WorkerPool();
