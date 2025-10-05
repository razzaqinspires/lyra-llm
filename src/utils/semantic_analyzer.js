// Formatted by Razzaq-Formatter ✨

import llmProvider from '../lib/llmProvider.js';

async function analyze(text) {
  const prompt = `
Analisis pesan berikut dari sebuah grup. Klasifikasikan 'intent' (niat) pengguna ke dalam salah satu kategori berikut:
- "Usulan_Ide": Jika pengguna secara eksplisit atau implisit menyarankan fitur/peningkatan baru.
- "Laporan_Masalah": Jika pengguna melaporkan bug, error, atau sesuatu yang tidak berfungsi.
- "Pertanyaan_Teknis": Jika pengguna bertanya tentang cara kerja sesuatu yang teknis.
- "Feedback_Kritis": Jika pengguna memberikan kritik atau masukan tajam.
- "Obrolan_Biasa": Untuk semua percakapan lainnya.

Balas HANYA dengan format JSON: {"intent": "NAMA_INTENT"}

Pesan untuk dianalisis: "${text}"`;

  try {
    const response = await llmProvider.generate(prompt, 'analysis');
    const result = JSON.parse(response.match(/\{[\s\S]*\}/)[0]);
    return {
      intent: result.intent || 'Obrolan_Biasa',
    };
  } catch (e) {
    console.error('[SemanticAnalyzer] Gagal menganalisis niat:', e.message);
    return { intent: 'Obrolan_Biasa' };
  }
}

export default { analyze };
