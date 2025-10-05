// src/pillars/architect_pillar.js (Versi Definitif 5.0 - Superior & Anti-Rapuh)

import fs from 'fs/promises';
import path from 'path';
import llmProvider from '../lib/llmProvider.js';
import { extractCode } from '../utils/parser_utils.js';

// Mendefinisikan rantai kognitif, dari yang paling kuat hingga yang paling cepat.
const PROVIDER_CHAIN = ['openai', 'gemini', 'groq'];

/**
 * Menjalankan sesi percakapan yang tangguh dengan mekanisme failover (pengalihan otomatis).
 * @param {Array} messageHistory - Riwayat percakapan yang dikelola secara internal.
 * @param {string} userMessage - Pesan baru yang akan dikirim ke LLM.
 * @returns {Promise<{response: string, provider: string}>} - Mengembalikan respons dan nama provider yang berhasil.
 * @throws {Error} - Melempar error jika semua provider dalam rantai gagal.
 */
async function conductResilientConversation(messageHistory, userMessage) {
  messageHistory.push({ role: 'user', content: userMessage });

  for (const provider of PROVIDER_CHAIN) {
    try {
      console.log(
        `[ArchitectPillar] Mencoba sesi percakapan dengan provider: ${provider}`
      );
      const response = await llmProvider.generateConversationally(
        provider,
        messageHistory
      );

      messageHistory.push({ role: 'assistant', content: response });
      console.log(`[ArchitectPillar] Provider ${provider} berhasil.`);
      return { response, provider };
    } catch (error) {
      console.warn(
        `[ArchitectPillar] Provider ${provider} gagal: ${error.message}. Mencoba provider berikutnya...`
      );
      // Jangan tambahkan respons asisten. Riwayat 'user' sudah ada untuk percobaan berikutnya.
    }
  }

  throw new Error(
    'Semua provider LLM gagal merespons selama sesi percakapan arsitektural.'
  );
}

/**
 * Mengawasi seluruh siklus hidup pembuatan fitur, dari ide hingga penempatan di karantina.
 * @param {string} featureRequest - Permintaan fitur dari pengguna.
 * @param {string} featureName - Nama fitur yang akan dibuat.
 * @returns {Promise<string>} - Path file prototipe yang berhasil dibuat di direktori karantina.
 */
