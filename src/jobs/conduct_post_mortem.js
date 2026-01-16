// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import llmProvider from '../lib/llmProvider.js';
import Auditor from '../pillars/auditor_pillar.js';

const COGNITIVE_MATRIX_PATH = './src/database/data/cognitive_matrix.json';

export default {
  key: 'conduct_post_mortem',
  async execute(data) {
    const { originalCode, fixedCode, errorStack } = data;
    Auditor.report(
      `*Pilar Post-Mortem* memulai analisis meta-learning dari perbaikan bug terakhir...`
    );

    const prompt = `
Anda adalah seorang Principal AI Engineer yang melakukan post-mortem. Sebuah bug telah diperbaiki.
Tugas Anda: Analisis perbedaan antara KODE LAMA dan KODE BARU, serta konteks dari LAPORAN ERROR.
Abstraksikan sebuah **prinsip koding umum** atau **best practice** dari perbaikan ini.

--- KODE LAMA (BERMASALAH) ---
\`\`\`javascript
${originalCode}
\`\`\`

--- LAPORAN ERROR ---
\`\`\`
${errorStack}
\`\`\`

--- KODE BARU (PERBAIKAN) ---
\`\`\`javascript
${fixedCode}
\`\`\`

--- KESIMPULAN (WAJIB FORMAT JSON) ---
Buat kesimpulan dalam format JSON: {"bad_pattern": "deskripsi pola yang salah", "good_pattern": "deskripsi pola yang benar sebagai solusi", "trigger_context": "deskripsi singkat penyebab error"}
`;

    try {
      const response = await llmProvider.generate(prompt, 'analysis');
      const newPrinciple = JSON.parse(response.match(/\{[\s\S]*\}/)[0]);

      const matrix = JSON.parse(
        await fs.readFile(COGNITIVE_MATRIX_PATH, 'utf-8')
      );
      matrix.push({
        principle_id: `P${matrix.length.toString().padStart(3, '0')}-${Date.now()}`,
        ...newPrinciple,
        date_learned: new Date().toISOString(),
      });

      await fs.writeFile(
        COGNITIVE_MATRIX_PATH,
        JSON.stringify(matrix, null, 2)
      );
      Auditor.report(
        `🧠✨ Pembelajaran baru telah ditambahkan ke Jurnal Kognitif:\n\n*Pola Buruk:* ${newPrinciple.bad_pattern}\n*Pola Baik:* ${newPrinciple.good_pattern}`
      );
    } catch (e) {
      console.error(
        '[PostMortemPillar] Gagal melakukan analisis meta-learning:',
        e
      );
      Auditor.report(`Gagal melakukan analisis meta-learning: ${e.message}`);
    }
  },
};
