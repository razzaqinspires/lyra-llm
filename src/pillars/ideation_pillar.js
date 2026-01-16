// Formatted by Razzaq-Formatter ✨

import { addJob } from '../core/jobQueue.js';
import llmProvider from '../lib/llmProvider.js';
import semanticAnalyzer from '../utils/semantic_analyzer.js';

const BATCH_SIZE_THRESHOLD = 25;
let messageBatch = [];

let importantMessageThreads = new Set();

async function addMessageToBatchAndTrigger(smsg) {
  if (!smsg.isGroup || smsg.text.length < 15) {
    return;
  }

  const analysis = await semanticAnalyzer.analyze(smsg.text);
  const valuableIntents = [
    'Usulan_Ide',
    'Laporan_Masalah',
    'Pertanyaan_Teknis',
    'Feedback_Kritis',
  ];
  let isPotentiallyValuable = valuableIntents.includes(analysis.intent);

  if (
    !isPotentiallyValuable &&
    smsg.quoted &&
    importantMessageThreads.has(smsg.quoted.id)
  ) {
    console.log(
      `[IdeationPillar] Pesan ini adalah balasan kontekstual, ikut ditambahkan.`
    );
    isPotentiallyValuable = true;
  }

  if (isPotentiallyValuable) {
    const conversationLine = `${smsg.pushName || 'Pengguna'}: "${smsg.text}"`;
    messageBatch.push(conversationLine);

    importantMessageThreads.add(smsg.key.id);
    console.log(
      `[IdeationPillar] Pesan bernilai (Niat: ${analysis.intent}) ditambahkan. Batch: ${messageBatch.length}/${BATCH_SIZE_THRESHOLD}`
    );
  }

  if (messageBatch.length >= BATCH_SIZE_THRESHOLD) {
    console.log(
      '[IdeationPillar] Ukuran batch tercapai! Menambahkan job analisis cerdas...'
    );
    addJob('process_ideation_batch', {
      messages: [...messageBatch],
    });
    messageBatch = [];
    importantMessageThreads.clear();
  }
}

async function analyzeBatchForIdeas(messages) {
  const conversationLog = messages.join('\n');
  const prompt = `Analisis log percakapan berikut dari sebuah grup WhatsApp. Identifikasi KEBUTUHAN atau MASALAH PENGGUNA yang bisa dipecahkan dengan sebuah FITUR BOT BARU. Jika ada ide yang jelas dan bisa diimplementasikan, balas HANYA dengan format JSON: {"feature_idea": "deskripsi detail fitur untuk programmer", "feature_name": "nama_perintah_satu_kata"}. Jika tidak ada ide yang bagus, balas dengan {"feature_idea": null}. Log Percakapan:\n\n${conversationLog}`;

  try {
    const response = await llmProvider.generate(prompt, 'analysis');

    const cleanedResponse = response.match(/\{[\s\S]*\}/)[0];
    const result = JSON.parse(cleanedResponse);

    if (result && result.feature_idea && result.feature_name) {
      console.log(
        `[IdeationPillar] 💡 Ide baru ditemukan dari batch: '${result.feature_name}'!`
      );

      addJob('generate_new_feature', {
        featureRequest: result.feature_idea,
        featureName: result.feature_name,
      });
    } else {
      console.log(
        '[IdeationPillar] Tidak ada ide fitur baru yang ditemukan dari batch ini.'
      );
    }
  } catch (e) {
    console.error('[IdeationPillar] Gagal menganalisis batch:', e.message);
  }
}

export default {
  addMessageToBatchAndTrigger,
  analyzeBatchForIdeas,
};
