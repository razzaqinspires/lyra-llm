// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import tar from 'tar-stream';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class DatabaseManager {
  #cache = new Map();
  #writeQueue = Promise.resolve();
  #hmacSecret = 'default-secret-change-it-in-config';
  #maxSizeBytes;

  constructor(dbName, maxSizeBytes = 50 * 1024 * 1024) {
    this.dbPath = path.join(__dirname, dbName);
    this.archivePath = path.join(__dirname, 'archive');
    this.#maxSizeBytes = maxSizeBytes;
    this.data = {};
    this.initPromise = this.init();
  }

  async init() {
    await fs.mkdir(this.archivePath, {
      recursive: true,
    });
    try {
      const fileContent = await fs.readFile(this.dbPath, 'utf-8');
      const parsedData = JSON.parse(fileContent);

      const signature = parsedData.__metadata?.signature;
      delete parsedData.__metadata;
      const expectedSignature = this._sign(parsedData);

      if (signature !== expectedSignature) {
        console.warn(
          `[DBManager] PERINGATAN: Tanda tangan HMAC tidak cocok untuk ${path.basename(this.dbPath)}. Data mungkin korup!`
        );
      }

      this.data = parsedData;
      console.log(
        `[DBManager] Database ${path.basename(this.dbPath)} berhasil dimuat.`
      );
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log(
          `[DBManager] File ${path.basename(this.dbPath)} tidak ditemukan, akan dibuat baru.`
        );
        await this.save();
      } else {
        console.error(`[DBManager] Gagal memuat ${this.dbPath}:`, error);
      }
    }
  }

  _sign(data) {
    const hmac = crypto.createHmac('sha256', this.#hmacSecret);
    hmac.update(JSON.stringify(data));
    return hmac.digest('hex');
  }

  async save() {
    this.#writeQueue = this.#writeQueue
      .then(async () => {
        const tempPath = `${this.dbPath}.${Date.now()}.tmp`;
        try {
          const contentToSave = {
            __metadata: {
              timestamp: new Date().toISOString(),
              signature: this._sign(this.data),
            },
            ...this.data,
          };
          await fs.writeFile(tempPath, JSON.stringify(contentToSave, null, 2));
          await fs.rename(tempPath, this.dbPath);
        } catch (error) {
          console.error('[DBManager] Gagal melakukan penulisan aman:', error);
          await fs.unlink(tempPath).catch(() => {});
        }
      })
      .catch((err) =>
        console.error('[DBManager] Error dalam antrean penulisan:', err)
      );
    return this.#writeQueue;
  }

  async _checkAndArchive() {
    try {
      const stats = await fs.stat(this.dbPath);
      if (stats.size > this.#maxSizeBytes) {
        console.log(
          `[DBManager] Ukuran ${path.basename(this.dbPath)} (${(stats.size / 1024 / 1024).toFixed(2)} MB) melebihi batas. Memulai pengarsipan...`
        );
        await this._archive();
      }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.error(
          '[DBManager] Gagal memeriksa ukuran file untuk arsip:',
          error
        );
      }
    }
  }

  async _archive() {
    await this.initPromise;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archiveFileName = `${path.basename(this.dbPath, '.json')}-${timestamp}.tar.gz`;
    const archiveFilePath = path.join(this.archivePath, archiveFileName);

    const pack = tar.pack();
    const gzip = zlib.createGzip({ level: 9 });
    const dest = fsSync.createWriteStream(archiveFilePath);

    pack.entry({ name: path.basename(this.dbPath) }, JSON.stringify(this.data));
    pack.finalize();

    await new Promise((resolve, reject) => {
      pack.pipe(gzip).pipe(dest).on('finish', resolve).on('error', reject);
    });

    console.log(`[DBManager] Berhasil mengarsipkan ke ${archiveFileName}`);
    this.data = {};
    this.#cache.clear();
    await this.save();
  }

  async _searchArchives(key) {
    const archives = (await fs.readdir(this.archivePath).catch(() => []))
      .filter(
        (f) =>
          f.endsWith('.tar.gz') &&
          f.startsWith(path.basename(this.dbPath, '.json'))
      )
      .sort()
      .reverse();

    for (const archive of archives) {
      try {
        const archiveFilePath = path.join(this.archivePath, archive);
        let found = null;
        const extract = tar.extract();

        extract.on('entry', (header, stream, next) => {
          let content = '';
          stream.on('data', (chunk) => (content += chunk.toString()));
          stream.on('end', () => {
            try {
              const archiveData = JSON.parse(content);
              if (archiveData[key]) {
                found = archiveData[key];
              }
            } catch (e) {}
            next();
          });
          stream.resume();
        });

        await new Promise((resolve, reject) => {
          fsSync
            .createReadStream(archiveFilePath)
            .pipe(zlib.createGunzip())
            .pipe(extract)
            .on('finish', resolve)
            .on('error', reject);
        });

        if (found) {
          console.log(
            `[DBManager] Menemukan kunci '${key}' di dalam arsip ${archive}`
          );
          return found;
        }
      } catch (e) {
        console.error(`[DBManager] Gagal membaca arsip ${archive}:`, e);
      }
    }
    return null;
  }

  async get(key) {
    await this.initPromise;
    if (this.#cache.has(key)) return this.#cache.get(key);

    let value = this.data[key];
    if (value) {
      this.#cache.set(key, value);
      return value;
    }

    value = await this._searchArchives(key);
    if (value) {
      this.#cache.set(key, value);
    }
    return value;
  }

  async set(key, value) {
    await this.initPromise;
    this.data[key] = value;
    this.#cache.set(key, value);
    await this.save();
    await this._checkAndArchive();
  }

  async updateGroupMetadata(groupId, update) {
    await this.initPromise;
    const currentData = (await this.get(groupId)) || {};
    const newData = { ...currentData, ...update };
    delete newData.participants;
    await this.set(groupId, newData);
  }

  async handleParticipantUpdate(groupId, participants, action) {
    await this.initPromise;
    const groupData = (await this.get(groupId)) || {
      participants: [],
      left: [],
    };
    if (!groupData.participants) groupData.participants = [];
    if (!groupData.left) groupData.left = [];

    for (const jid of participants) {
      switch (action) {
        case 'add':
          groupData.left = groupData.left.filter((leftJid) => leftJid !== jid);
          if (!groupData.participants.some((p) => p.id === jid)) {
            groupData.participants.push({
              id: jid,
              admin: null,
            });
          }
          break;
        case 'remove':
          if (!groupData.left.includes(jid)) {
            groupData.left.push(jid);
          }
          groupData.participants = groupData.participants.filter(
            (p) => p.id !== jid
          );
          break;
        case 'promote': {
          const member = groupData.participants.find((p) => p.id === jid);
          if (member) member.admin = 'admin';
          break;
        }
        case 'demote': {
          const member = groupData.participants.find((p) => p.id === jid);
          if (member) member.admin = null;
          break;
        }
      }
    }
    await this.set(groupId, groupData);
  }
}
