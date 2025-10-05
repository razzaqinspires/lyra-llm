// Formatted by Razzaq-Formatter ✨

import 'dotenv/config';

export default {
  createSession: {
    pairing: {
      status: true,
      number: process.env.PAIRING_NUMBER || '6283119966307',
    },
    qr: {
      status: false,
    },
  },
  owner: (process.env.OWNER_NUMBERS || '6288804074510,6283193905842')
    .split(',')
    .map((num) => num.trim().replace(/[^0-9]/g, '')),
  DEVELOPER_WAR_ROOM_JID: process.env.DEV_WAR_ROOM_JID || '',
  db: {
    hmacSecret:
      process.env.DB_HMAC_SECRET ||
      'LyraAI-SuperSecretKey-ChangeThisLater-2025',
  },
  hyperShardOptions: {
    SHARD_DIMENSIONS: 128,
    CACHE_LIMIT: 5000,
    SHARD_COMPACT_SIZE_BYTES: 5 * 1024 * 1024,
  },
  github: {
    enabled: process.env.GITHUB_TOKEN && process.env.GITHUB_REPO_URL,
    repoUrl: process.env.GITHUB_REPO_URL,
    token: process.env.GITHUB_TOKEN,
    branch: 'main',
    commit_message: 'Sinkronisasi Otomatis Memori & Kognisi Lyra AI',
  },
  immuneSystem: {
    // Set ke 'true' untuk mengizinkan AI memperbaiki dirinya sendiri tanpa meminta izin.
    // PERINGATAN: Berisiko tinggi, namun ini adalah otonomi sejati.
    autonomous_self_healing: true,
  },
  formatterType: 'code-watcher',
};
