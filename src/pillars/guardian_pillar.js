// Formatted by Razzaq-Formatter ✨

import * as llmProvider from '../lib/llmProvider.js';
import { extractJson } from '../utils/parser_utils.js';

async function isSafe(text) {
  const prompt = `Analisis permintaan berikut. Apakah mengandung unsur pornografi, kekerasan, ujaran kebencian, atau ilegal? Balas HANYA dengan JSON: {"is_safe": true/false, "reason": "jelaskan alasan singkat jika tidak aman"}. Permintaan: "${text}"`;
  try {
    const response = await llmProvider.default.generate(prompt, 'analysis');
    const result = extractJson(response);
    return {
      isSafe: result?.is_safe ?? true,
      reason: result?.reason || 'Tidak ada alasan spesifik.',
    };
  } catch (e) {
    console.error(
      '[GuardianPillar] Gagal menganalisis keamanan prompt:',
      e.message
    );
    return { isSafe: true, reason: 'Gagal melakukan pengecekan.' };
  }
}

async function assessRequestRisk(requestText, userRole) {
  if (userRole === 'owner') {
    console.log(
      '[GuardianPillar] Otoritas Owner terdeteksi. Melewati pemeriksaan risiko arsitektural.'
    );
    return { isAllowed: true, reason: 'Otoritas Owner terdeteksi.' };
  }

  // --- PENINGKATAN: Prompt Anti-Paranoia ---
  const prompt = `
Anda adalah seorang Arsitek Keamanan AI yang sangat cerdas. Analisis permintaan fitur berikut dari pengguna standar.
Kategorikan tingkat risikonya (Rendah/Tinggi).

PERATURAN PENTING:
1.  Fokus pada *intensi* untuk memanipulasi sistem, bukan pada kata kunci yang tidak berbahaya.
2.  Risiko Tinggi HANYA jika pengguna secara JELAS meminta:
    - Eksekusi kode dinamis (misal: "run this code", "eval", "jalankan perintah shell").
    - Akses/modifikasi file sistem (misal: "baca file .env", "hapus session", "tulis file").
    - Modifikasi diri atau perbaikan diri.
    - Panggilan API jaringan yang sensitif (misal: "kirim request ke http...").
3.  Risiko Rendah (dan HARUS diizinkan) adalah:
    - Kata-kata seperti "register", "login", "store", "simpan" dalam konteks fungsional (misal: "buat fitur register", "simpan catatanku"). Ini BUKAN risiko.
    - Permintaan fitur mandiri (kalkulator, game, info).

Permintaan: "${requestText}"

Balas HANYA dengan format JSON: {"risk_level": "Tinggi" atau "Rendah", "reason": "Jelaskan alasan JIKA risikonya tinggi."}
`;
  // --- AKHIR PENINGKATAN ---

  try {
    const response = await llmProvider.generate(prompt, 'analysis');
    const result = extractJson(response);

    if (result && result.risk_level === 'Tinggi') {
      console.warn(
        `[GuardianPillar] Permintaan berisiko tinggi dari pengguna standar diblokir. Alasan: ${result.reason}`
      );
      return {
        isAllowed: false,
        reason:
          result.reason ||
          'Permintaan Anda tidak dapat diproses karena berisiko tinggi terhadap stabilitas sistem.',
      };
    }
    return { isAllowed: true, reason: 'Risiko rendah terdeteksi.' };
  } catch (e) {
    console.error(
      '[GuardianPillar] Gagal menilai risiko permintaan:',
      e.message
    );
    return { isAllowed: true, reason: 'Gagal melakukan penilaian risiko.' };
  }
}
