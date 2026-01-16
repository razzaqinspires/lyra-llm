// src/jobs/analyze_and_initiate_repair.js
import { addJob } from '../core/jobQueue.js';
import Auditor from '../pillars/auditor_pillar.js';

// Job ini berjalan di worker, ia TIDAK memiliki akses ke 'sock' global.
export default {
  key: 'analyze_and_initiate_repair',
  async execute(data) {
    const { errorStack, origin } = data;

    // Di sini kita bisa menambahkan logika analisis AI di masa depan untuk
    // memutuskan apakah error ini layak diperbaiki atau tidak.

    console.log(
      `[Sistem Imun] Menganalisis error dari ${origin}. Mempersiapkan permintaan perbaikan...`
    );

    // Buat repairId di sini
    const repairId = `repair-${Date.now()}`;

    // Simpan data error ke database (atau global, tapi DB lebih baik)
    // Untuk saat ini, kita gunakan global (asumsi proses utama dapat mengaksesnya)
    // Solusi yang lebih baik: Simpan ke db.stats
    // global.pendingRepairs = global.pendingRepairs || {};
    // global.pendingRepairs[repairId] = { errorStack, origin };

    // Menggunakan db.stats (lebih superior)
    const statsDB = (await import('../../database.js')).db.stats;
    let pendingRepairs = (await statsDB.get('pendingRepairs')) || {};
    pendingRepairs[repairId] = { errorStack, origin, status: 'pending' };
    await statsDB.set('pendingRepairs', pendingRepairs);

    // Memicu job 'initiate_self_repair' yang sekarang hanya bertugas MENGIRIM PESAN
    // (Kita perlu membuat job ini atau memodifikasi yang lama)
    addJob('notify_owner_for_repair', {
      repairId,
      errorStack,
      origin,
    });
  },
};
