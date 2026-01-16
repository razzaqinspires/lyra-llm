// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import { EventEmitter } from 'events';
import { DatabaseManager } from './DBManager.js';

export class HyperShardDBManager extends DatabaseManager {
  static DEFAULTS = {
    SHARD_DIMENSIONS: 256,
    CACHE_LIMIT: 10000,
    CACHE_EVICT_BATCH: 100,
    SHARD_COMPACT_SIZE_BYTES: 10 * 1024 * 1024,
    WRITE_RETRY: 3,
    WRITE_RETRY_BASE_MS: 50,
    INDEX_FILENAME: '.index.json',
    HMAC_ALGO: 'sha256',
    DRY_RUN: false,
  };

  #mutationStream;
  #quantumCache;
  #shardDirectory;
  #dbName;
  #options;
  #shardLocks;
  #shardIndices;
  #metrics;
  #running;
  #compactionTimer;
  #hmacSecret;
  #gracefulShutdownInProgress = false;

  constructor(dbName, maxSizeBytes, options = {}) {
    super(dbName, maxSizeBytes);

    this.#dbName = dbName;
    this.#options = {
      ...HyperShardDBManager.DEFAULTS,
      ...options,
    };

    this.SHARD_DIMENSIONS = this.#options.SHARD_DIMENSIONS;

