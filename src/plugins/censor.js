// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import path from 'path';

const CENSOR_DB_PATH = path.join(
  process.cwd(),
  'src',
  'database',
  'data',
  'censor_matrix.json'
);
let blockedPhrases = [];

async function loadCensorMatrix() {
  try {
    const data = await fs.readFile(CENSOR_DB_PATH, 'utf-8');
    blockedPhrases = JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      await saveCensorMatrix();
    }
  }
}

async function saveCensorMatrix() {
  await fs.writeFile(CENSOR_DB_PATH, JSON.stringify(blockedPhrases, null, 2));
}

loadCensorMatrix();

export default {
  name: 'censor',
  permission: 'owner',
  description: 'Mengelola sensor dan kontrol atas fitur yang dibuat AI.',

  async execute(sock, smsg, { args }) {
    const subCommand = args[0]?.toLowerCase();
    const type = args[1]?.toLowerCase();
    const value = args.slice(2).join(' ').toLowerCase();

    if (
      !subCommand ||
      !['delete', 'block', 'unblock', 'list'].includes(subCommand)
    ) {
      return smsg.reply(
        '*Protokol Sensor Kognitif (v2.0)*\n\n' +
          'Gunakan:\n' +
          '`.censor delete plugin <nama_fitur>`\n' +
          '`.censor block phrase <frasa_pemicu>`\n' +
          '`.censor unblock phrase <frasa_yang_diblokir>`\n' +
          '`.censor list`'
      );
    }

    switch (subCommand) {
      case 'delete':
        if (type !== 'plugin' || !value)
          return smsg.reply('Penggunaan: `.censor delete plugin <nama_fitur>`');

        const pluginPath = path.join(
          process.cwd(),
          'src',
          'plugins',
          `${value}.js`
        );
        try {
          await fs.access(pluginPath);
          await fs.unlink(pluginPath);
          return smsg.reply(
            `✅ Amputasi Fungsional Berhasil.\nPlugin \`${value}.js\` telah dihapus secara permanen.`
          );
        } catch {
          return smsg.reply(
            `Gagal melakukan amputasi. Plugin \`${value}.js\` tidak ditemukan.`
          );
        }

      case 'block':
        if (type !== 'phrase' || !value)
          return smsg.reply(
            'Penggunaan: `.censor block phrase <frasa_pemicu>`'
          );
        if (blockedPhrases.includes(value)) {
          return smsg.reply(`Frasa "${value}" sudah ada dalam matriks sensor.`);
        }
        blockedPhrases.push(value);
        await saveCensorMatrix();
        return smsg.reply(
          `✅ Blokade Pemicu Aktif.\nFrasa "${value}" tidak akan lagi memicu kreasi fitur.`
        );

      case 'unblock':
        if (type !== 'phrase' || !value)
          return smsg.reply(
            'Penggunaan: `.censor unblock phrase <frasa_yang_diblokir>`'
          );
        const index = blockedPhrases.indexOf(value);
        if (index === -1) {
          return smsg.reply(
            `Frasa "${value}" tidak ditemukan dalam matriks sensor.`
          );
        }
        blockedPhrases.splice(index, 1);
        await saveCensorMatrix();
        return smsg.reply(
          `✅ Blokade Pemicu Dilepaskan.\nFrasa "${value}" kini dapat memicu kreasi fitur lagi.`
        );

      case 'list':
        if (blockedPhrases.length === 0) {
          return smsg.reply(
            'Matriks sensor kosong. Tidak ada frasa yang diblokir.'
          );
        }
        const list = blockedPhrases
          .map((p, i) => `${i + 1}. \`${p}\``)
          .join('\n');
        return smsg.reply('*Matriks Sensor Aktif:*\n\n' + list);

      default:
        return smsg.reply('Sub-perintah tidak dikenali.');
    }
  },
};

export const getBlockedPhrases = () => blockedPhrases;
