// src/jobs/generate_new_feature.js (Versi Orkestrator 3.0)
import { addJob } from '../core/jobQueue.js';
import ArchitectPillar from '../pillars/architect_pillar.js';
import Auditor from '../pillars/auditor_pillar.js';

export default {
  key: 'generate_new_feature',
  async execute(data) {
    // Menerima konteks penuh dari pemicu (misalnya, dari 'create.js')
    const { featureRequest, featureName, smsg, sock } = data;

    try {
      // FASE 1: Arsitek menciptakan prototipe di karantina
      // Proses ini sekarang lebih cepat karena arsitek hanya fokus pada penulisan kode.
      const quarantinePath = await ArchitectPillar.superviseFeatureCreation(
        featureRequest,
        featureName
      );

      // FASE 2: Picu siklus inkubasi yang cerdas dan lengkap
      // Meneruskan semua konteks yang diperlukan ke job berikutnya.
      addJob('quarantine_test_and_repair', {
        featureName,
        quarantinePath,
        originalSmsg: smsg, // Teruskan seluruh objek smsg
        sock: sock,
      });
    } catch (error) {
      Auditor.report(
        `❌ Proses kreasi fitur \`${featureName}\` GAGAL pada fase arsitektural awal.\n*Error:* ${error.message}`
      );
      if (smsg && sock) {
        await sock.sendMessage(smsg.chat, {
          react: { text: '💥', key: smsg.key },
        });
      }
    }
  },
};
