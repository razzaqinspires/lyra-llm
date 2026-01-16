// Formatted by Razzaq-Formatter ✨

import { jidNormalizedUser } from '@whiskeysockets/baileys';
import AccessControl from '../utils/accessControl.js';

function isUserRegistered(userId) {
  const lastDigit = parseInt(userId.slice(-1));
  return !isNaN(lastDigit) && lastDigit % 2 !== 0;
}

function formatPermissions(perms) {
  if (!perms || !perms.apply || perms.apply.length === 0) {
    return 'Publik (Semua Pengguna)';
  }
  return perms.apply.flat().join(', ') || 'Tidak ada';
}

function formatAccess(access) {
  if (!access) return 'Tidak ada';
  const api = access.api?.join(', ') || 'Tidak ada';
  const source = access.source?.join(', ') || 'Tidak ada';
  return `API: ${api} | Source: ${source}`;
}

export default {
  name: 'groupinfo',
  aliases: ['infogc', 'grupinfo'],
  args: [],

  access: {
    api: [],
    source: [],
  },

  permissions: {
    apply: [],
    do: { text: null, image: null },
  },

  async execute(sock, smsg, { db, session, events, collection, command }) {
    if (!smsg.isGroup)
      return smsg.reply('Perintah ini hanya dapat digunakan di dalam grup.');

    try {
      await smsg.reply('🔍 Menganalisis informasi grup, mohon tunggu...');
      const metadata = await sock.groupMetadata(smsg.chat);
      const isOwner = AccessControl.isOwner(smsg.sender, collection.owner);

      let groupInfoText = `*Informasi Grup: ${metadata.subject}*\n\n`;
      groupInfoText += `*ID Grup:* \`${isOwner ? metadata.id : '[Hanya dapat dilihat oleh Owner]'}\`\n`;
      groupInfoText += `*Dibuat oleh:* @${metadata.owner.split('@')[0]}\n`;
      groupInfoText += `*Tanggal Dibuat:* ${new Date(metadata.creation * 1000).toLocaleDateString('id-ID')}\n`;

      if (metadata.desc) {
        if (metadata.desc.length > 100) {
          groupInfoText += `*Deskripsi:* ${metadata.desc.substring(0, 100)}...\n`;
          groupInfoText += `_(Balas pesan ini dengan "deskripsi" untuk melihat selengkapnya)_\n`;
          session[smsg.chat] = {
            expecting: 'groupinfo_description',
            description: metadata.desc,
          };
        } else {
          groupInfoText += `*Deskripsi:* ${metadata.desc}\n`;
        }
      } else {
        groupInfoText += `*Deskripsi:* Tidak ada deskripsi.\n`;
      }

      const totalMembers = metadata.participants.length;
      let registeredCount = 0;
      metadata.participants.forEach(
        (p) => isUserRegistered(p.id.split('@')[0]) && registeredCount++
      );

      groupInfoText += `\n*Total Anggota:* ${totalMembers}\n`;
      groupInfoText += `*Anggota Teregistrasi:* ${registeredCount} / ${totalMembers}\n`;
      groupInfoText += `*Anggota Keluar:* (Data tidak tersedia)\n`;

      const admins = metadata.participants
        .filter((p) => p.admin)
        .map((p) => `@${p.id.split('@')[0]}`);
      const superAdmin = admins.find(
        (admin) => admin === `@${metadata.owner.split('@')[0]}`
      );

      groupInfoText += `\n*Super Admin:* ${superAdmin || 'Tidak Ditemukan'}\n`;
      groupInfoText += `*Admin Lain:* ${admins.filter((admin) => admin !== superAdmin).join(', ') || 'Tidak ada'}\n`;

      const groupChatCounts = global.chatCounts[smsg.chat] || {};
      const sortedChatters = Object.entries(groupChatCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3);

      groupInfoText += `\n*🏆 Top 3 Pengguna Aktif:*\n`;
      if (sortedChatters.length > 0) {
        sortedChatters.forEach(([jid, count], index) => {
          groupInfoText += `${index + 1}. @${jid.split('@')[0]} (${count} pesan)\n`;
        });
      } else {
        groupInfoText += `Tidak ada data aktivitas.\n`;
      }
      groupInfoText += `\n*Pengguna Online:* (Data tidak tersedia)\n`;

      let metaInfoText = `\n*Meta-Informasi Perintah* ⚙️\n\n`;
      metaInfoText += `*Nama Perintah:* ${command.name}\n`;
      metaInfoText += `*Alias:* ${command.aliases.join(', ') || 'Tidak ada'}\n`;
      metaInfoText += `*Argumen yang Diharapkan:* ${command.args.join(', ') || 'Tidak ada'}\n`;
      metaInfoText += `*Izin Akses:* ${formatPermissions(command.permissions)}\n`;
      metaInfoText += `*Ketergantungan (Access):* ${formatAccess(command.access)}\n`;

      const finalText = groupInfoText + metaInfoText;

      const mentionedJids = [
        ...metadata.participants.filter((p) => p.admin).map((p) => p.id),
        ...sortedChatters.map(([jid]) => jid),
      ];

      await sock.sendMessage(smsg.chat, {
        text: finalText,
        mentions: mentionedJids,
      });
    } catch (e) {
      console.error('[GroupInfo] Error:', e);
      await smsg.reply(
        'Maaf, terjadi kesalahan saat mengambil informasi grup.'
      );
    }
  },
};
