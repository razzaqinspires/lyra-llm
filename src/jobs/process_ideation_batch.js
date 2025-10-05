// ./src/jobs/process_ideation_batch.js (Versi dengan Pemicu Sinkronisasi)
import IdeationPillar from '../pillars/ideation_pillar.js';
import Auditor from '../pillars/auditor_pillar.js';
import { addJob } from '../core/jobQueue.js'; // <-- Impor addJob

export default {
    key: 'process_ideation_batch',
    /**
     * @param {object} data Berisi { messages }
     */
    async execute(data) {
        Auditor.report('Menganalisis *batch percakapan* untuk menemukan ide fitur baru...');
        
        // Jalankan analisis seperti biasa
        await IdeationPillar.analyzeBatchForIdeas(data.messages);

        // --- PICU SINKRONISASI GITHUB DI SINI ---
        // Setelah analisis selesai, tambahkan tugas sinkronisasi ke antrean.
        console.log('[IdeationPillar] Analisis batch selesai. Memicu sinkronisasi otak ke GitHub...');
        addJob('sync_brain', {}); // Data bisa dikosongkan
        // ----------------------------------------
    }
}