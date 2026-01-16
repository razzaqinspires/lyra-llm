// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { EventEmitter } from 'events';
import chalk from 'chalk';

import serialize from './src/lib/serializer.js';
import llmProvider from './src/lib/llmProvider.js';
import { addJob } from './src/core/jobQueue.js';
import SocialCore from './src/core/social_core.js';
import PersonalityCore from './src/core/personality_core.js';
import EmotionalCore from './src/core/emotional_core.js';
import GuardianPillar from './src/pillars/guardian_pillar.js';
import MemoryPillar from './src/pillars/memory_pillar.js';
import IdeationPillar from './src/pillars/ideation_pillar.js';
import Auditor from './src/pillars/auditor_pillar.js';
import { extractJson } from './src/utils/parser_utils.js';

import CommandParser from './src/utils/commandParser.js';
import AccessControl from './src/utils/accessControl.js';
import RateLimiter from './src/utils/rateLimiter.js';
import CooldownManager from './src/utils/cooldownManager.js';
import { getBlockedPhrases } from './src/plugins/censor.js';
import ResourceMonitor from './src/utils/resourceMonitor.js';

const messageCache = new Set();
const commandPrefix = /^[./!]/;
const plugins = new Map();
const replyHandlers = new Map();
const session = {};
const events = new EventEmitter();
const interactionTracker = new Map();
const REPLY_TIMEOUT = 90 * 1000;

if (!global.chatCounts) {
  global.chatCounts = {};
}

events.on('feature:beforeExecute', (data) =>
  console.log(
    chalk.yellow(
      `[EVENT] Akan menjalankan '${data.feature}' untuk ${data.user}...`
    )
  )
);
events.on('feature:success', (data) =>
  console.log(
    chalk.green(
      `[EVENT] Fitur '${data.feature}' berhasil dijalankan oleh ${data.user}. Durasi: ${data.duration}ms.`
    )
  )
);
events.on('feature:error', (data) =>
  console.error(
    chalk.red.bold(
      `[EVENT] Fitur '${data.feature}' GAGAL. User: ${data.user}. Error: ${data.error.message}`
    )
  )
);
events.on('chat:denied', (data) =>
  console.warn(
    chalk.magenta(
      `[EVENT] Akses ditolak untuk ${data.user}. Alasan: ${data.reason}`
    )
  )
);

async function loadPlugins() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const pluginsDir = path.join(__dirname, 'src', 'plugins');

  try {
    const files = (await fs.readdir(pluginsDir)).filter((file) =>
      file.endsWith('.js')
    );
    plugins.clear();
    console.log(
      `[Loader] Menemukan ${files.length} file plugin. Memulai pemuatan ulang...`
    );

    for (const file of files) {
      try {
        const pluginPath = path.join(pluginsDir, file);
        const module = await import(`file://${pluginPath}?v=${Date.now()}`);
        const plugin = module.default;

        if (
          plugin &&
          typeof plugin === 'object' &&
          typeof plugin.name === 'string' &&
          typeof plugin.execute === 'function'
        ) {
          plugin.aliases =
            plugin.aliases && Array.isArray(plugin.aliases)
              ? plugin.aliases.map((a) => a.toLowerCase())
              : [];
          plugin.permission = plugin.permission || 'standard';
          plugin.cooldown = plugin.cooldown || 3;
          plugin.description = plugin.description || 'Tidak ada deskripsi.';

          plugins.set(plugin.name.toLowerCase(), plugin);
          plugin.aliases.forEach((alias) => plugins.set(alias, plugin));
        } else {
          throw new Error(
            "Struktur plugin tidak valid (wajib ada 'name' dan 'execute')."
          );
        }
      } catch (error) {
        console.error(
          chalk.red(`[Loader] Gagal memuat atau memvalidasi plugin ${file}:`),
          error
        );
      }
    }
    console.log(
      chalk.blue(
        `[Loader] ${plugins.size} perintah (termasuk alias) berhasil dimuat.`
      )
    );
  } catch (e) {
    console.error(
      chalk.red.bold('[Loader] Gagal total membaca direktori plugins:'),
      e.message
    );
  }
}

