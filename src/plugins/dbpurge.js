// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import path from 'path';

export default {
  name: 'dbpurge',
  description: 'Membersihkan entri @lid yang tidak valid dari database.',
  permission: 'owner',

  async execute(sock, smsg, { db, args }) {
    const target = args[0]?.toLowerCase() || 'all';
    const validTargets = ['users', 'metadata', 'contacts', 'all'];

    if (!validTargets.includes(target)) {
      return smsg.reply(
        `Target tidak valid. Gunakan: ${validTargets.join(', ')}.`
      );
    }

    await smsg.reply(
      `⚠️ *PERINGATAN!* Operasi ini akan memodifikasi file database secara langsung.\nPastikan Anda telah membuat cadangan.\n\nMemulai purifikasi untuk target: *${target}*...`
    );

    const stats = {
      users: 0,
      metadata: 0,
      contacts: 0,
    };

    if (target === 'users' || target === 'all') {
      try {
        await smsg.reply(
          'Memproses database pengguna (HyperShard)... Ini mungkin memakan waktu.'
        );
        // --- KOREKSI PATH ---
        const shardsDir = path.join(
          process.cwd(),
          'src',
          'database',
          'users_shards'
        );
        const shardFiles = await fs.readdir(shardsDir);

        for (const file of shardFiles.filter((f) => f.endsWith('.jsonl'))) {
          const filePath = path.join(shardsDir, file);
          const content = await fs.readFile(filePath, 'utf-8');
          const lines = content.split('\n').filter(Boolean);
          const cleanLines = lines.filter((line) => {
            try {
              const data = JSON.parse(line);
              return data.jid && !data.jid.includes('@lid');
            } catch {
              return false;
            }
          });

          stats.users += lines.length - cleanLines.length;
          await fs.writeFile(filePath, cleanLines.join('\n') + '\n', 'utf-8');
        }
        await smsg.reply(
          `Pembersihan database pengguna selesai. Ditemukan dan dihapus: ${stats.users} entri @lid.`
        );
      } catch (e) {
        await smsg.reply(`Gagal membersihkan database pengguna: ${e.message}`);
      }
    }

    if (target === 'metadata' || target === 'all') {
      try {
        await smsg.reply('Memproses database metadata grup...');
        const metadataPath = db.metadata.dbPath;
        const metadata = db.metadata.data;
        let changed = false;

        for (const groupId in metadata) {
          const group = metadata[groupId];
          if (group.participants && Array.isArray(group.participants)) {
            const originalCount = group.participants.length;
            group.participants = group.participants.filter(
              (p) => p.id && !p.id.includes('@lid')
            );
            const removedCount = originalCount - group.participants.length;
            if (removedCount > 0) {
              stats.metadata += removedCount;
              changed = true;
            }
          }
        }

        if (changed) {
          await db.metadata.save();
        }
        await smsg.reply(
          `Pembersihan database metadata selesai. Ditemukan dan dihapus: ${stats.metadata} partisipan @lid.`
        );
      } catch (e) {
        await smsg.reply(`Gagal membersihkan database metadata: ${e.message}`);
      }
    }

    if (target === 'contacts' || target === 'all') {
      try {
        await smsg.reply('Memproses database kontak...');
        const contactsPath = db.contacts.dbPath;
        const contacts = db.contacts.data;
        const originalCount = Object.keys(contacts).length;
        const cleanContacts = {};

        for (const jid in contacts) {
          if (!jid.includes('@lid')) {
            cleanContacts[jid] = contacts[jid];
          }
        }

        stats.contacts = originalCount - Object.keys(cleanContacts).length;
        db.contacts.data = cleanContacts;
        await db.contacts.save();

        await smsg.reply(
          `Pembersihan database kontak selesai. Ditemukan dan dihapus: ${stats.contacts} entri @lid.`
        );
      } catch (e) {
        await smsg.reply(`Gagal membersihkan database kontak: ${e.message}`);
      }
    }

    await smsg.reply(
      `*Purifikasi Selesai.*\nTotal entri @lid yang dihapus:\n- Pengguna: ${stats.users}\n- Partisipan Grup: ${stats.metadata}\n- Kontak: ${stats.contacts}\n\nDisarankan untuk me-restart bot.`
    );
  },
};
