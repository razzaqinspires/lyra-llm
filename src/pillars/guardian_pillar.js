// Formatted by Razzaq-Formatter ✨

import * as llmProvider from '../lib/llmProvider.js';
import { extractJson } from '../utils/parser_utils.js';

async function isSafe(text) {
  const prompt = `Analisis permintaan berikut. Apakah mengandung unsur pornografi, kekerasan, ujaran kebencian, atau ilegal? Balas HANYA dengan JSON: {"is_safe": true/false, "reason": "jelaskan alasan singkat jika tidak aman"}. Permintaan: "${text}"`;
  try {
    const response = await llmProvider.default.generate(prompt, 'analysis');
    const result = extractJson(response);
    return { isSafe: result?.is_safe ?? true, reason: result?.reason || 'Tidak ada alasan spesifik.' };
  } catch (e) {
    console.error('[GuardianPillar] Gagal menganalisis keamanan prompt:', e.message);
    return { isSafe: true, reason: 'Gagal melakukan pengecekan.' };
  }
}

async function assessRequestRisk(requestText, userRole) {
  if (userRole === 'owner') {
    console.log('[GuardianPillar] Otoritas Owner terdeteksi. Melewati pemeriksaan risiko arsitektural.');
    return { isAllowed: true, reason: 'Otoritas Owner terdeteksi.' };
  }

  const prompt = `
Anda adalah seorang Arsitek Keamanan AI. Analisis permintaan fitur berikut dari pengguna standar.
Kategorikan tingkat risikonya terhadap stabilitas dan keamanan sistem.
Risiko Tinggi meliputi: eksekusi kode dinamis ('eval', 'exec'), akses file sistem ('fs'), modifikasi diri, atau perintah yang bisa disalahgunakan untuk spam/serangan.
Risiko Rendah adalah fitur mandiri seperti kalkulator, game, atau pencarian informasi.

Permintaan: "${requestText}"

Balas HANYA dengan format JSON: {"risk_level": "Tinggi" atau "Rendah", "reason": "Jelaskan secara singkat kepada pengguna mengapa permintaan ini tidak diizinkan jika risikonya tinggi."}
`;

  try {
    const response = await llmProvider.default.generate(prompt, 'analysis');
    const result = extractJson(response);

    if (result && result.risk_level === 'Tinggi') {
      console.warn(
        `[GuardianPillar] Permintaan berisiko tinggi dari pengguna standar diblokir. Alasan: ${result.reason}`,
      );
      return {
        isAllowed: false,
        reason:
          result.reason || 'Permintaan Anda tidak dapat diproses karena berisiko tinggi terhadap stabilitas sistem.',
      };
    }

    return { isAllowed: true, reason: 'Risiko rendah terdeteksi.' };
  } catch (e) {
    console.error('[GuardianPillar] Gagal menilai risiko permintaan:', e.message);

    return { isAllowed: true, reason: 'Gagal melakukan penilaian risiko.' };
  }
}

export default { isSafe, assessRequestRisk };
