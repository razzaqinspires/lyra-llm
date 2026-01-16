// ./src/jobs/generate_profile_card.js (Mesin Render Kartu Profil)
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

// Impor sistem inti dan utilitas
import SocialCore from '../core/social_core.js';
import { getProfileHTML } from '../utils/profile_template.js';
import Auditor from '../pillars/auditor_pillar.js';

// Terapkan plugin stealth untuk menghindari deteksi
puppeteer.use(StealthPlugin());

export default {
  // Kunci untuk dicocokkan oleh Job Queue
  key: 'generate_profile_card',

  /**
   * Mengeksekusi tugas pembuatan gambar kartu profil.
   * @param {object} data Berisi { smsg, targetJid, mode }
   */
  async execute(data) {
    const { smsg, targetJid, mode = 'default' } = data;
    let browser = null;

    try {
      // 1. Ambil data profil terbaru dari Social Core
      const userProfile = SocialCore.getUserProfile(targetJid);
      if (!userProfile) {
        throw new Error(
          `Profil untuk ${targetJid} tidak ditemukan di database.`
        );
      }

      // 2. Hasilkan HTML dinamis berdasarkan mode (default atau rpg)
      const htmlContent = getProfileHTML(userProfile, mode);

      // 3. Inisialisasi Headless Browser (Puppeteer)
      browser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      });
      const page = await browser.newPage();

      // 4. Atur viewport dan render HTML
      await page.setViewport({ width: 1280, height: 720 });
      await page.setContent(htmlContent, { waitUntil: 'networkidle0' });

      // 5. Temukan elemen kartu profil di dalam HTML
      const cardElementId = mode === 'rpg' ? '#rpg-card' : '#profile-card';
      const element = await page.$(cardElementId);
      if (!element) {
        throw new Error(
          `Elemen kartu profil ('${cardElementId}') tidak ditemukan di dalam template HTML.`
        );
      }

      // 6. Ambil screenshot dari elemen tersebut
      const imageBuffer = await element.screenshot({ type: 'png' });
      await browser.close();
      browser = null; // Tandai browser sudah ditutup

      // 7. Kirim gambar yang sudah jadi sebagai balasan
      const caption =
        mode === 'rpg'
          ? `Papan Karakter untuk @${targetJid.split('@')[0]}`
          : `Kartu Profil untuk @${targetJid.split('@')[0]}`;

      await smsg.reply(
        { image: imageBuffer, caption: caption },
        { mentions: [targetJid] }
      );
    } catch (e) {
      console.error('[ProfileGeneratorJob] Gagal membuat kartu profil:', e);
      Auditor.report(
        `Gagal membuat kartu profil untuk ${targetJid}.\n*Error:* ${e.message}`
      );
      await smsg.reply(
        `Maaf, terjadi kesalahan saat membuat kartu profil Anda: ${e.message}`
      );
    } finally {
      // Pastikan browser selalu tertutup bahkan jika terjadi error
      if (browser) {
        await browser.close();
      }
    }
  },
};
