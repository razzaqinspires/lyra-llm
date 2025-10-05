// ./src/plugins/game.js (Versi Superior)
import SocialCore from '../core/social_core.js';
import GamePillar from '../pillars/game_pillar.js';
import { addJob } from '../core/jobQueue.js';

export default {
  name: 'game',
  aliases: ['rpg', 'petualangan'],
  description: 'Memulai petualanganmu di dunia MMORPG Lyra.',

  async execute(sock, smsg, { session, args }) {
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    if (!userProfile.profile.isRegistered) {
      return smsg.reply(
        'Selamat datang, petualang! ⚔️\n\nKaraktermu belum terdaftar. Gunakan perintah `.profile` untuk memulai proses penciptaan karakter.'
      );
    }

    const subCommand = args[0]?.toLowerCase();
    switch (subCommand) {
      case 'status':
      case 'stats':
        await smsg.reply('Memuat kartu karakter RPG Anda...');
        addJob('generate_profile_card', {
          smsg,
          targetJid: smsg.sender,
          mode: 'rpg',
        }); // Mode RPG baru
        break;
      case 'explore':
      case 'jelajah':
        await GamePillar.explore(smsg, sock, session);
        break;
      default:
        const hubText = `Selamat datang kembali, ${userProfile.profile.name}!\n\nLokasi: *${gameData.locations[userProfile.game.location]?.name || 'Tidak Diketahui'}*\nHP: ${userProfile.game.hp}/${userProfile.game.max_hp}`;
        const buttons = [
          { id: '.game explore', text: 'Jelajahi' },
          { id: '.game status', text: 'Status' },
        ];
        await sock.sendMessage(
          smsg.chat,
          createButtonMessage(hubText, buttons, 'Apa yang ingin kamu lakukan?')
        );
        break;
    }
  },
};
