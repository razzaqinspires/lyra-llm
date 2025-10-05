// src/core/workerPool.js
import { Worker } from 'worker_threads';
import path from 'path';
import os from 'os';
import { EventEmitter } from 'events';

const WORKER_COUNT = Math.max(1, os.cpus().length - 1);
const WORKER_FILE = path.resolve('src/workers/code_generator.js');

class WorkerPool extends EventEmitter {
    constructor() {
        super();
        this.workers = [];
        this.jobQueue = [];
        this.activeJobs = new Map();
        this.respawnDelay = 1000;

        for (let i = 0; i < WORKER_COUNT; i++) {
            this.addNewWorker();
        }
        console.log(`[WorkerPool] Kognisi Paralel Aktif dengan ${WORKER_COUNT} pekerja.`);
    }

    addNewWorker() {
        const worker = new Worker(WORKER_FILE);

        worker.on('message', (result) => {
            this.respawnDelay = 1000; // Reset jeda jika worker berhasil bekerja
            this.onJobFinished(worker, result);
        });
        
        worker.on('error', (error) => this.onJobFinished(worker, { status: 'error', error: error.message }));
        
        // --- PENINGKATAN: JEDA PERINGATAN ---
        worker.on('exit', (code) => {
            console.error(`[WorkerPool] Pekerja berhenti dengan error code: ${code}`);
            this.workers = this.workers.filter(w => w.worker !== worker);

            // Jangan langsung hidupkan kembali. Tunggu sejenak.
            setTimeout(() => {
                console.log(`[WorkerPool] Mencoba menghidupkan kembali pekerja setelah jeda ${this.respawnDelay}ms...`);
                this.addNewWorker();
            }, this.respawnDelay);

            // Tambahkan jeda eksponensial untuk mencegah spam jika error berlanjut
            this.respawnDelay = Math.min(this.respawnDelay * 2, 60000); // Maksimal jeda 1 menit
        });
        // ------------------------------------

        this.workers.push({ worker, isIdle: true });
    }
    }

    onJobFinished(worker, result) {
        const job = this.activeJobs.get(worker);
        if (job) {
            job.resolve(result); // Selesaikan Promise yang terkait dengan job
            this.activeJobs.delete(worker);
        }
        
        const workerWrapper = this.workers.find(w => w.worker === worker);
        if (workerWrapper) workerWrapper.isIdle = true;

        this.processQueue(); // Cek antrean untuk pekerjaan berikutnya
    }

    submitJob(jobData) {
        return new Promise((resolve) => {
            this.jobQueue.push({ jobData, resolve });
            this.processQueue();
        });
    }

    processQueue() {
        if (this.jobQueue.length === 0) return;

        const idleWorker = this.workers.find(w => w.isIdle);
        if (idleWorker) {
            const job = this.jobQueue.shift();
            idleWorker.isIdle = false;
            this.activeJobs.set(idleWorker.worker, job);
            idleWorker.worker.postMessage(job.jobData);
        }
    }
}

export default new WorkerPool();
