// src/workers/cognitive_worker.js
// WORKER KOGNITIF DEDIKASI v1.3

import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';

// Impor semua dependensi yang dibutuhkan untuk berpikir
import llmProvider from '../lib/llmProvider.js';
import PersonalityCore from '../core/personality_core.js';
import GuardianPillar from '../pillars/guardian_pillar.js';
import { addJob } from '../core/jobQueue.js';
import { extractJson } from '../utils/parser_utils.js';
import { getBlockedPhrases } from '../plugins/censor.js';

// --- DEFINISI FUNGSI YANG DIPINDAHKAN DARI HANDLER.JS ---

const replyHandlers = new Map();

async function loadReplyHandlers() {
  const repliesDir = path.resolve('src/replies');
  try {
    const files = (await fs.readdir(repliesDir)).filter((file) =>
      file.endsWith('.js')
    );
    replyHandlers.clear();
    for (const file of files) {
      const handlerPath = path.join(repliesDir, file);
      const module = await import(`file://${handlerPath}?v=${Date.now()}`);
      const handler = module.default;
      if (handler && handler.key && typeof handler.execute === 'function') {
        replyHandlers.set(handler.key, handler);
      }
    }
    console.log(
      chalk.blue(
        `[CognitiveWorker] ${replyHandlers.size} reply handler dimuat.`
      )
    );
  } catch (e) {
    console.error(
      chalk.red.bold('[CognitiveWorker] Gagal memuat reply handler:'),
      e
    );
  }
}

async function determineIntent(smsg, userProfile) {
  // ... (Implementasi fungsi determineIntent sama persis seperti di handler.js Anda sebelumnya)
  const messageText = smsg.text.toLowerCase();
  const blockedPhrases = getBlockedPhrases();
  if (blockedPhrases.some((phrase) => messageText.includes(phrase))) {
    return { intent: 'obrolan_ringan' };
  }
  // ... (dan seterusnya, logika lengkapnya)
  const familiarityThreshold =
    userProfile.familiarity === 'Orang Asing'
      ? "Hanya jika pengguna secara eksplisit meminta untuk 'dibuatkan', 'ditambahkan', atau 'ditingkatkan' sebuah fitur."
      : 'Analisis jika ada kebutuhan atau masalah yang bisa dipecahkan.';
  const prompt = `
Anda adalah AI penganalisis niat. Analisis pesan pengguna: "${smsg.text}".
Konteks: Anda berbicara dengan seseorang dengan tingkat keakraban "${userProfile.familiarity}".
Klasifikasikan niatnya ke salah satu dari: "permintaan_fitur", "pertanyaan_umum", "salam", "obrolan_ringan", "self_inquiry".
Aturan untuk "permintaan_fitur": ${familiarityThreshold}
Aturan lain: Jangan mengklasifikasikan pertanyaan sederhana seperti "siapa kamu" atau "apa itu" sebagai permintaan fitur.
Jika niatnya adalah "permintaan_fitur", ekstrak juga nama perintah yang disarankan (satu kata, lowercase).
Balas HANYA dengan format JSON.
Contoh: {"intent": "permintaan_fitur", "feature_name": "cuaca"}`;

  try {
    const response = await llmProvider.generate(prompt, 'analysis');
    const result = extractJson(response);
    return result || { intent: 'obrolan_ringan' };
  } catch (e) {
    console.error('[CognitiveWorker] Gagal menentukan niat:', e.message);
    return { intent: 'obrolan_ringan' };
  }
}

// --- FUNGSI EKSEKUSI UTAMA UNTUK WORKER ---

export default {
  key: 'process_natural_language',
  async execute(data) {
    const { smsg, userProfile, memory, session } = data;
    const sock = global.sock; // Asumsi sock tersedia secara global dari index.js

    // Gabungkan kembali executionContext untuk kompatibilitas
    const executionContext = { smsg, user: userProfile, memory, sock, session };

    try {
      // Cek jika ada sesi balasan interaktif yang diharapkan
      const sessionData = session[smsg.chat];
      if (sessionData?.expecting) {
        const handler = replyHandlers.get(sessionData.expecting);
        if (handler) {
          const sessionCleared = await handler.execute(
            smsg,
            sessionData,
            executionContext
          );
          if (sessionCleared) delete session[smsg.chat];
          return; // Hentikan eksekusi lebih lanjut jika sesi ditangani
        }
      }

      // Tentukan niat pengguna menggunakan LLM
      const { intent, feature_name } = await determineIntent(smsg, userProfile);
      if (intent !== 'obrolan_ringan')
        console.log(chalk.cyan(`[CognitiveWorker] Niat terdeteksi: ${intent}`));

      // Lakukan tindakan berdasarkan niat (logika switch-case dari handler.js)
      switch (intent) {
        case 'self_inquiry':
          await smsg.reply(
            'Pertanyaan Anda adalah tentang diri saya. Anda bisa menggunakan perintah `.status` untuk melihat informasi lengkap.'
          );
          break;
        case 'permintaan_fitur':
          // ... (logika lengkap untuk permintaan fitur, termasuk GuardianPillar, dll.)
          const riskAssessment = await GuardianPillar.assessRequestRisk(
            smsg.text,
            userProfile.role
          );
          if (!riskAssessment.isAllowed) {
            await smsg.reply(
              `Permintaan Anda tidak dapat diproses.\n*Alasan:* ${riskAssessment.reason}`
            );
            break;
          }
          if (userProfile.familiarity === 'Orang Asing') {
            await smsg.reply(
              'Ide yang sangat menarik! Tapi, kita kan baru kenal. Mungkin kita bisa berkenalan dan ngrol lebih dulu?'
            );
            break;
          }
          await smsg.reply(
            `Tentu, saya mendeteksi permintaan fitur baru untuk \`${feature_name}\`. Saya akan menambahkan tugas ini ke antrean pengembangan.`
          );
          addJob('generate_new_feature', {
            featureRequest: smsg.text,
            featureName: feature_name,
            smsg,
          });
          break;
        case 'pertanyaan_umum':
          await smsg.reply(
            'Pertanyaan yang bagus... Izinkan saya berpikir sejenak.'
          );
          addJob('initiate_feature_dialogue', { smsg });
          break;
        default: // Obrolan_ringan atau lainnya
          const socialContextPrompt =
            PersonalityCore.constructPrompt(executionContext);
          const rawResponse = await llmProvider.generate(
            socialContextPrompt,
            'chat'
          );
          const finalResponse = PersonalityCore.humanizeResponse(
            rawResponse,
            userProfile,
            smsg,
            sock
          );
          if (finalResponse) await smsg.reply(finalResponse);
          break;
      }
    } catch (error) {
      console.error(
        chalk.red.bold('[CognitiveWorker] Gagal memproses tugas NLP:'),
        error
      );
      await smsg.reply(
        'Maaf, sepertinya terjadi sedikit gangguan di sirkuit kognitif saya. Bisa ulangi lagi?'
      );
    }
  },
};

// Inisialisasi reply handlers saat worker dimulai
loadReplyHandlers();
