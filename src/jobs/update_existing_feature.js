// Formatted by Razzaq-Formatter ✨

import { Worker } from 'worker_threads';
import path from 'path';
import fs from 'fs/promises';
import Auditor from '../pillars/auditor_pillar.js';
import EmotionalCore from '../core/emotional_core.js';
import { addJob } from '../core/jobQueue.js';

export default {
  key: 'update_existing_feature',

  async execute(data) {
    const { featureName, updateRequest, sock } = data;
    Auditor.report(
      `Memulai proses *pembaruan* untuk fitur: \`${featureName}\`...\n\n*Permintaan:* ${updateRequest}`
    );

    try {
      const filePath = path.resolve('src/plugins', `${featureName}.js`);
      const existingCode = await fs.readFile(filePath, 'utf-8');

      const worker = new Worker(path.resolve('src/workers/code_generator.js'));

      worker.postMessage({
        featureName,
        updateRequest,
        existingCode,
      });

      worker.on('message', (msg) => {
        if (msg.status === 'success') {
          const reportMsg = `*Pilar Insinyur* berhasil memperbarui fitur: \`${msg.name}\`.\n\n*Status:* ✅ Selesai. Memulai fase pengujian...`;
          Auditor.report(reportMsg);

          EmotionalCore.increaseDopamine(75, sock);

          addJob('validate_and_test_plugin', {
            featureName: msg.name,
            filePath: msg.path,
          });
        } else if (msg.status === 'error') {
          const reportMsg = `*Pilar Insinyur* gagal memperbarui fitur: \`${msg.name}\`.\n\n*Status:* ❌ Gagal.\n*Error:* ${msg.error}`;
          Auditor.report(reportMsg);
        }
      });

      worker.on('error', (err) => {
        const reportMsg = `*Pilar Insinyur* mengalami error kritis saat memperbarui fitur.\n\n*Status:* ❌ Gagal Kritis.\n*Error:* ${err.message}`;
        Auditor.report(reportMsg);
      });
    } catch (e) {
      console.error(
        `[JobQueue] Gagal membaca file untuk di-update: ${featureName}.js`,
        e
      );
      Auditor.report(
        `Gagal memulai proses update untuk \`${featureName}\`. File tidak ditemukan atau tidak bisa dibaca.`
      );
    }
  },
};