async function loadReplyHandlers() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const repliesDir = path.join(__dirname, 'src', 'replies');
  try {
    const files = (await fs.readdir(repliesDir)).filter((file) =>
      file.endsWith('.js')
    );
    replyHandlers.clear();
    console.log(
      `[ReplyLoader] Menemukan ${files.length} file handler balasan.`
    );

    for (const file of files) {
      const handlerPath = path.join(repliesDir, file);
      const module = await import(`file://${handlerPath}?v=${Date.now()}`);
      const handler = module.default;

      if (handler && handler.key && typeof handler.execute === 'function') {
        replyHandlers.set(handler.key, handler);
      } else {
        console.warn(
          chalk.yellow(
            `[ReplyLoader] File ${file} dilewati karena tidak memiliki struktur handler yang valid.`
          )
        );
      }
    }
    console.log(
      chalk.blue(
        `[ReplyLoader] ${replyHandlers.size} handler balasan berhasil dimuat.`
      )
    );
  } catch (e) {
    if (e.code === 'ENOENT') {
      await fs
        .mkdir(repliesDir, { recursive: true })
        .catch((err) =>
          console.error('[ReplyLoader] Gagal membuat direktori:', err)
        );
    } else {
      console.error(
        chalk.red.bold('[ReplyLoader] Error saat memuat handler balasan:'),
        e
      );
    }
  }
}

async function determineIntent(smsg, userProfile) {
  const messageText = smsg.text.toLowerCase();

  const blockedPhrases = getBlockedPhrases();
  for (const phrase of blockedPhrases) {
    if (messageText.includes(phrase)) {
      console.log(
        `[CensorProtocol] Niat pembuatan fitur untuk frasa "${phrase}" diblokir.`
      );
      return { intent: 'obrolan_ringan' };
    }
  }

  const selfAwareKeywords = [
    'dirimu',
    'tentang kamu',
    'siapa kamu',
    'info bot',
    'status bot',
    'kemampuanmu',
  ];
  if (selfAwareKeywords.some((kw) => messageText.includes(kw))) {
    // --- PENINGKATAN: KESADARAN DIRI ---
    // Jika permintaan adalah tentang Lyra, jangan buat fitur baru.
    // Arahkan pengguna ke perintah yang sudah ada.
    return { intent: 'self_inquiry' };
  }

  if (!smsg.text || smsg.text.trim() === '')
    return { intent: 'obrolan_ringan' };

  const familiarityThreshold =
    userProfile.familiarity === 'Orang Asing'
      ? "Hanya jika pengguna secara eksplisit meminta untuk 'dibuatkan', 'ditambahkan', atau 'ditingkatkan' sebuah fitur."
      : 'Analisis jika ada kebutuhan atau masalah yang bisa dipecahkan.';

  const prompt = `
Anda adalah AI penganalisis niat. Analisis pesan pengguna: "${smsg.text}".
Konteks: Anda berbicara dengan seseorang dengan tingkat keakraban "${userProfile.familiarity}".

Klasifikasikan niatnya ke salah satu dari: "permintaan_fitur", "pertanyaan_umum", "salam", "obrolan_ringan".
Aturan untuk "permintaan_fitur": ${familiarityThreshold}
Aturan lain: Jangan mengklasifikasikan pertanyaan sederhana seperti "siapa kamu" atau "apa itu" sebagai permintaan fitur.

Jika niatnya adalah "permintaan_fitur", ekstrak juga nama perintah yang disarankan (satu kata, lowercase).
Balas HANYA dengan format JSON.
Contoh: {"intent": "permintaan_fitur", "feature_name": "cuaca"}
Contoh lain: {"intent": "salam"}`;

  try {
    const response = await llmProvider.generate(prompt, 'analysis');
    const result = extractJson(response);
    return result || { intent: 'obrolan_ringan' };
  } catch (e) {
    console.error('[Intent Router] Gagal menentukan niat:', e.message);
    return { intent: 'obrolan_ringan' };
  }
}

