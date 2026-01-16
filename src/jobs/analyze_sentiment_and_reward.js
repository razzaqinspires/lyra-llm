// src/jobs/analyze_sentiment_and_reward.js
import SentimentPillar from '../pillars/sentiment_pillar.js';
import EmotionalCore from '../core/emotional_core.js';

export default {
    key: 'analyze_sentiment_and_reward',
    async execute(data) {
        // --- PERBAIKAN: Hanya menerima 'text' ---
        const { text } = data;
        if (!text) {
            console.warn('[Job:SentimentReward] Data 'text' tidak ada, pekerjaan dilewati.');
            return;
        }

        try {
            const sentiment = await SentimentPillar.analyze(text);

            if (sentiment === 'positive') {
                console.log(`[Job:SentimentReward] Sentimen positif terdeteksi. Memicu peningkatan dopamin internal.`);
                // --- PERBAIKAN: Panggil fungsi baru tanpa 'sock' ---
                EmotionalCore.registerPositiveSentiment();
            } else {
                console.log(`[Job:SentimentReward] Sentimen terdeteksi: ${sentiment}. Tidak ada tindakan.`);
            }
        } catch (error) {
            console.error('[Job:SentimentReward] Gagal mengeksekusi analisis sentimen:', error);
        }
    }
};