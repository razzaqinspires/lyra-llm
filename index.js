// index.js (Versi Orkestrasi Final 5.4 - Definitif)

import 'dotenv/config';
import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
  delay,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import fs from 'fs/promises';
import path from 'path';
import { Worker } from 'worker_threads';
import chalk from 'chalk';
import qrcode from 'qrcode-terminal';

// --- Impor Komponen Inti (SEBELUM FUNGSI APAPUN) ---
import config from './src/database/config/config.js';
import { addJob } from './src/core/jobQueue.js';
import messageHandler from './handler.js';
import SocialCore from './src/core/social_core.js';
import PersonalityCore from './src/core/personality_core.js';
import Auditor from './src/pillars/auditor_pillar.js';
import { HyperShardDBManager } from './src/database/HyperShardDBManager.js';
import { DatabaseManager } from './src/database/DBManager.js';
import { resolveJid } from './src/utils/jidResolver.js';
import { setDB } from './database.js';
import WorkerPool from './src/core/workerPool.js'; // Impor untuk inisialisasi awal
import ApiKeyManager from './src/lib/apiKeyManager.js'; // Impor untuk inisialisasi awal

// --- State Global ---
let sock;
let db;
const logger = pino({ level: 'silent' });
let primarySystemsInitialized = false; // Flag inisialisasi sistem utama
let connectionState = 'closed'; // closed, connecting, open
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_DELAY = 10000;
let isPairingCodeRequested = false; // Flag baru untuk pairing

// --- Definisi Fungsi Helper & Inisialisasi ---

async function initializeDatabases() {
  console.log(
    chalk.blue('[Database] Menginisialisasi semua sistem database...')
  );
  if (db) {
    console.log(chalk.yellow('[Database] Sudah diinisialisasi, melewati.'));
    return db;
  }
  const usersDB = new HyperShardDBManager(
    'users.jsonl',
    1024 * 1024 * 500,
    config.hyperShardOptions
  );
  const metadataDB = new DatabaseManager('metadata.json');
  const contactsDB = new DatabaseManager('contacts.json');
  const statsDB = new DatabaseManager('system_stats.json');
  await Promise.all([
    usersDB.init(),
    metadataDB.init(),
    contactsDB.init(),
    statsDB.init(),
  ]);
  db = {
    users: usersDB,
    metadata: metadataDB,
    contacts: contactsDB,
    stats: statsDB,
  };
  setDB(db); // Set DB global
  console.log(
    chalk.green('[Database] Semua database berhasil diinisialisasi.')
  );
  return db;
}

async function startSentinelWorker() {
  console.log('[Sistem] Memulai Pekerja Sentinel Sumber Daya...');
  const workerPath = path.resolve('src/workers/resource_sentinel_worker.js');
  try {
    await fs.access(workerPath, fs.constants.R_OK);
    console.log(
      chalk.blue(`[Sistem] Path Sentinel Worker terverifikasi: ${workerPath}`)
    );
    const worker = new Worker(workerPath);
    worker.on('online', () =>
      console.log(chalk.green('[Sistem] Sentinel Worker online.'))
    );
    worker.on('error', (err) => {
      console.error(
        chalk.red.bold('[Sistem] Sentinel Worker mengalami error fatal:'),
        err
      );
      // Kirim notifikasi jika sock sudah siap
      if (sock && config.owner[0]) {
        sock
          .sendMessage(config.owner[0] + '@s.whatsapp.net', {
            text: `🚨 Peringatan Kritis: Resource Sentinel Worker mengalami error.\nError: ${err.message}`,
          })
          .catch((e) => console.error('Gagal kirim notif error sentinel:', e));
      }
    });
    worker.on('exit', (code) => {
      if (code !== 0) {
        console.error(
          chalk.red.bold(
            `[Sistem] Sentinel Worker berhenti (kode: ${code}). Mencoba restart...`
          )
        );
        // Kirim notifikasi jika sock sudah siap
        if (sock && config.owner[0]) {
          sock
            .sendMessage(config.owner[0] + '@s.whatsapp.net', {
              text: `🚨 Peringatan Kritis: Resource Sentinel Worker berhenti dengan kode ${code}. Mencoba restart.`,
            })
            .catch((e) => console.error('Gagal kirim notif exit sentinel:', e));
        }
        setTimeout(startSentinelWorker, 15000); // Coba restart setelah 15 detik
      } else {
        console.log(
          chalk.yellow('[Sistem] Sentinel Worker berhenti secara normal.')
        );
      }
    });
  } catch (error) {
    console.error(
      chalk.red.bold(`[Sistem] Gagal meluncurkan Sentinel Worker:`),
      error
    );
    console.error(chalk.red.bold(`[Sistem] Path yang dicoba: ${workerPath}`));
    // Tunda notifikasi hingga sock mungkin siap
    setTimeout(() => {
      if (sock && config.owner[0]) {
        sock
          .sendMessage(config.owner[0] + '@s.whatsapp.net', {
            text: `🚨 Peringatan Kritis: Gagal meluncurkan Resource Sentinel Worker.\nPastikan file ada.\nError: ${error.message}`,
          })
          .catch((e) =>
            console.error('Gagal kirim notif fail launch sentinel:', e)
          );
      }
    }, 10000); // Tunda notifikasi 10 detik
  }
}

