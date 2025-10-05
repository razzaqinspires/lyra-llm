// ./src/plugins/share.js
import SocialCore from '../core/social_core.js';

export default {
  name: 'share',
  description: 'Atur preferensi berbagi hasil workout.',
  permissions: { apply: ['private'] },

  async execute(sock, smsg) {
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const arg = smsg.text.split(' ')[1]?.toLowerCase();

    if (!arg) {
      const status = userProfile.profile.shareWorkout
        ? '✅ Aktif'
        : '❌ Nonaktif';
      return smsg.reply(
        `📢 *Preferensi Share Workout*\nStatus saat ini: *${status}*\nGunakan: \`.share on\` atau \`.share off\``
      );
    }
    if (arg === 'on') {
      userProfile.profile.shareWorkout = true;
      return smsg.reply('✅ Berbagi hasil workout diaktifkan.');
    }
    if (arg === 'off') {
      userProfile.profile.shareWorkout = false;
      return smsg.reply('❌ Berbagi hasil workout dimatikan.');
    }
  },
};
