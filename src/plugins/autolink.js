// Formatted by Razzaq-Formatter ✨

import { IgApiClient } from 'instagram-private-api';
import { readFile } from 'fs/promises';
import path from 'path';

const sessions = new Map();

export default {
  name: 'instagram',
  aliases: ['ig'],
  description: 'Mengunggah gambar atau video ke Instagram.',
  permission: 'owner',
  cooldown: 300,

  async execute(sock, smsg, { args, flags, command }) {
    const subCommand = args[0];

    switch (subCommand) {
      case 'login':
        const username = args[1];
        const password = args[2];
        if (!username || !password) {
          return smsg.reply('Penggunaan: .ig login <username> <password>');
        }

        await smsg.reply(`Mencoba login sebagai ${username}...`);
        try {
          const ig = new IgApiClient();
          ig.state.generateDevice(username);
          await ig.account.login(username, password);
          sessions.set(smsg.sender, ig);
          await smsg.reply('✅ Login Instagram berhasil! Sesi Anda aktif.');
        } catch (e) {
          await smsg.reply(`❌ Gagal login: ${e.message}`);
        }
        break;

      case 'post':
        const igClient = sessions.get(smsg.sender);
        if (!igClient) {
          return smsg.reply(
            'Anda belum login. Gunakan `.ig login` terlebih dahulu.'
          );
        }

        if (!smsg.quoted || !smsg.quoted.message) {
          return smsg.reply(
            'Balas sebuah gambar atau video yang ingin diunggah.'
          );
        }

        const mime = smsg.quoted.mime;
        if (!/image|video/.test(mime)) {
          return smsg.reply('Hanya bisa mengunggah gambar atau video.');
        }

        await smsg.reply('Mengunduh media dan mempersiapkan unggahan...');
        try {
          const buffer = await smsg.quoted.download();
          const caption = args.slice(1).join(' ') || '';

          let publishResult;
          if (mime.startsWith('image/')) {
            publishResult = await igClient.publish.photo({
              file: buffer,
              caption: caption,
            });
          } else if (mime.startsWith('video/')) {
            publishResult = await igClient.publish.video({
              video: buffer,
              caption: caption,
            });
          }

          await smsg.reply(
            `✅ Berhasil mengunggah media ke Instagram!\nURL: https://www.instagram.com/p/${publishResult.media.code}/`
          );
        } catch (e) {
          console.error('[Instagram Plugin] Gagal mengunggah:', e);
          await smsg.reply(`❌ Gagal mengunggah: ${e.message}`);
        }
        break;

      default:
        return smsg.reply(
          'Perintah Instagram tidak valid. Gunakan:\n- .ig login <user> <pass>\n- .ig post <caption (balas media)>'
        );
    }
  },
};
