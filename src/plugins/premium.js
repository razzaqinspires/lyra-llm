// Formatted by Razzaq-Formatter ✨

import SocialCore from '../core/social_core.js';
import { db } from '../../database.js';

function parseDuration(durationStr) {
  if (!durationStr) return null;
  const match = durationStr.match(/^(\d+)([dhms])$/);
  if (!match) return null;

  const value = parseInt(match[1]);
  const unit = match[2];
  let multiplier = 0;

  if (unit === 'd') multiplier = 86400000;
  else if (unit === 'h') multiplier = 3600000;
  else if (unit === 'm') multiplier = 60000;
  else if (unit === 's') multiplier = 1000;

  return Date.now() + value * multiplier;
}

export default {
  name: 'premium',
  permission: 'owner',
  description: 'Mengelola pengguna premium.',

  async execute(sock, smsg, { args }) {
    const subCommand = args[0];
    const targetJid = smsg.quoted
      ? smsg.quoted.sender
      : (args[1] || '').replace(/[@\s]/g, '') + '@s.whatsapp.net';
    const durationStr = args[2];

    if (!targetJid || !targetJid.includes('@s.whatsapp.net')) {
      return smsg.reply(
        'Sebutkan target dengan me-reply pesan atau mengetik nomornya.'
      );
    }

    const userProfile = SocialCore.getUserProfile(targetJid);
    if (!userProfile) {
      return smsg.reply('Profil pengguna tidak ditemukan.');
    }

    switch (subCommand) {
      case '--add':
        const expires = parseDuration(durationStr);
        if (!expires) {
          return smsg.reply(
            'Format durasi salah. Contoh: 30d (hari), 24h (jam), 60m (menit).'
          );
        }
        userProfile.premium.status = true;
        userProfile.premium.expires = expires;
        userProfile.premium.tier = 'VIP';

        await db.users.set(targetJid, userProfile);
        await smsg.reply(
          `✅ Status premium untuk @${targetJid.split('@')[0]} telah diaktifkan.\nBerakhir pada: ${new Date(expires).toLocaleString('id-ID')}`
        );
        await sock.sendMessage(targetJid, {
          text: 'Selamat! Akun Anda telah ditingkatkan menjadi Premium.',
        });
        break;

      case '--del':
        userProfile.premium.status = false;
        userProfile.premium.expires = null;
        userProfile.premium.tier = null;

        await db.users.set(targetJid, userProfile);
        await smsg.reply(
          `Status premium untuk @${targetJid.split('@')[0]} telah dinonaktifkan.`
        );
        break;

      case '--list':
        const status = userProfile.premium.status ? 'Aktif' : 'Tidak Aktif';
        const expiry = userProfile.premium.expires
          ? new Date(userProfile.premium.expires).toLocaleString('id-ID')
          : 'N/A';
        return smsg.reply(
          `*Status Premium @${targetJid.split('@')[0]}*\n- Status: ${status}\n- Berakhir: ${expiry}`
        );

      default:
        return smsg.reply(
          'Gunakan: .premium < --add | --del | --list > <@target> [durasi]'
        );
    }
  },
};
