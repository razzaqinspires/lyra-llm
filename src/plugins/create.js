// src/plugins/create.js (Versi Final Absolut v4 - Validasi Presisi)
import WorkerPool from '../core/workerPool.js';
import EmotionalCore from '../core/emotional_core.js';
import { getBlockedPhrases } from './censor.js';
import path from 'path'; // Pastikan path diimpor jika belum

function extractFeatureName(request) {
  const irrelevantWords =
    /^(buatkan|buat|bikin|tolong|fitur|untuk|dong|ya|sih|perintah)/gi;
  const cleanedRequest = request.replace(irrelevantWords, '').trim();
  const featureNameCandidate = cleanedRequest.split(/\s+/)[0];
  const cleanFeatureName = (featureNameCandidate || 'fitur_baru')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_{2,}/g, '_')
    .substring(0, 30);
  return cleanFeatureName;
}

const pluginDefinition = {
  name: 'create',
  aliases: ['buatfitur', 'bikin', 'ciptakan'],
  description: 'Memerintahkan Lyra AI untuk membuat fitur baru.',
  category: 'owner',
  args: [
    {
      name: 'deskripsi_fitur',
      required: true,
      type: 'string',
      description: 'Deskripsi detail fitur.',
    },
  ],
  access: {
    api: ['openai', 'groq', 'gemini'],
    source: ['ArchitectPillar', 'WorkerPool'],
  },
  // --- KOREKSI STRUKTUR & KOMA ---
  permissions: {
    // Ini harus objek
    apply: ['owner'], // Apply adalah array
    do: { text: 'Perintah ini hanya untuk Otoritas.', image: null },
  }, // <-- KOMA KRUSIAL YANG HILANG SEBELUMNYA

  async execute(sock, smsg, context) {
    const { args, sock: contextSock } = context; // Ambil sock dari context

    try {
      const featureRequest = args.join(' ').trim();
      if (!featureRequest) {
        return await smsg.reply(
          '⚠️ Deskripsi fitur tidak boleh kosong.\n\nContoh:\n`.create buatkan fitur kutipan motivasi`'
        );
      }

      const blockedPhrases = getBlockedPhrases();
      if (
        blockedPhrases.some((phrase) =>
          featureRequest.toLowerCase().includes(phrase)
        )
      ) {
        await smsg.react('🚫');
        return await smsg.reply(
          'Permintaan Anda diblokir oleh Protokol Sensor Kognitif.'
        );
      }

      await smsg.react('🧠');

      const cleanFeatureName = extractFeatureName(featureRequest);

      if (!cleanFeatureName) {
        return await smsg.reply(
          '❌ Tidak dapat menentukan nama fitur yang valid.'
        );
      }

      if (!global.featureCreationStatus) {
        global.featureCreationStatus = {};
      }

      if (global.featureCreationStatus[cleanFeatureName]) {
        return await smsg.reply(
          `⏳ Siklus kreasi untuk *'${cleanFeatureName}'* sudah berjalan.`
        );
      }

      await smsg.reply(
        `✅ Permintaan diterima. Fitur *'${cleanFeatureName}'* masuk antrean Kognisi Paralel...`
      );
      global.featureCreationStatus[cleanFeatureName] = 'Dalam Antrean';

      const result = await WorkerPool.submitJob({
        featureRequest,
        featureName: cleanFeatureName,
      });

      delete global.featureCreationStatus[cleanFeatureName];

      if (result?.status === 'success') {
        await smsg.reply(
          `✅ *Siklus Kreasi Selesai.*\nFitur *'${result.name}'* berhasil diciptakan, divalidasi, dan diintegrasikan.`
        );
        await smsg.react('✅');
        EmotionalCore.increaseDopamine(75, contextSock || sock); // Gunakan sock dari context
      } else {
        const errorMsg =
          result?.error || 'Kesalahan tidak diketahui dari worker.';
        await smsg.reply(
          `❌ *Siklus Kreasi Gagal.*\nFitur *'${cleanFeatureName}'* gagal.\n\n*Diagnostik:*\n${errorMsg}`
        );
        await smsg.react('❌');
      }
    } catch (err) {
      console.error('[CreateCommand] Error Kritis:', err);
      const tempFeatureName = extractFeatureName(args.join(' ').trim());
      if (global.featureCreationStatus && tempFeatureName) {
        delete global.featureCreationStatus[tempFeatureName];
      }
      await smsg.reply(
        `❌ Error internal sistem saat memicu siklus kreasi.\n\n🪲 ${err.message}`
      );
    }
  },
};

export default pluginDefinition;
