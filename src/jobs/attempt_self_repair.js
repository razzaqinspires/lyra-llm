// src/jobs/attempt_self_repair.js
import ImmunePillar from '../pillars/immune_pillar.js';
import { addJob } from '../core/jobQueue.js';

export default {
  key: 'attempt_self_repair',
  async execute(data) {
    const { errorStack, origin, repairId } = data;

    // --- PERBAIKAN: Ambil sock dari global, jangan dari data job ---
    const sock = global.sock;
    if (!sock) {
      console.error(
        '[Sistem Imun] Gagal memulai perbaikan: sock global tidak tersedia.'
      );
      return;
    }

    const success = await ImmunePillar.attemptSelfRepair(
      errorStack,
      origin,
      data, // Teruskan data (filePath/quarantinePath jika ada)
      sock // Teruskan sock yang valid
    );

    if (success && data.originalCode && data.fixedCode && data.errorStack) {
      // Picu post-mortem HANYA jika perbaikan berhasil
      // (Catatan: Kita perlu memastikan originalCode & fixedCode diteruskan ke job ini jika diperlukan)
      addJob('conduct_post_mortem', {
        originalCode: data.originalCode, // Butuh sumber data ini
        fixedCode: data.fixedCode, // Butuh sumber data ini
        errorStack: data.errorStack,
      });
      addJob('sync_brain');
    }
  },
};
