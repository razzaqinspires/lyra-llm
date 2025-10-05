// Formatted by Razzaq-Formatter ✨

import 'dotenv/config';
import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import path from 'path';
import { Worker } from 'worker_threads';

import chalk from 'chalk';
import qrcode from 'qrcode-terminal';
import { glob } from 'glob';
import { formatFile } from 'razzaq-pretty';
import CodeWatcher from './src/core/code_watcher.js';

import config from './src/database/config/config.js';

import messageHandler from './handler.js';
import { addJob } from './src/core/jobQueue.js';
import SocialCore from './src/core/social_core.js';
import PersonalityCore from './src/core/personality_core.js';
import Auditor from './src/pillars/auditor_pillar.js';

import { HyperShardDBManager } from './src/database/HyperShardDBManager.js';
import { DatabaseManager } from './src/database/DBManager.js';
import { resolveJid } from './src/utils/jidResolver.js';
import { setDB } from './database.js';

let sock;

let db;
const logger = pino({ level: 'silent' });

if (!global.groupPresence) global.groupPresence = {};

const safeRun = async (label, fn) => {
  try {
    return await fn();
  } catch (err) {
    console.error(chalk.red.bold(`[safeRun:${label}] Gagal total:`), err);

    process.exit(1);
  }
};

function startSentinelWorker() {
  try {
    console.log('[Sistem] Memulai Pekerja Sentinel Sumber Daya...');
    // --- PERBAIKAN DEFINITIF: Gunakan path.resolve untuk keandalan absolut ---
    const workerPath = path.resolve('src/workers/resource_sentinel_worker.js');
    new Worker(workerPath);
  } catch (e) {
    console.error(
      chalk.red.bold(`[Sistem] Gagal total meluncurkan Sentinel Worker:`),
      e
    );
    // Secara opsional, beri tahu owner
    if (sock && config.owner[0]) {
      sock.sendMessage(config.owner[0] + '@s.whatsapp.net', {
        text: `🚨 Peringatan Kritis: Gagal meluncurkan Resource Sentinel Worker.\nError: ${e.message}`,
      });
    }
  }
}

async function initializeDatabases() {
  console.log('[Database] Menginisialisasi semua sistem database...');
  const usersDB = new HyperShardDBManager(
    'users.jsonl',
    1024 * 1024 * 500,
    config.hyperShardOptions
  );
  const metadataDB = new DatabaseManager('metadata.json');
  const contactsDB = new DatabaseManager('contacts.json');
  const statsDB = new DatabaseManager('system_stats.json');

  await Promise.all([
    usersDB.init(), // Hapus 'config' jika tidak diperlukan
    metadataDB.init(),
    contactsDB.init(),
    statsDB.init(), // Inisialisasi DB baru
  ]);

  // Tambahkan statsDB ke objek db global
  db = {
    users: usersDB,
    metadata: metadataDB,
    contacts: contactsDB,
    stats: statsDB,
  };
  setDB(db);
  return db;
}

