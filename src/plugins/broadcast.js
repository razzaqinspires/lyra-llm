// src/plugins/broadcast.js

import { delay } from '@whiskeysockets/baileys';

export default {
  name: 'broadcast',
  aliases: ['bc'],
  description:
    'Mengirim pesan ke semua grup, semua chat pribadi, atau keduanya.',
  category: 'owner',
  permission: 'owner',

  args: [
    {
      name: 'target',
      type: 'string',
      required: true,
      description: 'Target transmisi: --grup, --user, atau --all.',
    },
    {
      name: 'pesan',
      type: 'string',
      required: true,
      description: 'Pesan teks atau caption untuk gambar/video.',
    },
  ],
  access: { api: [], source: [] },

  async execute(sock, smsg, context) {
    const { args, flags, db } = context;
    const targetFlag = Object.keys(flags)[0];
    const messageText = args.join(' ');
    const quoted = smsg.quoted;

    if (!targetFlag || !['grup', 'user', 'all'].includes(targetFlag)) {
      return smsg.reply(
        '*Protokol Transmisi Global*\n\n' +
          'Gunakan:\n' +
          '`.bc --grup <pesan>`\n_(Kirim ke semua grup)_\n\n' +
          '`.bc --user <pesan>`\n_(Kirim ke semua chat pribadi)_\n\n' +
          '`.bc --all <pesan>`\n_(Kirim ke semua chat)_\n\n' +
          'Anda juga dapat me-reply sebuah gambar/video untuk mengirimkannya bersama pesan.'
      );
    }

    if (!messageText && !quoted) {
      return smsg.reply(
        'Anda harus menyediakan pesan teks atau me-reply sebuah media.'
      );
    }

    await smsg.react('📡');

    // --- Pengumpulan Target JID ---
    let targets = [];
    if (targetFlag === 'grup' || targetFlag === 'all') {
      const groups = await sock.groupFetchAllParticipating();
      targets.push(...Object.keys(groups));
    }
    if (targetFlag === 'user' || targetFlag === 'all') {
      const users = Object.keys(db.contacts.data || {});
      targets.push(...users.filter((jid) => jid.endsWith('@s.whatsapp.net')));
    }

    // Hilangkan duplikat dan JID bot itu sendiri
    const uniqueTargets = [...new Set(targets)].filter(
      (jid) => jid !== sock.user.id
    );
    const totalTargets = uniqueTargets.length;

    await smsg.reply(
      `Memulai transmisi ke *${totalTargets}* target... Proses ini akan memakan waktu.`
    );

    // --- Logika Pengiriman ---
    let successCount = 0;
    let failureCount = 0;
    const delayBetweenMessages = 1500; // Jeda 1.5 detik untuk menghindari ban

    for (const [index, jid] of uniqueTargets.entries()) {
      try {
        let messagePayload = {};
        if (
          quoted &&
          (quoted.mime.startsWith('image/') || quoted.mime.startsWith('video/'))
        ) {
          const media = await quoted.download();
          const mediaType = quoted.mime.startsWith('image/')
            ? 'image'
            : 'video';
          messagePayload[mediaType] = media;
          messagePayload.caption = messageText;
        } else {
          messagePayload = { text: messageText };
        }

        await sock.sendMessage(jid, messagePayload);
        successCount++;
        console.log(
          `[Broadcast] Berhasil mengirim ke ${jid} (${index + 1}/${totalTargets})`
        );
      } catch (error) {
        failureCount++;
        console.error(`[Broadcast] Gagal mengirim ke ${jid}:`, error.message);
      }

      // Terapkan jeda setelah setiap pengiriman
      await delay(delayBetweenMessages);
    }

    // --- Laporan Final ---
    let reportText = `*Transmisi Selesai*\n\n`;
    reportText += `✅ Berhasil Terkirim: *${successCount}*\n`;
    reportText += `❌ Gagal Terkirim: *${failureCount}*\n`;
    reportText += `🎯 Total Target: *${totalTargets}*`;

    await smsg.reply(reportText);
  },
};
