// Formatted by Razzaq-Formatter ✨

import { exec } from 'child_process';
import util from 'util';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const execAsync = util.promisify(exec);
const BACKUP_DIR = path.join(process.cwd(), 'backups');

async function ensureBackupDir() {
  try {
    await fs.access(BACKUP_DIR);
  } catch {
    await fs.mkdir(BACKUP_DIR);
  }
}

async function getBackupList() {
  await ensureBackupDir();
  const files = await fs.readdir(BACKUP_DIR);
  return files
    .filter((file) => file.endsWith('.zip'))
    .sort((a, b) => b.localeCompare(a));
}

export default {
  name: 'backup',
  permission: 'owner',
  description: 'Membuat dan mengelola cadangan sistem Lyra AI.',

  async execute(sock, smsg, { args, flags }) {
    const subCommand = args[0]?.toLowerCase() || 'create';

    try {
      await ensureBackupDir();

      switch (subCommand) {
        case 'create':
          const backupType = flags.codeonly
            ? 'code'
            : flags.dataonly
              ? 'data'
              : 'full';

          await smsg.reply(
            `Memulai Protokol Pelestarian Eksistensi...\nJenis Cadangan: *${backupType.toUpperCase()}*\nMohon tunggu, proses ini mungkin memakan waktu.`
          );

          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const randomSuffix = crypto.randomBytes(3).toString('hex');
          const zipFileName = `lyra-backup-${backupType}-${timestamp}-${randomSuffix}.zip`;
          const zipFilePath = path.join(BACKUP_DIR, zipFileName);

          const filesToInclude = [
            'package.json',
            'package-lock.json',
            'index.js',
            'handler.js',
            'Modelfile',
            '.env',
            '.razzaqrc',
            '*.py',
          ];
          const dirsToInclude = ['src'];

          let command;
          switch (backupType) {
            case 'code':
              command = `zip -r ${zipFilePath} ${filesToInclude.join(' ')} ${dirsToInclude.join(' ')} -x "*src/database/data/*" "backups/*" "node_modules/*" "session/*" "*.tmp"`;
              break;
            case 'data':
              command = `zip -r ${zipFilePath} src/database .env -x "backups/*" "node_modules/*" "session/*" "*.tmp"`;
              break;
            case 'full':
            default:
              command = `zip -r ${zipFilePath} . -x "backups/*" "node_modules/*" "session/*" "*.tmp" ".git/*"`;
              break;
          }

          const { stdout, stderr } = await execAsync(command);
          if (stderr) {
            console.error(`[Backup] STDERR: ${stderr}`);
          }

          const stats = await fs.stat(zipFilePath);
          const fileSize = (stats.size / (1024 * 1024)).toFixed(2);

          return smsg.reply(
            `✅ Pelestarian Eksistensi Berhasil.\n\n*File:* \`${zipFileName}\`\n*Ukuran:* ${fileSize} MB\n\nAnda dapat mengambilnya dengan perintah:\n\`.backup send ${zipFileName}\``
          );

        case 'list':
          const backups = await getBackupList();
          if (backups.length === 0) {
            return smsg.reply(
              'Arsip Pelestarian kosong. Tidak ada cadangan yang ditemukan.'
            );
          }
          const listText = backups
            .map((file, i) => `${i + 1}. \`${file}\``)
            .join('\n');
          return smsg.reply('*Arsip Pelestarian Eksistensi:*\n\n' + listText);

        case 'send':
          const fileToSend = args.slice(1).join(' ');
          if (!fileToSend)
            return smsg.reply(
              'Sebutkan nama file cadangan yang ingin dikirim.'
            );

          if (fileToSend.includes('/') || fileToSend.includes('..')) {
            return smsg.reply('Nama file tidak valid.');
          }

          const filePathToSend = path.join(BACKUP_DIR, fileToSend);
          try {
            await fs.access(filePathToSend);
            await smsg.reply(`Mengirim artefak \`${fileToSend}\`...`);
            return sock.sendMessage(smsg.sender, {
              document: {
                stream: fs.createReadStream(filePathToSend),
              },
              fileName: fileToSend,
              mimetype: 'application/zip',
            });
          } catch {
            return smsg.reply(
              `Artefak \`${fileToSend}\` tidak ditemukan di arsip.`
            );
          }

        case 'delete':
          const fileToDelete = args.slice(1).join(' ');
          if (!fileToDelete)
            return smsg.reply(
              'Sebutkan nama file cadangan yang ingin dihapus.'
            );

          if (fileToDelete.includes('/') || fileToDelete.includes('..')) {
            return smsg.reply('Nama file tidak valid.');
          }

          const filePathToDelete = path.join(BACKUP_DIR, fileToDelete);
          try {
            await fs.access(filePathToDelete);
            await fs.unlink(filePathToDelete);
            return smsg.reply(
              `✅ Artefak \`${fileToDelete}\` telah berhasil dihapus dari arsip.`
            );
          } catch {
            return smsg.reply(
              `Artefak \`${fileToDelete}\` tidak ditemukan di arsip.`
            );
          }

        default:
          return smsg.reply(
            'Sub-perintah tidak dikenali. Gunakan: `create`, `list`, `send`, `delete`.'
          );
      }
    } catch (error) {
      console.error('[BackupProtocol] Kegagalan Kritis:', error);
      return smsg.reply(
        `❌ Protokol Pelestarian Gagal.\n*Pesan:* ${error.message}`
      );
    }
  },
};
