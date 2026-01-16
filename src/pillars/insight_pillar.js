// Formatted by Razzaq-Formatter ✨

import llmProvider from '../lib/llmProvider.js';
import SocialCore from '../core/social_core.js';
import { extractJson } from '../utils/parser_utils.js';

async function extractFactsFromMessage(smsg) {
  const userId = smsg.sender;
  const profile = SocialCore.getUserProfile(userId);

  const prompt = `
Anda adalah AI penganalisis data. Tugas Anda adalah mengekstrak fakta personal dari teks yang diberikan oleh seorang pengguna.
Fakta yang sudah Anda ketahui tentang pengguna ini adalah:
${JSON.stringify(profile.knownFacts, null, 2)}

Analisis pesan baru dari pengguna berikut: "${smsg.text}"

Apakah ada informasi BARU (nama, kota, tanggal lahir, hobi, pekerjaan, dll.) yang bisa ditambahkan atau diperbarui dari fakta yang sudah ada?
Balas HANYA dengan format JSON.
- Jika ada fakta baru/terbaru, gunakan format: {"new_information_found": true, "updated_facts": {"key": "value", ...}}
- Jika tidak ada informasi baru, gunakan format: {"new_information_found": false, "updated_facts": {}}`;

  try {
    const response = await llmProvider.generate(prompt, 'analysis');
    const result = extractJson(response);

    if (
      result &&
      result.new_information_found &&
      Object.keys(result.updated_facts).length > 0
    ) {
      console.log(
        `[InsightPillar] Fakta baru ditemukan untuk ${userId}:`,
        result.updated_facts
      );
      SocialCore.updateUserFacts(userId, result.updated_facts);
    }
  } catch (e) {
    console.error(
      `[InsightPillar] Gagal memproses ekstraksi fakta untuk pesan: "${smsg.text}"`
    );
  }
}

export default { extractFactsFromMessage };
