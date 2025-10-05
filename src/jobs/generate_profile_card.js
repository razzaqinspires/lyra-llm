// ./src/jobs/generate_profile_card.js
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import SocialCore from '../core/social_core.js';
import { getProfileHTML } from '../utils/profile_template.js';

puppeteer.use(StealthPlugin());

export default {
    key: 'generate_profile_card',
    async execute(data) {
        const { smsg, targetJid } = data;

        try {
            const userProfile = SocialCore.getUserProfile(targetJid);
            if (!userProfile) throw new Error('Profil pengguna tidak ditemukan.');

            const htmlContent = getProfileHTML(userProfile);

            const browser = await puppeteer.launch({
                headless: true,
                args: ['--no-sandbox', '--disable-setuid-sandbox']
            });
            const page = await browser.newPage();
            await page.setViewport({ width: 1280, height: 720 });
            await page.setContent(htmlContent, { waitUntil: 'networkidle0' });

            const element = await page.$('#profile-card');
            if (!element) throw new Error('Elemen kartu profil tidak ditemukan di template.');

            const imageBuffer = await element.screenshot({ type: 'png' });
            await browser.close();

            await smsg.reply({ image: imageBuffer, caption: `Kartu Profil untuk @${targetJid.split('@')[0]}` }, { mentions: [targetJid] });

        } catch (e) {
            console.error('[ProfileGenerator] Gagal membuat kartu profil:', e);
            await smsg.reply(`Maaf, terjadi kesalahan saat membuat kartu profil: ${e.message}`);
        }
    }
}