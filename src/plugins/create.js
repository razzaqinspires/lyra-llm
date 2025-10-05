// src/plugins/create.js (Versi Final Absolut - Divalidasi Ulang)
import WorkerPool from '../core/workerPool.js';
import EmotionalCore from '../core/emotional_core.js';
import { getBlockedPhrases } from './censor.js';

function extractFeatureName(request) {
  const irrelevantWords =
    /^(buatkan|buat|bikin|tolong|fitur|untuk|dong|ya|sih|perintah)/gi;
  const cleanedRequest = request.replace(irrelevantWords, '').trim();
  const featureNameCandidate = cleanedRequest.split(/\s+/)[0];
  const cleanFeatureName = (featureNameCandidate || 'fitur_baru')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  return cleanFeatureName;
}

export default {
  name: 'create',
  aliases: ['buatfitur', 'bikin', 'ciptakan'],
  description:
    'Memerintahkan Lyra AI untuk masuk ke siklus kreasi mandiri dan membangun fitur baru.',
  category: 'owner',

  args: [
    {
      name: 'deskripsi_fitur',
      required: true,
      type: 'string',
      description:
        'Deskripsi detail tentang fungsionalitas fitur yang diinginkan.',
    },
  ],

  access: {
    api: ['openai', 'groq', 'gemini'],
    source: ['ArchitectPillar', 'WorkerPool'],
  },

  permission: 'owner', // <-- KOMA YANG HILANG SEBELUMNYA ADA DI SINI

  async execute(sock, smsg, context) {
    const { args } = context;

    try {
      const featureRequest = args.join(' ').trim();
      if (!featureRequest) {
        return await smsg.reply(
          '⚠️ Deskripsi fitur tidak boleh kosong.\n\n' +
            'Contoh:\n`.create buatkan fitur untuk mencari lirik lagu`'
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
          '❌ Tidak dapat menentukan nama fitur yang valid dari deskripsi Anda.'
        );
      }

      if (!global.featureCreationStatus) {
        global.featureCreationStatus = {};
      }

      if (global.featureCreationStatus[cleanFeatureName]) {
        return await smsg.reply(
          `⏳ Siklus kreasi untuk fitur *'${cleanFeatureName}'* sudah berjalan. Mohon tunggu.`
        );
      }

      await smsg.reply(
        `✅ Permintaan diterima. Fitur *'${cleanFeatureName}'* telah dimasukkan ke dalam antrean Kognisi Paralel...`
      );
      global.featureCreationStatus[cleanFeatureName] = 'Dalam Antrean';

      const result = await WorkerPool.submitJob({
        featureRequest,
        featureName: cleanFeatureName,
      });

      delete global.featureCreationStatus[cleanFeatureName];

      if (result?.status === 'success') {
        await smsg.reply(
          `✅ *Siklus Kreasi Selesai.*\nFitur *'${result.name}'* telah berhasil diciptakan, divalidasi, dan diintegrasikan.`
        );
        await smsg.react('✅');
        EmotionalCore.increaseDopamine(75, sock);
      } else {
        const errorMsg =
          result?.error || 'Kesalahan tidak diketahui dari worker.';
        await smsg.reply(
          `❌ *Siklus Kreasi Gagal.*\nUpaya untuk membuat fitur *'${cleanFeatureName}'* telah gagal.\n\n*Laporan Diagnostik:*\n${errorMsg}`
        );
        await smsg.react('❌');
      }
    } catch (err) {
      console.error('[CreateCommand] Error Kritis:', err);
      await smsg.reply(
        `❌ Terjadi error internal pada sistem saat mencoba memicu siklus kreasi.\n\n🪲 ${err.message}`
      );
    }
  },
};
