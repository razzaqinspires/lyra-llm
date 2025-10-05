// Formatted by Razzaq-Formatter ✨

import SentimentPillar from '../pillars/sentiment_pillar.js';
import EmotionalCore from '../core/emotional_core.js';

export default {
  key: 'analyze_sentiment_and_reward',

  async execute(data) {
    const { text, sock } = data;
    if (!text || !sock) {
      console.warn('[Job:SentimentReward] Data tidak lengkap, pekerjaan dilewati.');
      return;
    }

    try {
      const sentiment = await SentimentPillar.analyze(text);

      if (sentiment === 'positive') {
        const affectiveReward = 10;

        console.log(
          `[Job:SentimentReward] Sentimen positif terdeteksi. Memberikan hadiah dopamin (+${affectiveReward}).`,
        );
        EmotionalCore.increaseDopamine(affectiveReward, sock);
      } else {
        console.log(`[Job:SentimentReward] Sentimen terdeteksi: ${sentiment}. Tidak ada imbalan yang diberikan.`);
      }
    } catch (error) {
      console.error('[Job:SentimentReward] Gagal mengeksekusi analisis sentimen dan imbalan:', error);
    }
  },
};