async function connectToWhatsApp() {
  const { state: auth, saveCreds } = await useMultiFileAuthState(
    path.resolve('session')
  );
  const { version, isLatest } = await fetchLatestBaileysVersion();
  console.log(`Menggunakan Baileys v${version.join('.')}, Latest: ${isLatest}`);

  sock = makeWASocket({
    version,
    logger,
    auth,
    browser: Browsers.ubuntu('Safari'),
  });

  global.sock = sock;

  if (
    !sock.authState.creds.registered &&
    !config.createSession.qr.status &&
    config.createSession.pairing.status
  ) {
    if (config.createSession.pairing.number) {
      await new Promise((r) => setTimeout(r, 1500));
      const code = await sock.requestPairingCode(
        config.createSession.pairing.number
      );
      console.info(
        chalk.green(`Kode Pairing Anda: ${code.match(/.{1,4}/g).join('-')}`)
      );
    }
  }

  sock.ev.on('contacts.update', async (updates) => {
    console.log(`[Event] Menerima update untuk ${updates.length} kontak.`);
    for (const contact of updates) {
      if (contact.id) {
        try {
          const existingData = (await db.contacts.get(contact.id)) || {};

          const updateData = {};
          if (contact.name) updateData.name = contact.name;
          if (contact.notify) updateData.notify = contact.notify;
          if (contact.imgUrl) updateData.imgUrl = contact.imgUrl;

          const newData = {
            ...existingData,
            ...updateData,
          };

          await db.contacts.set(contact.id, newData);
        } catch (e) {
          console.error(
            `[Event:contacts.update] Gagal memproses kontak ${contact.id}:`,
            e
          );
        }
      }
    }
  });

  sock.ev.on('presence.update', ({ id, presences }) => {
    if (!global.groupPresence[id]) {
      global.groupPresence[id] = {};
    }
    for (const jid in presences) {
      global.groupPresence[id][jid] = presences[jid].lastKnownPresence;
    }
  });

  sock.ev.on('groups.update', async (updates) => {
    for (const update of updates) {
      if (update.id) {
        console.log(`[Event] Metadata grup ${update.id} diperbarui.`);
        await db.metadata.updateGroupMetadata(update.id, update);
      }
    }
  });

  sock.ev.on(
    'group-participants.update',
    async ({ id, participants, action }) => {
      try {
        console.log(
          chalk.cyan(
            `[Event:Participants] Aksi '${action}' terdeteksi di grup ${id} untuk ${participants.length} anggota.`
          )
        );

        const resolvedParticipants = await Promise.all(
          participants.map((jid) => resolveJid(jid, sock, id))
        );

        const groupDataFromDB = await db.metadata.get(id);
        const groupData = {
          participants: [],
          left: [],
          ...groupDataFromDB,
        };

        switch (action) {
          case 'add':
            resolvedParticipants.forEach((jid) => {
              if (groupData.left) {
                groupData.left = groupData.left.filter(
                  (leftJid) => leftJid !== jid
                );
              }
              if (!groupData.participants.some((p) => p.id === jid)) {
                groupData.participants.push({
                  id: jid,
                  admin: null,
                });
              }
            });
            Auditor.report(
              `*Anggota Baru Terdeteksi* di grup \`${id}\`.\n- Jumlah: ${resolvedParticipants.length}`
            );
            break;

          case 'remove':
            resolvedParticipants.forEach((jid) => {
              if (!groupData.left) groupData.left = [];
              if (!groupData.left.includes(jid)) {
                groupData.left.push(jid);
              }
              groupData.participants = groupData.participants.filter(
                (p) => p.id !== jid
              );
            });
            Auditor.report(
              `*Anggota Keluar/Dikeluarkan* dari grup \`${id}\`.\n- Jumlah: ${resolvedParticipants.length}`
            );
            break;

          case 'promote':
            resolvedParticipants.forEach((jid) => {
              const member = groupData.participants.find((p) => p.id === jid);
              if (member) member.admin = 'admin';
            });
            Auditor.report(
              `*Promosi Admin* di grup \`${id}\`.\n- Anggota: @${resolvedParticipants[0].split('@')[0]}`
            );
            break;

          case 'demote':
            resolvedParticipants.forEach((jid) => {
              const member = groupData.participants.find((p) => p.id === jid);
              if (member) member.admin = null;
            });
            Auditor.report(
              `*Penurunan Admin* di grup \`${id}\`.\n- Anggota: @${resolvedParticipants[0].split('@')[0]}`
            );
            break;
        }

        await db.metadata.set(id, groupData);
        console.log(
          chalk.green(
            `[Event:Participants] Database metadata untuk grup ${id} berhasil diperbarui.`
          )
        );
      } catch (e) {
        console.error(
          `[Event:group-participants.update] Gagal memproses update untuk grup ${id}:`,
          e
        );
      }
    }
  );

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr && config.createSession.qr.status) {
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'close') {
      const shouldReconnect =
        (lastDisconnect.error instanceof Boom)?.output?.statusCode !==
        DisconnectReason.loggedOut;
      console.log(
        'Koneksi terputus karena ',
        lastDisconnect.error,
        ', mencoba menghubungkan kembali: ',
        shouldReconnect
      );
      if (shouldReconnect) {
        connectToWhatsApp();
      }
    } else if (connection === 'open') {
      console.log(
        chalk.green('Koneksi WhatsApp berhasil dibuka. Lyra AI aktif.')
      );
      await sock.sendMessage(config.owner[0] + '@s.whatsapp.net', {
        text: 'Lyra AI berhasil terhubung dan aktif! ✅',
      });
      initializeBackendSystems();
    }
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('messages.upsert', (m) => {
    const msg = m.messages[0];
    if (msg && !msg.key.fromMe) {
      messageHandler(sock, msg, {
        collection: config,
        db,
      });
    }
  });
}

function initializeBackendSystems() {
  console.log('[Sistem] Menginisialisasi pilar dan sistem latar belakang...');
  Auditor.initialize(sock, config.DEVELOPER_WAR_ROOM_JID);
  console.log('[Sistem] Semua pilar kini beroperasi dalam mode event-driven.');
}

async function main() {
  try {
    startSentinelWorker();
    global.featureCreationStatus = {};
    db = await safeRun('Inisialisasi Database', initializeDatabases);

    PersonalityCore.loadPersonalityMatrix();
    SocialCore.loadSocialDB(db.users);

    if (config.formatterType === 'code-watcher') {
      CodeWatcher.initialize();
    } else if (config.formatterType === 'razzaq-pretty') {
      executeTotalFormatting();
    }

    schedulePeriodicJobs();
    connectToWhatsApp();
  } catch (error) {
    console.error(chalk.red('❌ Self-formatting failed:'), error);
  }
}