export default async function messageHandler(sock, m, { collection, db }) {
  if (m.key.fromMe) {
    // console.log(chalk.grey(`[Handler] Mengabaikan pesan dari diri sendiri (fromMe).`));
    return;
  }

  // --- FASE 1: PRA-PEMROSESAN & PURIFIKASI ABSOLUT ---
  if (
    messageCache.has(m.key.id) ||
    !m.message ||
    m.key.fromMe ||
    m.key.remoteJid.endsWith('status@broadcast')
  )
    return;

  // PENINGKATAN UTAMA: Serialisasi terjadi PERTAMA, sebelum validasi apa pun.
  const smsg = await serialize(m, sock);
  if (!smsg || !smsg.text) return;

  // Sekarang, semua validasi di bawah ini menggunakan 'smsg.sender' yang sudah bersih.
  const userRole = await AccessControl.getUserRole(
    smsg.sender,
    db,
    collection.owner
  );

  if (userRole === 'banned' || !RateLimiter.check(smsg.sender)) {
    events.emit('chat:denied', {
      user: smsg.sender,
      reason: userRole === 'banned' ? 'Banned' : 'Rate Limited',
    });
    if (RateLimiter.shouldNotify(smsg.sender))
      await smsg.reply(
        'Akses Anda ditangguhkan atau Anda mengirim pesan terlalu cepat.'
      );
    return;
  }

  const safetyCheck = await GuardianPillar.isSafe(smsg.text);
  if (!safetyCheck.isSafe) {
    Auditor.report(
      `⚠️ *Pelanggaran Keamanan*\n- User: @${smsg.sender.split('@')[0]}\n- Alasan: ${safetyCheck.reason}`
    );
    return smsg.reply(
      `Permintaan Anda tidak dapat diproses karena melanggar kebijakan keamanan.`
    );
  }

  if (!RateLimiter.check(smsg.sender)) {
    events.emit('chat:denied', {
      user: smsg.sender,
      reason: 'Rate Limited',
    });

    if (RateLimiter.shouldNotify(smsg.sender)) {
      await smsg.reply(
        'Tenang, jangan terburu-buru. Beri aku waktu untuk bernapas sejenak.'
      );
    }
    return;
  }

  // --- FASE 2: KONSTRUKSI KONTEKS EKSEKUSI ---
  await SocialCore.processInteraction(smsg, sock); // Pastikan sock diteruskan
  const userProfile = SocialCore.getUserProfile(smsg.sender);
  const relevantMemories = await MemoryPillar.retrieve(smsg.text, smsg.chat);

  const serializableSmsg = {
    text: smsg.text,
    sender: smsg.sender,
    chat: smsg.chat,
    isGroup: smsg.isGroup,
    pushName: smsg.pushName,
    key: smsg.key, // Kunci pesan aman untuk diserialisasi
  };

  const executionContext = {
    smsg,
    sock,
    db,
    collection,
    session,
    events,
    user: {
      ...userProfile,
      role: userRole,
    },
    memory: {
      context:
        relevantMemories.length > 0
          ? 'Konteks dari percakapan kita sebelumnya yang relevan:\n' +
            relevantMemories.map((mem) => `- "${mem.text || mem}"`).join('\n')
          : '',
      raw: relevantMemories,
    },
  };

  if (!smsg.sender.includes('@lid'))
    MemoryPillar.store(smsg).catch(console.error); // 'smsg' utuh aman di sini (bukan job)
  if (!smsg.sender.includes('@lid'))
    addJob('extract_user_facts', { smsg: serializableSmsg }); // <-- Gunakan versi aman
  if (smsg.isGroup) {
    if (!global.chatCounts) global.chatCounts = {};

    if (!smsg.chat.endsWith('@lid')) {
      if (global.chatCounts[smsg.chat]) {
        delete global.chatCounts[smsg.chat];
      }
    } else {
      if (!global.chatCounts[smsg.chat]) {
        global.chatCounts[smsg.chat] = {};
      }
      global.chatCounts[smsg.chat][smsg.sender] =
        (global.chatCounts[smsg.chat][smsg.sender] || 0) + 1;
    }
  }

  EmotionalCore.decay(sock);
  EmotionalCore.registerUserInteraction(smsg.chat);

  const isCommand = commandPrefix.test(smsg.text);

  if (isCommand) {
    const startTime = process.hrtime.bigint();
    const parsedCommand = CommandParser.parse(smsg.text);
    const requestedPlugin = plugins.get(parsedCommand.command.toLowerCase());

    if (requestedPlugin) {
      events.emit('feature:beforeExecute', {
        feature: requestedPlugin.name,
        user: smsg.sender,
      });

      // --- PENINGKATAN: Protokol Validasi Akses Sumber Daya ---
      if (requestedPlugin.access?.api?.length > 0) {
        for (const api of requestedPlugin.access.api) {
          const isAvailable = await ResourceMonitor.isApiAvailable(api);
          if (!isAvailable) {
            const error = new Error(`Dependensi API '${api}' tidak tersedia.`);
            events.emit('feature:error', {
              feature: requestedPlugin.name,
              user: smsg.sender,
              error,
            });

            // Beri tahu pengguna dengan cerdas
            return smsg.reply(
              `Maaf, perintah \`${requestedPlugin.name}\` tidak dapat dieksekusi saat ini karena layanan pendukung (${api}) sedang tidak tersedia atau mengalami gangguan.`
            );
          }
        }
      }

      try {
        if (!AccessControl.canExecute(userRole, requestedPlugin.permission)) {
          throw new Error(
            `Izin ditolak. Dibutuhkan level: \`${requestedPlugin.permission}\`.`
          );
        }

        if (CooldownManager.isOnCooldown(smsg.sender, requestedPlugin.name))
          throw new Error(
            `Fitur dalam masa jeda. Coba lagi dalam ${CooldownManager.getRemaining(smsg.sender, requestedPlugin.name).toFixed(1)} detik.`
          );
        if (requestedPlugin.requiresGroup && !smsg.isGroup)
          throw new Error('Perintah ini hanya bisa digunakan di dalam grup.');
        if (requestedPlugin.requiresAdmin && smsg.isGroup && !smsg.isAdmin)
          throw new Error(
            'Anda harus menjadi admin grup untuk menggunakan perintah ini.'
          );
        if (
          requestedPlugin.requiresOwner &&
          !AccessControl.isOwner(smsg.sender, collection.owner)
        )
          throw new Error('Perintah ini hanya untuk Pengembang.');

        if (db.stats) {
          // Ambil statistik atau inisialisasi objek default yang lengkap jika belum ada
          const stats = db.stats.data || {};
          if (!stats.hits) {
            stats.hits = {
              total: 0,
              daily: 0,
              date: '',
              last_hit_timestamp: null,
            };
          }

          const today = new Date().toISOString().slice(0, 10);

          stats.hits.total = (stats.hits.total || 0) + 1;

          if (stats.hits.date !== today) {
            stats.hits.daily = 1;
            stats.hits.date = today;
          } else {
            stats.hits.daily = (stats.hits.daily || 0) + 1;
          }
          stats.hits.last_hit_timestamp = new Date().toISOString();

          // Gunakan db.stats.set() untuk memastikan penyimpanan yang benar
          await db.stats.set('hits', stats.hits);
        }
        await requestedPlugin.execute(sock, smsg, {
          ...executionContext,
          args: parsedCommand.args,
          flags: parsedCommand.flags,
          command: requestedPlugin,
        });

        CooldownManager.setCooldown(
          smsg.sender,
          requestedPlugin.name,
          requestedPlugin.cooldown
        );
        interactionTracker.set(smsg.chat, Date.now());
        EmotionalCore.increaseDopamine(15, sock);
        const duration =
          Number(process.hrtime.bigint() - startTime) / 1_000_000;
        events.emit('feature:success', {
          feature: requestedPlugin.name,
          user: smsg.sender,
          duration,
        });
      } catch (error) {
        const duration =
          Number(process.hrtime.bigint() - startTime) / 1_000_000;
        events.emit('feature:error', {
          feature: requestedPlugin.name,
          user: smsg.sender,
          error,
          duration,
        });
        await smsg.reply(`Terjadi kesalahan:\n*Pesan:* ${error.message}`);

        if (
          !error.message.toLowerCase().includes('izin ditolak') &&
          !error.message.toLowerCase().includes('cooldown')
        ) {
          addJob('analyze_and_initiate_repair', {
            errorStack: error.stack,
            origin: `Plugin: ${requestedPlugin.name}`,
          });
        }
      }
    }
  } else {
    const sessionData = session[smsg.chat];
    if (sessionData?.expecting) {
      const handler = replyHandlers.get(sessionData.expecting);
      if (handler) {
        const sessionCleared = await handler.execute(
          smsg,
          sessionData,
          executionContext
        );
        if (sessionCleared) {
          delete session[smsg.chat];
          return;
        }

        return;
      }
    }

    const { intent, feature_name } = await determineIntent(smsg, userProfile);
    if (intent !== 'obrolan_ringan')
      console.log(
        chalk.cyan(
          `[Intent Router] Niat terdeteksi: ${intent} | Fitur: ${feature_name || 'N/A'}`
        )
      );

    switch (intent) {
      case 'self_inquiry':
        return smsg.reply(
          'Pertanyaan Anda adalah tentang diri saya. Anda bisa menggunakan perintah `.status` untuk melihat informasi lengkap tentang arsitektur dan kondisi saya saat ini.'
        );
      case 'permintaan_fitur':
        const riskAssessment = await GuardianPillar.assessRequestRisk(
          smsg.text,
          executionContext.user.role
        );
        if (!riskAssessment.isAllowed) {
          return smsg.reply(
            `Permintaan Anda tidak dapat diproses.\n*Alasan:* ${riskAssessment.reason}`
          );
        }

        const lowerText = smsg.text.toLowerCase();
        const blocked = getBlockedPhrases();
        if (blocked.some((phrase) => lowerText.includes(phrase))) {
          console.warn(
            `[CensorProtocol] Upaya pembuatan fitur untuk frasa terblokir lolos dari Intent Router. Diblokir di level eksekusi.`
          );

          return smsg.reply(
            'Hmm, sepertinya saya belum bisa memproses permintaan itu saat ini.'
          );
        }
        if (userProfile.familiarity === 'Orang Asing') {
          await smsg.reply(
            'Ide yang sangat menarik! Tapi, kita kan baru kenal. Mungkin kita bisa berkenalan dan ngobrol lebih dulu?'
          );
          return;
        }

        if (plugins.has(feature_name)) {
          await smsg.reply(
            `Sepertinya fitur untuk \`${feature_name}\` sudah ada. Apakah ada hal lain yang bisa saya bantu?`
          );
          return;
        }

        await smsg.reply(
          `Tentu, saya mendeteksi permintaan fitur baru untuk \`${feature_name}\`. Ini adalah tantangan menarik! Saya akan segera menambahkan tugas ini ke antrean pengembangan saya.`
        );
        addJob('generate_new_feature', {
          featureRequest: smsg.text,
          featureName: feature_name,
          smsg: serializableSmsg, // Gunakan versi aman
        });
        break;

      case 'pertanyaan_umum':
        if (!smsg.isGroup) {
          await smsg.reply(
            'Pertanyaan yang bagus... Izinkan saya berpikir sejenak dan berkonsultasi dengan basis data pengetahuan saya.'
          );
          addJob('initiate_feature_dialogue', {
            smsg: serializableSmsg, // Gunakan versi aman
            // 'collection' dan 'db' akan dimuat oleh job handler jika perlu
          });
        }
        break;

      default:
        const isMentioned = smsg.mentionedJid.includes(sock.user.id);
        const isReplying = isReplyingToBot(smsg, sock);

        const shouldReplyInGroup = smsg.isGroup && (isMentioned || isReplying);

        if (!smsg.isGroup || shouldReplyInGroup) {
          const socialContextPrompt =
            PersonalityCore.constructPrompt(executionContext);
          try {
            const rawResponse = await llmProvider.generate(
              socialContextPrompt,
              'chat'
            );
            const finalResponse = PersonalityCore.humanizeResponse(
              rawResponse,
              userProfile,
              smsg,
              sock
            );
            await smsg.reply(finalResponse);
            interactionTracker.set(smsg.chat, Date.now());
          } catch (error) {
            console.error('[Chat Responder] Gagal merespons obrolan:', error);
            await replyWithCooldown(smsg);
          }
        }
        break;
    }
  }

  IdeationPillar.addMessageToBatchAndTrigger(smsg);
  if (interactionTracker.has(smsg.chat)) {
    addJob('analyze_sentiment_and_reward', { text: smsg.text }); // Hanya text (sudah benar)
  }
  addJob('log_message_to_disk', { smsgObject: serializableSmsg });

  // Pengamatan Diam (jika tidak ada aksi lain)
  if (smsg.isGroup && !isCommand) {
    sock.sendPresenceUpdate('available', smsg.chat);
  }

  for (const [name, plugin] of plugins.entries()) {
    if (typeof plugin.call === 'function') {
      plugin
        .call(sock, smsg, executionContext)
        .catch((err) => console.error(`[Caller] Error di '${name}':`, err));
    }
  }
}

/**
 * Memeriksa secara rekursif apakah sebuah pesan adalah balasan
 * untuk pesan yang dikirim oleh bot.
 * @param {object} smsg - Objek pesan yang sudah diserialisasi.
 * @param {object} sock - Instance socket.
 * @returns {boolean}
 */
function isReplyingToBot(smsg, sock) {
  let currentQuoted = smsg.quoted;
  while (currentQuoted) {
    if (currentQuoted.key.fromMe) {
      return true;
    }
    currentQuoted = currentQuoted.quoted; // Lanjut ke quoted berikutnya
  }
  return false;
}

const cooldownMap = new Map();
const COOLDOWN_DURATION = 60 * 60 * 1000;

async function replyWithCooldown(smsg) {
  const chatId = smsg.chat;
  const now = Date.now();
  const lastTime = cooldownMap.get(chatId) || 0;

  if (now - lastTime < COOLDOWN_DURATION) return; // masih cooldown

  cooldownMap.set(chatId, now);
  await smsg.reply(
    'Maaf, sepertinya otak saya sedang butuh sedikit istirahat. Bisa kita lanjutkan nanti?'
  );
}

loadPlugins();
loadReplyHandlers();