async function superviseFeatureCreation(featureRequest, featureName) {
  const messageHistory = [];
  let lastUsedProvider = PROVIDER_CHAIN[0];

  // FASE 1: Membangun Konteks Kesadaran Diri Arsitektural
  const filesToRead = [
    './src/lib/serializer.js',
    './handler.js',
    './src/plugins/example.js',
  ];
  let contextSummary =
    'Anda adalah Pilar Insinyur untuk Lyra AI. Tugas Anda adalah menulis kode untuk plugin baru. Pelajari arsitektur inti Lyra dari ringkasan file dan aturan berikut:\n\n';
  for (const filePath of filesToRead) {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      contextSummary += `--- Ringkasan ${path.basename(filePath)} ---\n${content.substring(0, 700)}...\n\n`;
    } catch {
      console.warn(`[ArchitectPillar] Gagal membaca file konteks: ${filePath}`);
    }
  }
  const existingPlugins = (await fs.readdir('./src/plugins')).map((f) =>
    f.replace('.js', '')
  );

  // Menanamkan Aturan Absolut dan Terapi Negatif
  contextSummary += `
ATURAN WAJIB & ABSOLUT:
1.  STRUKTUR FUNGSI UTAMA HARUS SELALU: \`async execute(sock, smsg, context)\`.
2.  Parameter KETIGA adalah objek \`context\`. Akses semua data (args, events, db, dll.) dari objek ini.
    Contoh: \`const { args, events } = context;\`
3.  SEMUA LOGGING ERROR HARUS menggunakan \`console.error()\`.

ATURAN NEGATIF (JANGAN DILANGGAR):
A.  JANGAN PERNAH mengimpor atau memanggil library fiktif seperti 'lyra-logger' atau 'AILogger'.
B.  JANGAN PERNAH mengimpor library eksternal (seperti 'lodash') untuk tugas sederhana. Gunakan JavaScript bawaan.
C.  JANGAN PERNAH menciptakan struktur direktori atau file pengujian seperti '__tests__'.
D.  JANGAN PERNAH memanggil properti yang tidak ada seperti \`smsg.args\`. Argumen ada di \`context.args\`.

Konfirmasi pemahaman Anda sebelum melanjutkan.`;

  // FASE 2 & 3: Sesi Briefing, Kreasi, dan Tinjauan Kode yang Resilien
  let conversationResult;

  conversationResult = await conductResilientConversation(
    messageHistory,
    contextSummary
  );
  lastUsedProvider = conversationResult.provider;

  const creationPrompt = `Briefing selesai. Sekarang, berdasarkan semua aturan tersebut, tulis kode JavaScript ES Module lengkap untuk plugin bernama '${featureName}' yang memenuhi permintaan ini: "${featureRequest}". Kembalikan HANYA blok kode mentah dalam format \`\`\`javascript.`;
  conversationResult = await conductResilientConversation(
    messageHistory,
    creationPrompt
  );
  lastUsedProvider = conversationResult.provider;
  let generatedCode = conversationResult.response;

  const reviewPrompt = `Anda adalah Pilar Arsitek yang melakukan code review. Apakah kode berikut melanggar salah satu ATURAN WAJIB atau ATURAN NEGATIF yang telah ditetapkan? Apakah ada potensi bug atau kesalahan impor? Berikan masukan perbaikan yang jelas. Jika kode sudah sempurna dan siap produksi, balas HANYA dengan kata "APPROVE".\n\nKode untuk ditinjau:\n\`\`\`javascript\n${extractCode(generatedCode)}\n\`\`\``;
  let reviewResult = await llmProvider.generate(reviewPrompt, 'analysis');

  let revisionCycles = 0;
  while (
    !reviewResult.toUpperCase().includes('APPROVE') &&
    revisionCycles < 2
  ) {
    revisionCycles++;
    const feedback = `Tinjauan kode menemukan masalah: "${reviewResult}". Ini adalah siklus revisi ke-${revisionCycles}. Mohon perbaiki dan kirimkan kembali versi lengkap dari kode yang sudah direvisi.`;

    conversationResult = await conductResilientConversation(
      messageHistory,
      feedback
    );
    lastUsedProvider = conversationResult.provider;
    generatedCode = conversationResult.response;

    reviewResult = await llmProvider.generate(
      reviewPrompt.replace(
        /```javascript\n[\s\S]*?\n```/,
        `\`\`\`javascript\n${extractCode(generatedCode)}\n\`\`\``
      ),
      'analysis'
    );
  }

  if (!reviewResult.toUpperCase().includes('APPROVE')) {
    throw new Error(
      `Gagal melewati fase tinjauan kode arsitek setelah ${revisionCycles} siklus revisi.`
    );
  }

  console.log(
    `[ArchitectPillar] Fitur '${featureName}' berhasil dirancang menggunakan provider: ${lastUsedProvider}`
  );

  // FASE 4: Penempatan di Karantina
  const finalCode = extractCode(generatedCode);
  if (!finalCode) {
    throw new Error(
      'AI gagal menghasilkan blok kode yang dapat diekstrak setelah validasi.'
    );
  }
  const quarantinePath = path.join(
    process.cwd(),
    'src',
    'quarantine',
    `${featureName}.js`
  );
  await fs.writeFile(quarantinePath, finalCode);

  console.log(
    `[ArchitectPillar] Prototipe fitur '${featureName}' telah ditempatkan di karantina untuk pengujian.`
  );
  return quarantinePath;
}

export default { superviseFeatureCreation };