async function initializePrimarySystems() {
  if (primarySystemsInitialized) return; // Gerbang absolut
  primarySystemsInitialized = true;
  console.log(chalk.magenta('[Sistem] Memulai Inisialisasi Primer...'));
  try {
    global.featureCreationStatus = {};
    db = await initializeDatabases();
    await PersonalityCore.loadPersonalityMatrix();
    await SocialCore.loadSocialDB(db.users);
    // WorkerPool & ApiKeyManager sudah diimpor -> diinisialisasi
    console.log(chalk.green('[Sistem] Inisialisasi Primer Selesai.'));
  } catch (error) {
    console.error(
      chalk.red.bold('[Sistem] Gagal total saat Inisialisasi Primer:'),
      error
    );
    process.exit(1);
  }
}

async function connectToWhatsApp() {
  if (connectionState !== 'closed') {
    console.log(
      chalk.yellow(
        `[Koneksi] Status saat ini ${connectionState}, permintaan koneksi baru diabaikan.`
      )
    );
    return;
  }
  connectionState = 'connecting';
  isPairingCodeRequested = false;
  console.log(chalk.blue('[Koneksi] Memulai koneksi ke WhatsApp...'));

  try {
    const { state: auth, saveCreds } = await useMultiFileAuthState(
      path.resolve('session')
    );
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(
      `Menggunakan Baileys v${version.join('.')}, Latest: ${isLatest}`
    );
    sock = makeWASocket({
      version,
      logger,
      auth,
      browser: Browsers.ubuntu('Safari'),
    });
    global.sock = sock;

    // --- Handler Event Baileys ---
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && config.createSession.qr.status) {
        console.log(chalk.blue('[Koneksi] Silakan pindai QR Code:'));
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'close') {
        const oldState = connectionState;
        connectionState = 'closed';
        const statusCode =
          lastDisconnect?.error instanceof Boom
            ? lastDisconnect.error.output.statusCode
            : 500;
        const fatalStatusCodes = [
          DisconnectReason.loggedOut,
          DisconnectReason.badSession,
          DisconnectReason.connectionReplaced,
          DisconnectReason.multideviceMismatch,
          401,
          403,
          440,
        ];
        const shouldReconnect =
          !fatalStatusCodes.includes(statusCode) &&
          reconnectAttempts < MAX_RECONNECT_ATTEMPTS;

        console.error(
          chalk.red(
            `[Koneksi] Terputus dari state '${oldState}': ${lastDisconnect?.error?.message || 'Unknown'} (Code: ${statusCode})`
          )
        );

        if (shouldReconnect) {
          reconnectAttempts++;
          console.log(
            chalk.yellow(
              `[Koneksi] Mencoba lagi (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS}) dalam ${RECONNECT_DELAY / 1000}s...`
            )
          );
          await delay(RECONNECT_DELAY);
          connectToWhatsApp();
        } else {
          console.error(
            chalk.red.bold(
              `[Koneksi] Gagal rekoneksi / Error fatal (Code: ${statusCode}). Proses berhenti.`
            )
          );
          if (fatalStatusCodes.includes(statusCode) && statusCode !== 408) {
            console.log(
              chalk.yellow('[Koneksi] Membersihkan sesi karena error fatal...')
            );
            await fs
              .rm(path.resolve('session'), { recursive: true, force: true })
              .catch((e) =>
                console.error('Gagal membersihkan folder sesi:', e)
              );
          }
          process.exit(1);
        }
      } else if (connection === 'open') {
        console.log(
          chalk.green('[Koneksi] Terhubung ke WhatsApp. Lyra AI Aktif.')
        );
        connectionState = 'open';
        reconnectAttempts = 0;

        // Inisialisasi komponen post-koneksi
        if (!primarySystemsInitialized) await initializePrimarySystems();
        Auditor.initialize(sock, config.DEVELOPER_WAR_ROOM_JID);
        startSentinelWorker();
        try {
          if (config.owner[0])
            await sock.sendMessage(config.owner[0] + '@s.whatsapp.net', {
              text: 'Lyra AI aktif! ✅',
            });
        } catch {}

        // Pairing code TIDAK dipanggil otomatis di sini
      }
    });

    // Handler event lain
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
            const newData = { ...existingData, ...updateData };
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
      // --- PENINGKATAN: Inisialisasi Defensif ---
      // Jika entri untuk grup ini belum ada, buatkan objek kosong
      if (!global.groupPresence[id]) {
        global.groupPresence[id] = {};
      }
      // --- AKHIR PENINGKATAN ---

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
          const groupData = { participants: [], left: [], ...groupDataFromDB };

          switch (action) {
            case 'add':
              resolvedParticipants.forEach((jid) => {
                if (groupData.left)
                  groupData.left = groupData.left.filter((lj) => lj !== jid);
                if (!groupData.participants.some((p) => p.id === jid))
                  groupData.participants.push({ id: jid, admin: null });
              });
              Auditor.report(
                `*Anggota Baru Terdeteksi* di grup \`${id}\`.\n- Jumlah: ${resolvedParticipants.length}`
              );
              break;
            case 'remove':
              resolvedParticipants.forEach((jid) => {
                if (!groupData.left) groupData.left = [];
                if (!groupData.left.includes(jid)) groupData.left.push(jid);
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

    // Handler pesan utama
    sock.ev.on('messages.upsert', (m) => {
      const msg = m.messages[0];
      if (msg && !msg.key.fromMe && db && primarySystemsInitialized) {
        messageHandler(sock, msg, { collection: config, db });
      } else if (!primarySystemsInitialized) {
        console.warn(
          '[Sistem] Pesan diterima sebelum sistem primer siap, mengabaikan...'
        );
      }
    });

    // --- Logika Pairing Code Lebih Sabar ---
    if (
      !sock.authState.creds.registered &&
      config.createSession.pairing.status &&
      config.createSession.pairing.number &&
      !isPairingCodeRequested
    ) {
      isPairingCodeRequested = true;
      console.log(
        chalk.blue(
          '[Pairing] Belum terdaftar. Menunggu koneksi stabil sebelum meminta kode...'
        )
      );
      await delay(10000); // Tunggu 10 detik
      if (connectionState === 'connecting' || connectionState === 'open') {
        console.log(chalk.blue('[Pairing] Meminta kode pairing...'));
        try {
          const code = await sock.requestPairingCode(
            config.createSession.pairing.number
          );
          console.info(
            chalk.green(
              `Kode Pairing Anda: ${code?.match(/.{1,4}/g)?.join('-') || 'Gagal meminta (null)'}`
            )
          );
        } catch (pairError) {
          console.error(
            chalk.red('[Pairing] Gagal meminta kode pairing:'),
            pairError.message
          );
          // Biarkan handler 'close' menangani jika gagal
        }
      } else {
        console.warn(
          chalk.yellow(
            '[Pairing] Koneksi terputus sebelum kode sempat diminta.'
          )
        );
        isPairingCodeRequested = false; // Reset flag
      }
    }
    // --- AKHIR PAIRING CODE ---
  } catch (error) {
    console.error(
      chalk.red.bold('[Koneksi] Gagal memulai koneksi awal:'),
      error
    );
    connectionState = 'closed';
    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      reconnectAttempts++;
      console.log(
        chalk.yellow(
          `[Koneksi] Mencoba lagi dalam ${RECONNECT_DELAY / 1000} detik...`
        )
      );
      await delay(RECONNECT_DELAY);
      connectToWhatsApp();
    } else {
      process.exit(1);
    }
  }
}