async function executeTotalFormatting() {
  console.log('[START] Memulai protokol pemformatan total...');

  const pattern = './**/*.js';
  const options = {
    nodir: true,
    dot: true,

    ignore: [
      'node_modules/**',
      'dist/**',
      'build/**',
      '.git/**',
      '.razzaqcache/**',
      'session/**',
      'src/database/data/**',
      '*.json',
      '*.jsonl',
      '*.log',
      '*.py',
      'Modelfile',
      '.env',
      '.razzaqrc',
    ],
  };

  const files = await glob(pattern, options);
  console.log(`[ANALYSIS] ${files.length} file terdeteksi untuk diproses.`);

  let successCount = 0;
  let errorCount = 0;

  for (const file of files) {
    const filePath = path.resolve(file);
    try {
      const result = await formatFile(filePath, {
        write: true,
      });
      if (result.status === 'formatted') {
        console.log(`[FORMATTED] ${path.relative(process.cwd(), filePath)}`);
      }
      successCount++;
    } catch (err) {
      console.error(`[ERROR] Gagal memproses ${filePath}: ${err.message}`);
      errorCount++;
    }
  }

  console.log('\n--- [ EXECUTION SUMMARY ] ---');
  console.log(`  - Berhasil Diproses: ${successCount}`);
  console.log(`  - Gagal: ${errorCount}`);
  console.log('-----------------------------\n');
  console.log('[END] Protokol pemformatan total selesai.');
}

process.on('unhandledRejection', (reason, promise) => {
  console.error(
    chalk.red.bold('SISTEM IMUN: Unhandled Rejection at:'),
    promise,
    chalk.red.bold('reason:'),
    reason
  );
  const errorStack = reason instanceof Error ? reason.stack : String(reason);

  if (sock) {
    addJob('initiate_self_repair', {
      errorStack,
      origin: 'unhandledRejection',
      sock,
    });
  }
});

process.on('uncaughtException', (err, origin) => {
  console.error(
    chalk.red.bold(
      `SISTEM IMUN: Caught exception: ${err}\nException origin: ${origin}`
    )
  );

  if (sock) {
    addJob('initiate_self_repair', {
      errorStack: err.stack,
      origin,
      sock,
    });
  }
});

main();

/**
 * Menjadwalkan tugas-tugas yang perlu berjalan secara periodik berdasarkan waktu.
 * Bertindak sebagai Master Scheduler yang efisien.
 */
function schedulePeriodicJobs() {
  console.log('[Sistem] Penjadwal Tugas Periodik (Master Scheduler) aktif.');

  // Jalankan satu 'pemeriksa' setiap jam.
  const hourlyCheckInterval = 60 * 60 * 1000;
  setInterval(() => {
    // Dapatkan jam saat ini dalam zona waktu Asia/Jakarta.
    const currentHour = parseInt(
      new Date().toLocaleString('en-US', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        hour12: false,
      })
    );

    console.log(
      `[Scheduler] Pemeriksaan per jam... Jam saat ini: ${currentHour}:00 WIB.`
    );

    // --- DAFTAR TUGAS HARIAN ---

    // Setiap hari jam 1 pagi: Buat rencana latihan mingguan baru jika diperlukan.
    if (currentHour === 1) {
      console.log(
        '[Scheduler] Waktunya tugas malam: Merencanakan jadwal latihan mingguan.'
      );
      addJob('plan_weekly_workouts', {});
    }

    // Setiap hari jam 5 pagi: Kirim pengingat latihan pagi.
    if (currentHour === 5) {
      console.log(
        '[Scheduler] Waktunya tugas pagi: Mengirim pengingat latihan.'
      );
      addJob('send_morning_reminders', { type: 'workout', sock });
    }

    // Setiap hari jam 6 pagi: Kirim pengingat belajar harian.
    if (currentHour === 6) {
      console.log(
        '[Scheduler] Waktunya tugas pagi: Mengirim pengingat belajar.'
      );
      addJob('send_morning_reminders', { type: 'learning', sock });
    }

    // Tambahkan tugas terjadwal lainnya di sini...
    // Contoh: Setiap 6 jam, jalankan sinkronisasi GitHub
    if (currentHour % 6 === 0) {
      addJob('sync_brain', {});
    }
  }, hourlyCheckInterval);

  // Konfirmasi bahwa sistem emosional dan ideasi tidak lagi berbasis waktu.
  console.log(
    '[Sistem] Inti Emosional dan Pilar Ideasi kini sepenuhnya berbasis peristiwa.'
  );
}

// Di dalam file index.js

// Pastikan 'path' dan 'Worker' diimpor di atas

// ...
