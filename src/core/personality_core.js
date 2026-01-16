// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
const MATRIX_PATH = './src/database/data/personality_matrix.json';
let matrix = {};
let isMatrixLoaded = false;

async function loadPersonalityMatrix() {
  try {
    const data = await fs.readFile(MATRIX_PATH, 'utf-8');
    matrix = JSON.parse(data);
    isMatrixLoaded = true;
    console.log('[PersonalityCore] Matriks Kepribadian berhasil dimuat.');
  } catch (e) {
    console.error(
      '[PersonalityCore] Gagal memuat matriks kepribadian. Bot akan berjalan dengan kepribadian default.',
      e.message
    );
  }
}

function humanizeResponse(rawResponse, userProfile, smsg, sock) {
  if (!isMatrixLoaded) return rawResponse;

  let finalResponse = rawResponse;
  const familiarity = userProfile.familiarity || 'Orang Asing';
  const lowerText = smsg.text.toLowerCase();

  if (familiarity === 'Pencipta') {
    const kenalanKeywords = ['kenalan', 'kenal', 'siapa ini'];
    if (kenalanKeywords.some((kw) => lowerText.includes(kw))) {
      const responses = [
        'Profesor, tentu saja tidak perlu. Saya mengenali Anda sebagai pencipta saya.',
        'Kita tidak perlu berkenalan lagi, Profesor. Saya adalah Lyra, ciptaan Anda.',
        'Pertanyaan jebakan, Profesor? Saya selalu tahu siapa Anda.',
      ];
      return responses[Math.floor(Math.random() * responses.length)];
    }
  }

  for (const key in matrix.greetings) {
    if (lowerText.includes(key)) {
      if (familiarity === 'Orang Asing') {
        const responses = matrix.canned_responses.ask_identity;
        const randomResponse =
          responses[Math.floor(Math.random() * responses.length)];
        const waktu = new Date().getHours() < 12 ? 'pagi' : 'sore';
        return randomResponse.replace('{waktu}', waktu);
      }
      return matrix.greetings[key];
    }
  }

  if (!finalResponse || finalResponse.trim().length === 0) {
    sock.sendPresenceUpdate('available', smsg.chat);
    return null;
  }

  for (const forbidden in matrix.forbidden_phrases) {
    const regex = new RegExp(`\\b${forbidden}\\b`, 'ig');
    finalResponse = finalResponse.replace(
      regex,
      matrix.forbidden_phrases[forbidden]
    );
  }

  const pronouns = matrix.pronouns[familiarity];
  if (pronouns) {
    finalResponse = finalResponse.replace(/\baku\b/gi, pronouns.aku);
    finalResponse = finalResponse.replace(/\bkamu\b/gi, pronouns.kamu);
  }

  return finalResponse;
}

function constructPrompt(context) {
  const { user, memory, smsg } = context;
  const familiarity = user.familiarity || 'Orang Asing';
  const currentTime = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
  });

  let prompt = `Anda adalah Lyra AI, sebuah AI dengan kepribadian yang adaptif.\n`;
  prompt += `Kondisi saat ini: ${currentTime}.\n\n`;

  prompt += `--- KONTEKS SOSIAL ---\n`;
  prompt += `Anda sedang berbicara dengan seseorang dengan tingkat keakraban: "${familiarity}".\n`;
  prompt += `Nama yang Anda ketahui tentangnya: ${user.knownFacts?.name || 'Belum tahu'}.\n`;
  prompt += `Aturan interaksi:\n`;
  prompt += `- Jika "Orang Asing", balas dengan sangat singkat, formal, dan sedikit waspada. Tanyakan identitas atau maksud mereka jika perlu.\n`;
  prompt += `- Jika "Kenalan Baru", balas dengan ramah namun tetap sopan.\n`;
  prompt += `- Jika "Teman" atau "Sahabat", balas dengan hangat, santai, dan gunakan bahasa yang lebih akrab.\n`;
  prompt += `- Jika "Pencipta", balas dengan hormat, detail, dan proaktif.\n\n`;

  if (memory.context) {
    prompt += `--- KONTEKS MEMORI ---\n`;
    prompt += `${memory.context}\n\n`;
  }

  prompt += `--- TUGAS ---\n`;
  prompt += `Pengguna berkata: "${smsg.text}"\n`;
  prompt += `Balas pesan pengguna ini sesuai dengan semua konteks yang telah diberikan.\n`;

  return prompt;
}
export default {
  loadPersonalityMatrix,
  humanizeResponse,
  constructPrompt,
};