    this.#shardDirectory = path.join(
      path.dirname(this.dbPath),
      dbName.replace(/\.jsonl$/i, '_shards')
    );

    this.#mutationStream = new EventEmitter();
    this.#metrics = {
      writes: 0,
      writesFailed: 0,
      reads: 0,
      cacheHits: 0,
      cacheMisses: 0,
      compactions: 0,
      lastError: null,
      writeLatencyMs: [],
    };

    this.#quantumCache = new Map();

    this.#shardLocks = new Map();
    this.#shardIndices = new Map();

    this.#hmacSecret =
      this.#options.hmacSecret || crypto.randomBytes(32).toString('hex');

    this.#running = true;

    fs.mkdir(this.#shardDirectory, {
      recursive: true,
    }).catch(() => {});

    this.#startMutationWorker();
    this.#startCompactionWorker();

    if (!this.#options.noAutoShutdownHook) this.#setupShutdownHook();
  }

  _calculateShardKey(jid) {
    if (!jid || typeof jid !== 'string')
      throw new Error('JID harus berupa string.');
    const hash = crypto.createHash('sha256').update(jid).digest('hex');
    const shardIndex =
      parseInt(hash.substring(0, 6), 16) % this.SHARD_DIMENSIONS;
    return `shard_${shardIndex.toString().padStart(4, '0')}.jsonl`;
  }

  _shardPathFor(shardKey) {
    return path.join(this.#shardDirectory, shardKey);
  }

  _indexPathFor(shardKey) {
    return path.join(
      this.#shardDirectory,
      `${shardKey}.${this.#options.INDEX_FILENAME}`
    );
  }

  _hmacFor(obj) {
    const h = crypto.createHmac(this.#options.HMAC_ALGO, this.#hmacSecret);
    h.update(JSON.stringify(obj));
    return h.digest('hex');
  }

  _nowIso() {
    return new Date().toISOString();
  }

  _log(level, ...args) {
    const ts = this._nowIso();

    console[level](`[HyperShardDB][${ts}]`, ...args);
  }

  #cacheTouch(jid, data) {
    const entry = this.#quantumCache.get(jid);
    const now = Date.now();
    if (entry) {
      entry.accessCount = (entry.accessCount || 0) + 1;
      entry.lastAccess = now;

      entry.weight =
        entry.accessCount / Math.max(1, (now - entry.createdAt) / 1000);
      entry.data = data ?? entry.data;
      this.#quantumCache.set(jid, entry);
      return entry;
    } else {
      const newEntry = {
        data,
        accessCount: 1,
        createdAt: now,
        lastAccess: now,
        weight: 1,
      };
      this.#quantumCache.set(jid, newEntry);
      return newEntry;
    }
  }

  #cacheEnsureLimit() {
    const limit = this.#options.CACHE_LIMIT;
    if (this.#quantumCache.size <= limit) return;

    const arr = Array.from(this.#quantumCache.entries()).map(([jid, e]) => ({
      jid,
      weight: e.weight || 0,
    }));
    arr.sort((a, b) => a.weight - b.weight);
    const toRemove = arr.slice(
      0,
      Math.min(this.#options.CACHE_EVICT_BATCH, arr.length)
    );
    for (const r of toRemove) {
      this.#quantumCache.delete(r.jid);
    }
    this._log(
      'info',
      `Cache evicted ${toRemove.length} entries (size now ${this.#quantumCache.size}).`
    );
  }

  async #enqueueShardWrite(shardKey, fn) {
    const prev = this.#shardLocks.get(shardKey) || Promise.resolve();
    let resolver;
    const next = new Promise((res) => {
      resolver = res;
    });
    this.#shardLocks.set(
      shardKey,
      prev.then(() => next)
    );

    try {
      const res = await fn();
      return res;
    } finally {
      resolver();

      const current = this.#shardLocks.get(shardKey);
      if (current === prev.then(() => next)) {
        this.#shardLocks.delete(shardKey);
      }
    }
  }

  #startMutationWorker() {
    this.#mutationStream.on('mutate', async (mutation) => {
      if (!this.#running) return;
      const shardKey = this._calculateShardKey(mutation.jid);
      const shardPath = this._shardPathFor(shardKey);

      if (!mutation.signature) mutation.signature = this._hmacFor(mutation);

      const writeOp = async () => {
        const start = Date.now();

        const line = JSON.stringify(mutation) + '\n';
        if (this.#options.DRY_RUN) {
          this.#metrics.writes += 1;
          this.#metrics.writeLatencyMs.push(Date.now() - start);
          return;
        }

        let attempt = 0;
        while (attempt < this.#options.WRITE_RETRY) {
          try {
            await fs.mkdir(this.#shardDirectory, { recursive: true });

            await fs.appendFile(shardPath, line, { encoding: 'utf8' });

            const index = this.#shardIndices.get(shardKey) || new Map();
            index.set(mutation.jid, {
              line: mutation,
              ts: Date.now(),
            });
            this.#shardIndices.set(shardKey, index);

            this.#cacheTouch(mutation.jid, mutation.data);
            this.#cacheEnsureLimit();

            this.#metrics.writes += 1;
            this.#metrics.writeLatencyMs.push(Date.now() - start);
            return;
          } catch (err) {
            attempt += 1;
            this.#metrics.writesFailed += 1;
            this.#metrics.lastError = String(err);
            this._log(
              'error',
              `Write attempt ${attempt} failed for ${shardPath}:`,
              err.message || err
            );

            await new Promise((res) =>
              setTimeout(
                res,
                this.#options.WRITE_RETRY_BASE_MS * Math.pow(2, attempt)
              )
            );
          }
        }
        throw new Error(
          `Gagal menulis mutasi ke shard ${shardPath} setelah ${this.#options.WRITE_RETRY} kali percobaan.`
        );
      };

      try {
        await this.#enqueueShardWrite(shardKey, writeOp);
      } catch (e) {
        this._log('error', 'Mutation worker write failed:', e);
      }
    });
  }

  async findUser(jid) {
    if (!jid) throw new Error('JID diperlukan untuk findUser.');
    this.#metrics.reads += 1;

    if (this.#quantumCache.has(jid)) {
      this.#metrics.cacheHits += 1;
      const entry = this.#cacheTouch(jid);

      setImmediate(() =>
        this.#predictAndEntangle({
          jid,
          ...entry.data,
        })
      );
      return entry.data;
    } else {
      this.#metrics.cacheMisses += 1;
    }

    const shardKey = this._calculateShardKey(jid);
    const shardPath = this._shardPathFor(shardKey);

    try {
      if (!this.#shardIndices.has(shardKey)) {
        await this.#buildIndexForShard(shardKey);
      }

      const index = this.#shardIndices.get(shardKey);
      if (index && index.has(jid)) {
        const idx = index.get(jid);
        if (idx && idx.line) {
          if (
            idx.line.type === 'DELETE' ||
            (idx.line.data && idx.line.data.isDeleted)
          ) {
            return null;
          }

          this.#cacheTouch(jid, idx.line.data);
          setImmediate(() =>
            this.#predictAndEntangle({
              jid,
              ...idx.line.data,
            })
          );
          return idx.line.data;
        }
      }

      const exists = await this.#fileExists(shardPath);
      if (!exists) return null;

      const content = await fs.readFile(shardPath, 'utf8');
      const lines = content.trim().split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        if (!lines[i]) continue;
        try {
          const mutation = JSON.parse(lines[i]);
          if (mutation.jid === jid) {
            const idx = this.#shardIndices.get(shardKey) || new Map();
            idx.set(jid, {
              line: mutation,
              ts: Date.now(),
            });
            this.#shardIndices.set(shardKey, idx);

            if (
              mutation.type === 'DELETE' ||
              (mutation.data && mutation.data.isDeleted)
            ) {
              return null;
            }
            this.#cacheTouch(jid, mutation.data);
            setImmediate(() =>
              this.#predictAndEntangle({
                jid,
                ...mutation.data,
              })
            );
            return mutation.data;
          }
        } catch (parseErr) {
          this._log(
            'warn',
            `Gagal parse baris saat mencari ${jid} di ${shardKey}:`,
            parseErr.message
          );
        }
      }

      return null;
    } catch (err) {
      this._log('error', `Gagal membaca shard ${shardPath}:`, err);
      return null;
    }
  }

  async registerUser(userData) {
    if (!userData || !userData.jid)
      throw new Error('Data pengguna harus memiliki JID.');

    if (
      userData.lastSeen &&
      userData.registeredAt &&
      new Date(userData.lastSeen) < new Date(userData.registeredAt)
    ) {
      this._log(
        'warn',
        `Anomali data: lastSeen sebelum registeredAt untuk ${userData.jid}. Koreksi otomatis.`
      );
      userData.lastSeen = userData.registeredAt;
    }

    const user = {
      ...userData,
      registeredAt: userData.registeredAt || this._nowIso(),
      lastSeen: this._nowIso(),
    };

    const mutation = {
      type: 'CREATE_OR_UPDATE',
      jid: user.jid,
      timestamp: this._nowIso(),
      data: user,
      signature: null,
    };

    this.#mutationStream.emit('mutate', mutation);

    this.#cacheTouch(user.jid, user);
    this.#cacheEnsureLimit();

    return user;
  }

  async updateUser(jid, patchData) {
    if (!jid) throw new Error('JID diperlukan untuk updateUser.');
    if (!patchData || typeof patchData !== 'object')
      throw new Error('patchData harus objek.');

    const mutation = {
      type: 'UPDATE',
      jid,
      timestamp: this._nowIso(),
      data: {
        ...patchData,
        lastSeen: this._nowIso(),
      },
      signature: null,
    };

    this.#mutationStream.emit('mutate', mutation);

    if (this.#quantumCache.has(jid)) {
      const entry = this.#quantumCache.get(jid);
      const newData = {
        ...(entry.data || {}),
        ...patchData,
        lastSeen: mutation.data.lastSeen,
      };
      this.#cacheTouch(jid, newData);
      return newData;
    }

    return await this.findUser(jid);
  }

  async deleteUser(jid) {
    if (!jid) throw new Error('JID diperlukan untuk deleteUser.');
    const mutation = {
      type: 'DELETE',
      jid,
      timestamp: this._nowIso(),
      data: {
        isDeleted: true,
        deletedAt: this._nowIso(),
      },
      signature: null,
    };

    this.#mutationStream.emit('mutate', mutation);

    this.#cacheTouch(jid, {
      isDeleted: true,
      deletedAt: mutation.data.deletedAt,
    });
    return true;
  }

  async #buildIndexForShard(shardKey) {
    const shardPath = this._shardPathFor(shardKey);
    try {
      const exists = await this.#fileExists(shardPath);
      if (!exists) {
        this.#shardIndices.set(shardKey, new Map());
        return;
      }

      const content = await fs.readFile(shardPath, 'utf8');
      const lines = content.trim().split('\n');
      const idx = new Map();
      for (const line of lines) {
        if (!line) continue;
        try {
          const mutation = JSON.parse(line);
          idx.set(mutation.jid, {
            line: mutation,
            ts: Date.now(),
          });
        } catch {}
      }
      this.#shardIndices.set(shardKey, idx);

      try {
        const indexPath = this._indexPathFor(shardKey);
        await fs.writeFile(
          indexPath,
          JSON.stringify(Array.from(idx.entries()), null, 2),
          'utf8'
        );
      } catch {}
    } catch (err) {
      this._log(
        'warn',
        `Gagal membangun index untuk shard ${shardKey}:`,
        err.message || err
      );
      this.#shardIndices.set(shardKey, new Map());
    }
  }

  async #compactShardIfNeeded(shardKey) {
    const shardPath = this._shardPathFor(shardKey);
    try {
      const stat = await fs.stat(shardPath);
      if (stat.size < this.#options.SHARD_COMPACT_SIZE_BYTES) return false;

      const content = await fs.readFile(shardPath, 'utf8');
      const lines = content.trim().split('\n');
      const lastMap = new Map();
      for (const raw of lines) {
        if (!raw) continue;
        try {
          const m = JSON.parse(raw);
          lastMap.set(m.jid, m);
        } catch {}
      }

      const tmpPath = `${shardPath}.compact.tmp`;
      const outLines = [];
      for (const [jid, mutation] of lastMap.entries()) {
        outLines.push(JSON.stringify(mutation));
      }

      await fs.writeFile(tmpPath, outLines.join('\n') + '\n', 'utf8');
      await fs.rename(tmpPath, shardPath);

      const idx = new Map();
      for (const [jid, mutation] of lastMap.entries()) {
        idx.set(jid, {
          line: mutation,
          ts: Date.now(),
        });
      }
      this.#shardIndices.set(shardKey, idx);

      this.#metrics.compactions += 1;
      this._log(
        'info',
        `Shard ${shardKey} dikompaksi (size ${stat.size} -> ${outLines.join('\n').length}).`
      );
      return true;
    } catch (err) {
      if (err.code !== 'ENOENT')
        this._log('error', `Gagal mengompaksi shard ${shardKey}:`, err);
      return false;
    }
  }

  #startCompactionWorker() {
    const intervalMs = this.#options.compactionIntervalMs || 60_000;
    this.#compactionTimer = setInterval(async () => {
      if (!this.#running) return;
      try {
        const entries = await fs.readdir(this.#shardDirectory).catch(() => []);
        const shardFiles = entries
          ? entries.filter((f) => f.endsWith('.jsonl'))
          : [];
        for (const file of shardFiles) {
          const shardKey = file;

          await this.#enqueueShardWrite(shardKey, async () => {
            await this.#compactShardIfNeeded(shardKey);
          });
        }
      } catch (e) {
        this._log('error', 'Compaction worker error:', e);
      }
    }, intervalMs);
    this._log('info', 'Compaction worker started (interval ms):', intervalMs);
  }

  #predictAndEntangle(user) {
    try {
      if (!user || !user.jid) return;

      const jidPrefix = user.jid.split('@')[0].substring(0, 3);
      const keys = Array.from(this.#quantumCache.keys()).filter((k) =>
        k.startsWith(jidPrefix)
      );
      for (const k of keys.slice(0, 3)) {
        const e = this.#quantumCache.get(k);
        if (e) {
          e.weight = (e.weight || 1) + 5;
          e.accessCount = (e.accessCount || 1) + 1;
          this.#quantumCache.set(k, e);
        }
      }

      this.#mutationStream.emit('entangle', {
        jid: user.jid,
        related: keys.slice(0, 3),
      });
    } catch (err) {
      this._log('warn', 'predictAndEntangle error:', err);
    }
  }

  async #fileExists(p) {
    try {
      await fs.access(p);
      return true;
    } catch {
      return false;
    }
  }

  getMetrics() {
    return {
      ...this.#metrics,
      cacheSize: this.#quantumCache.size,
      shardDir: this.#shardDirectory,
    };
  }

  async shutdown() {
    if (this.#gracefulShutdownInProgress) return;
    this.#gracefulShutdownInProgress = true;
    this._log('info', 'Graceful shutdown mulai...');
    this.#running = false;

    if (this.#compactionTimer) clearInterval(this.#compactionTimer);

    const locks = Array.from(this.#shardLocks.values());
    try {
      await Promise.allSettled(locks);
    } catch {}

    this._log('info', 'Shutdown selesai.');
  }

  #setupShutdownHook() {
    const onExit = async () => {
      try {
        await this.shutdown();
      } catch {}
    };
    process.once('SIGINT', onExit);
    process.once('SIGTERM', onExit);
  }
}
