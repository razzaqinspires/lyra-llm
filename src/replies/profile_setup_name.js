// Formatted by Razzaq-Formatter ✨

import SocialCore from '../core/social_core.js';
export default {
  key: 'profile_setup_name',
  async execute(smsg, sessionData, context) {
    const { session } = context;
    const fullName = smsg.text.trim();
    if (fullName.length < 3 || fullName.length > 50) {
      smsg.reply('Nama harus antara 3 hingga 50 karakter. Silakan coba lagi.');
      return false;
    }

    const profile = SocialCore.getUserProfile(smsg.sender);
    profile.profile.fullName = fullName;

    await smsg.reply(
      `Nama berhasil diatur: *${fullName}*.\n\nSekarang, masukkan tanggal lahir Anda dengan format *YYYY-MM-DD* (contoh: 1995-08-17).`,
    );

    session[smsg.chat].expecting = 'profile_setup_dob';
    return false;
  },
};
