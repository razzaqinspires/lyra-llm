// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import path from 'path';

const ENV_PATH = path.join(process.cwd(), '.env');

async function readEnvFile() {
  try {
    return await fs.readFile(ENV_PATH, 'utf-8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      await fs.writeFile(ENV_PATH, '', 'utf-8');
      return '';
    }
    throw error;
  }
}

async function writeEnvFile(content) {
  await fs.writeFile(ENV_PATH, content, 'utf-8');
}

function getKeysForService(service, envContent) {
  const envKey = `${service.toUpperCase()}_API_KEYS`;
  const regex = new RegExp(`^${envKey}=(.*)`, 'm');
  const match = envContent.match(regex);

  if (!match || !match[1]) {
    return [];
  }
  return match[1]
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

function updateKeysInEnv(service, newKeys, envContent) {
  const envKey = `${service.toUpperCase()}_API_KEYS`;
  const newLine = `${envKey}=${newKeys.join(',')}`;
  const regex = new RegExp(`^${envKey}=.*`, 'm');

  if (envContent.match(regex)) {
    return envContent.replace(regex, newLine);
  } else {
    return envContent + `\n${newLine}`;
  }
}

export default {
  name: 'keymaster',
  aliases: ['km', 'key'],
  description: 'Mengelola matriks kunci API secara dinamis melalui file .env.',
  permission: 'owner',
  cooldown: 2,

  async execute(sock, smsg, { args }) {
    const subCommand = args[0]?.toLowerCase();
    const service = args[1]?.toLowerCase();
    const value = args[2];

    const validServices = ['groq', 'openai', 'gemini'];

    if (!subCommand || !['list', 'push', 'delete'].includes(subCommand)) {
      return smsg.reply(
        'Matrix Command tidak valid.\n\n*Penggunaan:*\n' +
          '`.km list <service>`\n' +
          '`.km push <service> <api_key>`\n' +
          '`.km delete <service> <nomor_baris>`'
      );
    }

    if (!service || !validServices.includes(service)) {
      return smsg.reply(
        `Service tidak valid. Pilih dari: ${validServices.join(', ')}.`
      );
    }

    try {
      const envContent = await readEnvFile();
      const currentKeys = getKeysForService(service, envContent);

      switch (subCommand) {
        case 'list':
          if (currentKeys.length === 0) {
            return smsg.reply(
              `Tidak ada kunci API yang ditemukan untuk *${service}* di file .env.`
            );
          }
          const keyList = currentKeys
            .map((key, index) => `${index + 1}. ...${key.slice(-6)}`)
            .join('\n');
          return smsg.reply(
            `*Daftar Kunci API untuk [${service.toUpperCase()}]*:\n\n${keyList}`
          );

        case 'push':
          if (!value) {
            return smsg.reply(
              'Anda harus menyediakan kunci API untuk ditambahkan.'
            );
          }
          if (currentKeys.includes(value)) {
            return smsg.reply('Kunci API tersebut sudah ada di dalam matriks.');
          }

          const newKeysPush = [...currentKeys, value];
          const updatedContentPush = updateKeysInEnv(
            service,
            newKeysPush,
            envContent
          );
          await writeEnvFile(updatedContentPush);

          return smsg.reply(
            `✅ Kunci API untuk *${service}* berhasil ditambahkan. *Restart bot diperlukan* untuk menerapkan perubahan.`
          );

        case 'delete':
          const lineNum = parseInt(value, 10);
          if (isNaN(lineNum) || lineNum <= 0 || lineNum > currentKeys.length) {
            return smsg.reply(
              `Nomor baris tidak valid. Gunakan '.km list ${service}' untuk melihat nomor yang benar.`
            );
          }

          const keyToDelete = currentKeys[lineNum - 1];
          const newKeysDelete = currentKeys.filter(
            (_, index) => index !== lineNum - 1
          );
          const updatedContentDelete = updateKeysInEnv(
            service,
            newKeysDelete,
            envContent
          );
          await writeEnvFile(updatedContentDelete);

          return smsg.reply(
            `✅ Kunci API (...${keyToDelete.slice(-6)}) untuk *${service}* telah dihapus. *Restart bot diperlukan* untuk menerapkan perubahan.`
          );
      }
    } catch (error) {
      console.error('[KeyMaster] Terjadi kesalahan fatal:', error);
      return smsg.reply(
        `Terjadi kesalahan sistem saat memanipulasi Matriks Kunci. Periksa log konsol.`
      );
    }
  },
};
