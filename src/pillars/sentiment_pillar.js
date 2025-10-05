// Formatted by Razzaq-Formatter ✨

import llmProvider from '../lib/llmProvider.js';

function createSentimentPrompt(messageText) {
  return `
Analisis sentimen dari pesan pengguna berikut. Balas HANYA dengan objek JSON.
Objek JSON harus memiliki satu kunci: "sentiment", dengan salah satu dari tiga nilai string: "positive", "negative", atau "neutral".

Contoh:
Pesan: "makasih banyak ya bot, keren banget!" -> {"sentiment": "positive"}
Pesan: "bukan ini yg kumaksud" -> {"sentiment": "negative"}
Pesan: "ok" -> {"sentiment": "neutral"}

Analisis pesan ini: "${messageText}"`;
}

async function analyze(messageText) {
  if (!messageText || messageText.split(' ').length < 2) {
    return 'neutral';
  }

  try {
    const prompt = createSentimentPrompt(messageText);
    const response = await llmProvider.generate(prompt, 'analysis');

    const cleanedResponse = response.replace(/```json\n|\n```/g, '').trim();
    const result = JSON.parse(cleanedResponse);

    return result.sentiment || 'neutral';
  } catch (error) {
    console.error('[SentimentPillar] Gagal menganalisis sentimen:', error);
    return 'neutral';
  }
}

export default { analyze };
