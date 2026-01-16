// src/jobs/generate_new_feature.js
import { addJob } from '../core/jobQueue.js';
import ArchitectPillar from '../pillars/architect_pillar.js';
import Auditor from '../pillars/auditor_pillar.js';
// 'sock' tidak lagi diteruskan sebagai data

export default {
  key: 'generate_new_feature',
  async execute(data) {
    const { featureRequest, featureName, smsg } = data; // 'smsg' sekarang aman
    const sock = global.sock; // Ambil sock global

    try {
      const quarantinePath = await ArchitectPillar.superviseFeatureCreation(
        featureRequest,
        featureName
      );
      addJob('quarantine_test_and_repair', {
        featureName,
        quarantinePath,
        originalSmsg: smsg, // Teruskan smsg yang aman
        sock: null, // sock tidak bisa diteruskan ke job ini
      });
    } catch (error) {
      Auditor.report(
        `❌ Kreasi fitur \`${featureName}\` GAGAL: ${error.message}`
      );
      if (smsg && sock) {
        // Kirim reaksi menggunakan sock global
        await sock.sendMessage(smsg.chat, {
          react: { text: '💥', key: smsg.key },
        });
      }
    }
  },
};