// --- Fungsi Utama (MAIN) ---
async function main() {
  console.log(
    chalk.magenta.bold('\n--- Urutan Inisialisasi Lyra AI Dimulai ---')
  );
  await initializePrimarySystems(); // Inisialisasi sistem primer SEKALI
  connectToWhatsApp(); // Mulai koneksi
  console.log(chalk.magenta.bold('--- Menunggu Koneksi WhatsApp... ---\n'));
}

// Di dalam index.js, di bagian bawah (Handler Pengecualian Global)

process.on('unhandledRejection', (reason, promise) => {
  console.error(
    chalk.red.bold('SISTEM IMUN: Unhandled Rejection at:'),
    promise,
    chalk.red.bold('reason:'),
    reason
  );
  const errorStack = reason instanceof Error ? reason.stack : String(reason);

  // --- PERBAIKAN ARSITEKTURAL UTAMA ---
  if (sock) {
    Auditor.reportWith(
      sock,
      `*SISTEM IMUN: Unhandled Rejection Terdeteksi*\n\n*Alasan:* ${String(reason).slice(0, 300)}...\n\nSistem akan mencoba menganalisis...`
    );
  }
  // Kirim HANYA data serializable ke job
  addJob('analyze_and_initiate_repair', {
    errorStack,
    origin: 'unhandledRejection',
  });
  // --- AKHIR PERBAIKAN ---
});

process.on('uncaughtException', (err, origin) => {
  console.error(
    chalk.red.bold(
      `SISTEM IMUN: Caught exception: ${err}\nException origin: ${origin}`
    )
  );
  const errorStack = err.stack;

  // --- PERBAIKAN ARSITEKTURAL UTAMA ---
  if (sock) {
    Auditor.reportWith(
      sock,
      `*SISTEM IMUN: Uncaught Exception Terdeteksi*\n\n*Asal:* ${origin}\n*Error:* ${err.message}\n\nSistem akan mencoba menganalisis...`
    );
  }
  // Kirim HANYA data serializable ke job
  addJob('analyze_and_initiate_repair', { errorStack, origin });
  // --- AKHIR PERBAIKAN ---
});
// Jalankan aplikasi utama
main();
