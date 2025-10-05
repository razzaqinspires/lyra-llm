// Formatted by Razzaq-Formatter ✨

import 'dotenv/config';

class ApiKeyManager {
  constructor() {
    this.keys = {
      groq: this._parseEnvKeys(process.env.GROQ_API_KEYS),
      openai: this._parseEnvKeys(process.env.OPENAI_API_KEYS),
      gemini: this._parseEnvKeys(process.env.GEMINI_API_KEYS),
    };

    this.currentIndex = {
      groq: 0,
      openai: 0,
      gemini: 0,
    };

    this.activeKeys = {
      groq: null,
      openai: null,
      gemini: null,
    };
    this.deadKeys = new Set();
    this._initializeActiveKeys();
    console.log('[KeyManager] Arsitektur Sticky Session Aktif.');
  }

  _parseEnvKeys(envVar) {
    if (!envVar) return [];
    return envVar
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean);
  }

  /**
   * Menginisialisasi atau merotasi kunci aktif untuk sebuah layanan.
   */
  _rotateToNextKey(service) {
    if (!this.keys[service] || this.keys[service].length === 0) {
      this.activeKeys[service] = null;
      return null;
    }

    const availableKeys = this.keys[service].filter(
      (k) => !this.deadKeys.has(k)
    );
    if (availableKeys.length === 0) {
      console.error(
        `[KeyManager] KRITIS: Semua kunci untuk '${service}' nonaktif.`
      );
      this.activeKeys[service] = null;
      return null;
    }

    // Rotasi sederhana pada kunci yang tersedia
    const currentIndex = this.keys[service].indexOf(this.activeKeys[service]);
    const nextIndex = (currentIndex + 1) % this.keys[service].length;

    // Cari kunci valid berikutnya dari posisi rotasi
    for (let i = 0; i < this.keys[service].length; i++) {
      const potentialKey =
        this.keys[service][(nextIndex + i) % this.keys[service].length];
      if (!this.deadKeys.has(potentialKey)) {
        this.activeKeys[service] = potentialKey;
        return potentialKey;
      }
    }

    this.activeKeys[service] = null;
    return null;
  }

  _initializeActiveKeys() {
    for (const service in this.activeKeys) {
      this._rotateToNextKey(service);
    }
  }

  /**
   * Mendapatkan kunci yang sedang aktif tanpa merotasinya.
   */
  getActiveKey(service) {
    if (!this.activeKeys[service]) {
      // Mungkin semua kunci mati dan sudah direset, coba rotasi lagi
      return this._rotateToNextKey(service);
    }
    return this.activeKeys[service];
  }

  /**
   * Melaporkan kunci yang error, menonaktifkannya, dan secara otomatis merotasi ke kunci berikutnya.
   */
  getKey(service) {
    if (!this.keys[service] || this.keys[service].length === 0) {
      console.warn(
        `[KeyManager] Tidak ada kunci untuk layanan '${service}' di file .env.`
      );
      return null;
    }

    const totalKeys = this.keys[service].length;
    let attempts = 0;

    while (attempts < totalKeys) {
      const key = this.keys[service][this.currentIndex[service]];
      this.currentIndex[service] = (this.currentIndex[service] + 1) % totalKeys;

      if (!this.deadKeys.has(key)) {
        return key;
      }
      attempts++;
    }

    console.error(
      `[KeyManager] KRITIS: Semua kunci untuk '${service}' sedang nonaktif.`
    );
    return null;
  }

  reportKeyError(key) {
    if (!key) return;
    console.warn(`[KeyManager] Menonaktifkan kunci: ...${key.slice(-4)}`);
    this.deadKeys.add(key);

    // Temukan layanan mana yang memiliki kunci ini dan rotasi
    for (const service in this.keys) {
      if (this.keys[service].includes(key)) {
        this._rotateToNextKey(service);
        break;
      }
    }

    setTimeout(
      () => {
        this.deadKeys.delete(key);
        console.log(
          `[KeyManager] Mengaktifkan kembali kunci: ...${key.slice(-4)}`
        );
      },
      15 * 60 * 1000
    ); // Penalti 15 menit
  }
}

export default new ApiKeyManager();
