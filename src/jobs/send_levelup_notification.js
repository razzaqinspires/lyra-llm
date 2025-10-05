// src/jobs/send_levelup_notification.js
import LevelingPillar from '../pillars/leveling_pillar.js';
import SocialCore from '../core/social_core.js';

export default {
  key: 'send_levelup_notification',
  async execute(data) {
    const { userId, smsgData, sock } = data; // Sock perlu diteruskan dari job trigger
    try {
      const imageBuffer = await LevelingPillar.generateLevelUpImage(userId);
      const user = SocialCore.getUserProfile(userId);
      const caption = `🎉 *SELAMAT NAIK LEVEL!* 🎉\n\n@${userId.split('@')[0]} telah mencapai level baru!`;

      // Sock harus diteruskan dari context saat job ditambahkan
      // Jika tidak, kita perlu cara untuk mendapatkannya di sini.
      // Untuk saat ini, kita asumsikan 'sock' dapat diakses secara global atau diteruskan.
      // Solusi terbaik: modifikasi jobQueue untuk meneruskan 'sock'
      if (global.sock) {
        // Asumsi ada instance global
        await global.sock.sendMessage(smsgData.chat, {
          image: imageBuffer,
          caption: caption,
          mentions: [userId],
        });
      }
    } catch (e) {
      console.error('[Job:LevelUp]', e);
    }
  },
};
