// Formatted by Razzaq-Formatter ✨

import SocialCore from '../core/social_core.js';
import { getZodiacSign, getRaceFromZodiac } from '../utils/zodiac.js';
import { addJob } from '../core/jobQueue.js';
export default {
  key: 'profile_setup_dob',
  async execute(smsg, sessionData) {
    const dobText = smsg.text.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dobText)) {
      smsg.reply(
        'Format tanggal lahir salah. Gunakan *YYYY-MM-DD*. Contoh: 2001-12-31.'
      );
      return false;
    }

    const dob = new Date(dobText);
    if (isNaN(dob.getTime())) {
      smsg.reply('Tanggal tidak valid. Silakan periksa kembali.');
      return false;
    }

    const profile = SocialCore.getUserProfile(smsg.sender);
    profile.profile.dob = dobText;
    const [day, month] = [dob.getDate(), dob.getMonth() + 1];
    profile.profile.zodiac = getZodiacSign(day, month);
    profile.profile.race = getRaceFromZodiac(profile.profile.zodiac);
    profile.profile.isSetup = true;

    await smsg.reply(
      `✅ Tanggal lahir diatur!\nZodiak Anda: *${profile.profile.zodiac}*\nRas Anda: *${profile.profile.race}*\n\nProfil Anda telah selesai dibuat! Menghasilkan kartu profil...`
    );

    addJob('generate_profile_card', {
      smsg,
      firstTime: true,
    });

    return true;
  },
};
