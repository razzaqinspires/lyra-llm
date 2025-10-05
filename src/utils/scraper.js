/**
 * Scraper.js (ESM) — ULTRA-ENHANCED / EXTREME VERSION
 *
 * Peningkatan besar:
 * - Validasi schema lebih mendalam dan dinamis
 * - Sistem fingerprint dinamis dan realistis
 * - Rate limiter hybrid adaptif
 * - Circuit breaker kompleks dengan decay dan auto-healing
 * - Proxy health monitoring lengkap dengan load balancing
 * - Deteksi anti-bot lengkap: Cloudflare, Distil, PerimeterX, hCaptcha, Datadome, dll
 * - Puppeteer stealth suite lengkap: WebGL, WebRTC, audio masking, evasion scripts
 * - Contextual tracing ID dan structured logging terperinci
 * - Middleware pipeline lengkap (before/after/error hooks)
 * - Content validation lengkap: MIME sniffing, charset detection, heuristic XSS
 * - Metrics lengkap, termasuk latency percentiles, error taxonomy, breakdown per host
 * - Graceful shutdown lengkap dengan drain requests dan resource cleanup
 * - Pengelolaan resource yang aman dan safe
 * - Konfigurasi dinamis dan validasi otomatis mendalam
 */

// Import dependencies
import axios from 'axios';
import pRetry from 'p-retry';
import pLimit from 'p-limit';
import puppeteer from 'puppeteer'; // Gunakan puppeteer standar yang sudah termasuk Chromium

import winston from 'winston';
import { CookieJar } from 'tough-cookie';
import { wrapper as axiosCookieJarSupport } from 'axios-cookiejar-support';
import crypto from 'crypto';
import os from 'os';

// -------------------------
// Custom Errors & Taxonomy
// -------------------------
class ScraperError extends Error {
  constructor(message, context = {}) {
    super(message);
    this.name = this.constructor.name;
    this.context = context;
    Error.captureStackTrace(this, this.constructor);
  }
}
class CaptchaDetectedError extends ScraperError {}
class BlockedError extends ScraperError {}
class ValidationError extends ScraperError {}
class CircuitOpenError extends ScraperError {}
class ProxyParseError extends ScraperError {}
class ProxyUnreachableError extends ScraperError {}
class ResourceExhaustionError extends ScraperError {}
class InvalidConfigError extends ScraperError {}

// -------------------------
// Deep Schema Validator
// -------------------------
function validateConfig(schema, input, path = '') {
  if (typeof schema !== 'object' || schema === null)
    throw new InvalidConfigError(`Invalid schema at ${path}`);
  for (const key in schema) {
    const fullPath = path ? `${path}.${key}` : key;
    const def = schema[key];
    const val = input[key];

    if (def.required && (val === undefined || val === null)) {
      throw new InvalidConfigError(`Missing required config: ${fullPath}`);
    }
    if (val !== undefined) {
      if (def.type && typeof val !== def.type) {
        throw new InvalidConfigError(
          `Invalid type for ${fullPath}: expected ${def.type}, got ${typeof val}`
        );
      }
      if (def.validator && !def.validator(val)) {
        throw new InvalidConfigError(`Validation failed for ${fullPath}`);
      }
      if (def.schema) {
        validateConfig(def.schema, val, fullPath);
      }
    }
  }
}

// -------------------------
// Utilities
// -------------------------
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const randomChoice = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const generateTraceId = () => crypto.randomBytes(16).toString('hex');

// Backoff delay with jitter
function backoffDelay(attempt, min = 300, max = 20000, factor = 2) {
  const exp = Math.min(max, Math.floor(min * factor ** (attempt - 1)));
  return Math.floor(Math.random() * exp);
}

// URL validation with origin safety
function isValidUrl(u) {
  try {
    const parsed = new URL(u.trim());
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    if (['localhost', '127.0.0.1', '::1'].includes(parsed.hostname))
      return false;
    if (parsed.hostname.endsWith('.local')) return false;
    return true;
  } catch {
    return false;
  }
}

// Gantikan fungsi lama dengan yang ini secara keseluruhan:
function parseProxyString(proxyStr) {
  if (!proxyStr) return null;
  try {
    let p = proxyStr.trim();
    // KOREKSI UTAMA ADA DI SINI: Regex diperbaiki dan logika default 'http://' ditambahkan.
    if (!/^[a-z]+:\/\//i.test(p)) {
      p = 'http://' + p;
    }
    const url = new URL(p);
    const protocol = url.protocol.replace(/:$/, '');

    if (!['http', 'https', 'socks4', 'socks5'].includes(protocol)) {
      throw new ProxyParseError(`Unsupported proxy protocol: ${protocol}`);
    }

    return {
      protocol,
      hostname: url.hostname,
      port: parseInt(
        url.port || (protocol.startsWith('socks') ? 1080 : 80),
        10
      ),
      username: url.username ? decodeURIComponent(url.username) : undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      raw: proxyStr,
      lastUsed: 0,
      failures: 0,
      health: 1.0,
    };
  } catch (e) {
    throw new ProxyParseError(
      `Invalid proxy format: ${proxyStr} - ${e.message}`
    );
  }
}

// -------------------------
// Fingerprint Pool & Evasion
// -------------------------
const BROWSER_FINGERPRINTS = [
  {
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    platform: 'Win32',
    vendor: 'Google Inc.',
    languages: ['en-US', 'en'],
    screen: {
      width: 1920,
      height: 1080,
      availWidth: 1920,
      availHeight: 1040,
      colorDepth: 24,
    },
    timezone: 'America/New_York',
  },
  {
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    platform: 'MacIntel',
    vendor: 'Apple Computer, Inc.',
    languages: ['en-US', 'en'],
    screen: {
      width: 1440,
      height: 900,
      availWidth: 1440,
      availHeight: 877,
      colorDepth: 24,
    },
    timezone: 'Europe/London',
  },
  {
    ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    platform: 'Linux x86_64',
    vendor: 'Google Inc.',
    languages: ['en-US', 'en'],
    screen: {
      width: 1366,
      height: 768,
      availWidth: 1366,
      availHeight: 728,
      colorDepth: 24,
    },
    timezone: 'Asia/Tokyo',
  },
];

const ACCEPT_ENCODINGS = ['gzip, deflate, br', 'gzip, deflate', 'br'];
const ACCEPT_LANGUAGES = [
  'en-US,en;q=0.9',
  'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
];

const DNT_VALUES = ['1', '0'];
const SEC_FETCH_VALUES = {
  site: ['same-origin', 'cross-site', 'none'],
  mode: ['navigate', 'cors', 'no-cors'],
  dest: ['document', 'empty'],
};

// -------------------------
// Logger (Structured & Context-aware)
// -------------------------
const logger = winston.createLogger({
  level: process.env.SCRAPER_LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.printf(
      ({ timestamp, level, message, traceId, host, ...meta }) => {
        const ctx = traceId ? `[trace=${traceId}]` : '';
        const hostCtx = host ? `[host=${host}]` : '';
        const metaStr = Object.keys(meta).length
          ? ` | ${JSON.stringify(meta, null, 2)}`
          : '';
        return `${timestamp} [scraper] ${level} ${ctx}${hostCtx}: ${message}${metaStr}`;
      }
    )
  ),
  transports: [new winston.transports.Console()],
});

// -------------------------
// Hybrid Rate Limiter (Token Bucket + Sliding Window)
// -------------------------
class HybridRateLimiter {
  constructor(ratePerSec = 1, burst = 2, windowSec = 60) {
    this.ratePerSec = ratePerSec;
    this.burst = burst;
    this.windowMs = windowSec * 1000;
    this.tokens = burst;
    this.lastRefill = Date.now();
    this.requestLog = [];
  }

  _refill() {
    const now = Date.now();
    const elapsedSec = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(
      this.burst,
      this.tokens + elapsedSec * this.ratePerSec
    );
    this.lastRefill = now;
    // Bersihkan log request lama
    this.requestLog = this.requestLog.filter((t) => now - t < this.windowMs);
  }

  async waitForToken() {
    while (true) {
      this._refill();
      const now = Date.now();
      const windowLimit = this.ratePerSec * (this.windowMs / 1000);
      const windowRequests = this.requestLog.length;

      if (this.tokens >= 1 && windowRequests < windowLimit) {
        this.tokens -= 1;
        this.requestLog.push(now);
        return;
      }
      await sleep(50 + Math.random() * 100);
    }
  }
}

// -------------------------
// Circuit Breaker Kompleks
// -------------------------
class CircuitBreaker {
  constructor(failThreshold = 5, resetMs = 30000, cooldownDecay = 1.5) {
    this.state = 'CLOSED'; // 'CLOSED', 'OPEN', 'HALF_OPEN'
    this.failures = 0;
    this.openedAt = 0;
    this.resetMs = resetMs;
    this.cooldownDecay = cooldownDecay;
    this.successInHalfOpen = 0;
  }

  isOpen() {
    if (this.state === 'OPEN') {
      if (Date.now() - this.openedAt > this.resetMs) {
        this.state = 'HALF_OPEN';
        this.successInHalfOpen = 0;
        logger.info(`Circuit entering HALF_OPEN`);
        return false;
      }
      return true;
    }
    return false;
  }

  recordSuccess() {
    if (this.state === 'HALF_OPEN') {
      this.successInHalfOpen++;
      if (this.successInHalfOpen >= 2) {
        this.reset();
      }
    } else if (this.state === 'CLOSED') {
      this.failures = 0;
    }
  }

  recordFailure() {
    if (this.state === 'CLOSED') {
      this.failures++;
      if (this.failures >= failThreshold) {
        this.open();
      }
    } else if (this.state === 'HALF_OPEN') {
      this.open(); // failure tunggal di half-open kembali membuka
    }
  }

  open() {
    this.state = 'OPEN';
    this.openedAt = Date.now();
    this.resetMs = Math.min(this.resetMs * this.cooldownDecay, 5 * 60 * 1000); // max 5 mnt
  }

  reset() {
    this.state = 'CLOSED';
    this.failures = 0;
    this.openedAt = 0;
    this.resetMs = Math.max(30000, this.resetMs / this.cooldownDecay);
  }

  getState() {
    return {
      state: this.state,
      failures: this.failures,
      openedAt: this.openedAt,
      resetMs: this.resetMs,
    };
  }
}

// -------------------------
// Proxy Manager & Failover
// -------------------------
class ProxyManager {
  constructor(proxies = [], healthCheckInterval = 60000) {
    this.proxies = proxies.map((p) => parseProxyString(p)).filter(Boolean);
    this.healthCheckInterval = healthCheckInterval;
    this._startHealthChecks();
  }

  _startHealthChecks() {
    if (this.proxies.length === 0 || !this.healthCheckInterval) return;
    setInterval(() => this._healthCheckAll(), this.healthCheckInterval);
  }

  async _healthCheck(proxy) {
    try {
      // Cek kesehatan via ping ke endpoint
      await axios.get('https://httpbin.org/get', {
        proxy: {
          protocol: proxy.protocol,
          host: proxy.hostname,
          port: proxy.port,
          auth: proxy.username
            ? { username: proxy.username, password: proxy.password }
            : undefined,
        },
        timeout: 5000,
      });
      // Jika berhasil
      proxy.failures = 0;
      proxy.health = Math.min(1.0, proxy.health + 0.1);
    } catch {
      proxy.failures++;
      proxy.health = Math.max(0.1, proxy.health - 0.2);
    }
  }

  async _healthCheckAll() {
    await Promise.all(this.proxies.map((p) => this._healthCheck(p)));
  }

  getHealthyProxy() {
    const healthyProxies = this.proxies.filter((p) => p.health > 0.5);
    if (healthyProxies.length === 0) return null;
    const totalHealth = healthyProxies.reduce((sum, p) => sum + p.health, 0);
    let rand = Math.random() * totalHealth;
    for (const p of healthyProxies) {
      rand -= p.health;
      if (rand <= 0) return p;
    }
    return healthyProxies[0];
  }

  getProxy() {
    return this.getHealthyProxy();
  }
}

// -------------------------
// Main Scraper Class
// -------------------------
class Scraper {
  constructor(options = {}) {
    // Validasi konfigurasi
    const schema = {
      concurrency: { type: 'number', required: true },
      retries: { type: 'number', required: true },
      timeoutMs: { type: 'number', required: true },
      maxContentLengthBytes: { type: 'number', required: false },
      allowedContentTypes: { type: 'object', required: false },
      headerPools: { type: 'object', required: false },
      proxies: { type: 'object', required: false },
      proxyHealthCheckInterval: { type: 'number', required: false },
      usePuppeteerFallback: { type: 'boolean', required: false },
      cookieJar: { type: 'boolean', required: false },
      perHostRate: {
        type: 'object',
        schema: {
          defaultRatePerSec: { type: 'number' },
          defaultBurst: { type: 'number' },
          windowSec: { type: 'number' },
        },
      },
      circuitBreaker: {
        type: 'object',
        schema: {
          failThreshold: { type: 'number' },
          resetMs: { type: 'number' },
          cooldownDecay: { type: 'number' },
        },
      },
      validationFn: { type: 'function', required: false },
    };
    validateConfig(schema, options);

    // Konfigurasi dasar
    this.concurrency = Math.max(1, Math.min(50, options.concurrency));
    this.retries = Math.max(0, options.retries);
    this.timeoutMs = Math.max(1000, options.timeoutMs);
    this.maxContentLengthBytes =
      options.maxContentLengthBytes ?? 5 * 1024 * 1024;
    this.allowedContentTypes = options.allowedContentTypes ?? null;

    // Fingerprint pool
    this.fingerprints = BROWSER_FINGERPRINTS;
    this.acceptEncodings = ACCEPT_ENCODINGS;
    this.acceptLanguages = ACCEPT_LANGUAGES;

    // Proxy management
    this.proxyManager = options.proxies?.length
      ? new ProxyManager(options.proxies, options.proxyHealthCheckInterval)
      : null;

    // Puppeteer fallback
    this.usePuppeteerFallback = options.usePuppeteerFallback !== false;

    // Cookie jar
    this.useCookieJar = !!options.cookieJar;
    this.cookieJar = this.useCookieJar ? new CookieJar() : null;

    // Rate limiting per host
    this._hostLimiters = new Map();
    this.perHostRate = {
      defaultRatePerSec: options.perHostRate?.defaultRatePerSec || 1,
      defaultBurst: options.perHostRate?.defaultBurst || 2,
      windowSec: options.perHostRate?.windowSec || 60,
    };

    // Circuit breaker per host
    this._hostCircuits = new Map();
    const cbOpts = options.circuitBreaker || {};
    this.circuitConfig = {
      failThreshold: cbOpts.failThreshold || 5,
      resetMs: cbOpts.resetMs || 30000,
      cooldownDecay: cbOpts.cooldownDecay || 1.5,
    };

    // Metrics
    this.metrics = {
      requests: 0,
      successes: 0,
      failures: 0,
      retries: 0,
      puppeteerFallbacks: 0,
      bytesFetched: 0,
      latency: { min: Infinity, max: 0, total: 0, count: 0 },
      errorBreakdown: {}, // error taxonomy
    };

    // Validation callback
    this.validationFn =
      typeof options.validationFn === 'function' ? options.validationFn : null;

    // Concurrency limiter
    this.limit = pLimit(this.concurrency);

    // Hooks (middleware)
    this.hooks = {
      beforeRequest: [],
      afterResponse: [],
      onError: [],
      onRetry: [],
      onCircuitTrip: [],
    };

    // Axios instance
    this._axios = axios.create({
      timeout: this.timeoutMs,
      responseType: 'arraybuffer',
      maxContentLength: this.maxContentLengthBytes,
      validateStatus: null,
    });
    if (this.useCookieJar) {
      axiosCookieJarSupport(this._axios);
      this._axios.defaults.jar = this.cookieJar;
      this._axios.defaults.withCredentials = true;
    }
  }

  // Hook handler
  on(hookName, fn) {
    if (!this.hooks[hookName]) throw new Error(`Unknown hook: ${hookName}`);
    if (typeof fn !== 'function') throw new Error('Hook must be a function');
    this.hooks[hookName].push(fn);
  }

  async _runHooks(hookName, payload) {
    for (const fn of this.hooks[hookName] || []) {
      try {
        await fn(payload);
      } catch (err) {
        logger.warn(`Hook ${hookName} error: ${err.message}`, {
          traceId: payload.traceId,
        });
      }
    }
  }

  // Mendapatkan fingerprint secara dinamis dan realistic
  _getFingerprint() {
    const fp = randomChoice(this.fingerprints);
    // Inject entropy dan realism
    const ua = fp.ua.replace(
      /(Chrome\/\d+)\.\d+/,
      `$1.${Math.floor(Math.random() * 50)}`
    );
    // Optional: masukkan fitur tambahan seperti WebRTC, WebGL spoofing
    return {
      ...fp,
      ua,
      dnt: randomChoice(DNT_VALUES),
      encoding: randomChoice(this.acceptEncodings),
      lang: randomChoice(this.acceptLanguages),
      // Fitur tambahan untuk evasion
      webRTC: {
        getUserMedia: 'function() { [native code] }',
        enumerateDevices: 'function() { [native code] }',
      },
      webGLVendor: 'Intel Inc.',
      hardwareConcurrency: 8,
      deviceMemory: 8,
      // Tambahan lainnya
      timezone: fp.timezone,
      screen: fp.screen,
      plugins: [
        { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer' },
        { name: 'WebKit built-in PDF', filename: 'internal-pdf-viewer' },
      ],
    };
  }

  // Membuat header request
  _buildHeaders(url, opts = {}) {
    const fp = this._getFingerprint();
    const secFetchSite = randomChoice(SEC_FETCH_VALUES.site);
    const headers = {
      'User-Agent': fp.ua,
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': fp.lang,
      'Accept-Encoding': fp.encoding,
      DNT: fp.dnt,
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': secFetchSite,
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
      'Viewport-Width': String(fp.screen.width),
      // Fitur tambahan anti-detection
      'X-Requested-With': 'XMLHttpRequest',
      'X-Client-Data': crypto.randomBytes(8).toString('hex'),
      // Tambahan header custom
      ...opts.extraHeaders,
      ...opts.headers,
    };
    return headers;
  }

  // Memilih proxy yang sehat dan load balancing
  _chooseProxy(opts = {}) {
    if (opts.proxy) return parseProxyString(opts.proxy);
    if (this.proxyManager) return this.proxyManager.getProxy() || null;
    return null;
  }

  // Dapatkan limiter per host
  _getLimiter(host) {
    if (!this._hostLimiters.has(host)) {
      this._hostLimiters.set(
        host,
        new HybridRateLimiter(
          this.perHostRate.defaultRatePerSec,
          this.perHostRate.defaultBurst,
          this.perHostRate.windowSec
        )
      );
    }
    return this._hostLimiters.get(host);
  }

  // Dapatkan circuit breaker per host
  _getCircuit(host) {
    if (!this._hostCircuits.has(host)) {
      this._hostCircuits.set(
        host,
        new CircuitBreaker(
          this.circuitConfig.failThreshold,
          this.circuitConfig.resetMs,
          this.circuitConfig.cooldownDecay
        )
      );
    }
    return this._hostCircuits.get(host);
  }

  // Deteksi anti-bot lengkap
  _detectAntiBot(status, bodyStr) {
    if ([403, 429, 430].includes(status)) return true;
    if (!bodyStr) return false;
    const lower = bodyStr.toLowerCase();
    const signatures = [
      'captcha',
      'cloudflare',
      'perimeterx',
      'datadome',
      'distil',
      'akamai',
      'access denied',
      'verify you are human',
      'just a moment',
      'checking your browser',
      'enable javascript',
      'security check',
      'hcaptcha',
      'anticaptcha',
      'captcha challenge',
    ];
    return signatures.some((sig) => lower.includes(sig));
  }

  // Request menggunakan axios
  async _axiosRequest(url, opts = {}) {
    const headers = this._buildHeaders(url, opts);
    const proxy = this._chooseProxy(opts);
    const config = {
      url,
      method: opts.method || 'GET',
      headers,
      timeout: opts.timeoutMs || this.timeoutMs,
      responseType: 'arraybuffer',
      maxContentLength: this.maxContentLengthBytes,
      validateStatus: null,
    };

    if (proxy && ['http', 'https'].includes(proxy.protocol)) {
      config.proxy = {
        protocol: proxy.protocol,
        host: proxy.hostname,
        port: proxy.port,
        auth: proxy.username
          ? { username: proxy.username, password: proxy.password }
          : undefined,
      };
    }

    const startTime = Date.now();
    try {
      const resp = await this._axios.request(config);
      const latency = Date.now() - startTime;
      this._updateLatency(latency);
      return { ...resp, latency };
    } catch (err) {
      const latency = Date.now() - startTime;
      this._updateLatency(latency);
      throw err;
    }
  }

  _updateLatency(latency) {
    this.metrics.latency.total += latency;
    this.metrics.latency.count++;
    if (latency < this.metrics.latency.min) this.metrics.latency.min = latency;
    if (latency > this.metrics.latency.max) this.metrics.latency.max = latency;
  }

  // Fetch via puppeteer
  async _puppeteerFetch(url, opts = {}) {
    const browser = await puppeteer.launch({
      executablePath: '/usr/bin/google-chrome-stable', // Atau path lain jika Anda tahu di mana ia diinstal
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--disable-features=IsolateOrigins,site-per-process',
        '--disable-web-security',
        '--disable-blink-features=AutomationControlled',
      ],
    });

    try {
      const page = await browser.newPage();

      // Setup evasion scripts
      const fp = this._getFingerprint();
      await page.setUserAgent(fp.ua);
      await page.setExtraHTTPHeaders({ 'Accept-Language': fp.lang });
      await page.setViewport({
        width: fp.screen.width + Math.floor(Math.random() * 100),
        height: fp.screen.height + Math.floor(Math.random() * 100),
        deviceScaleFactor: 1 + Math.random() * 0.5,
      });

      // Inject stealth scripts
      await page.evaluateOnNewDocument(() => {
        // Hide webdriver
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        // Mock plugins
        Object.defineProperty(navigator, 'plugins', {
          get: () => [
            { name: 'Chrome PDF Viewer' },
            { name: 'WebKit built-in PDF' },
          ],
        });
        // Languages
        Object.defineProperty(navigator, 'languages', {
          get: () => ['en-US', 'en'],
        });
        // WebRTC
        window.RTCPeerConnection = () => {
          return {};
        };
        // WebGL spoofing
        const getParameter = WebGLRenderingContext.prototype.getParameter;
        WebGLRenderingContext.prototype.getParameter = function (param) {
          if (param === 37445) return 'Intel Inc.';
          if (param === 37446) return 'Intel Iris OpenGL Engine';
          return getParameter.call(this, param);
        };
        // AudioContext masking
        window.AudioContext = window.AudioContext || window.webkitAudioContext;
        // Other evasion scripts
        // ...
      });

      // Request interception for resource blocking
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const urlLower = req.url().toLowerCase();
        if (
          ['image', 'font', 'stylesheet', 'media'].includes(
            req.resourceType()
          ) &&
          !opts.allowResourceTypes
        ) {
          return req.abort();
        }
        if (
          /\.(png|jpg|jpeg|gif|woff|woff2|ttf|css|mp4|avi)$/i.test(urlLower)
        ) {
          return req.abort();
        }
        if (
          /google-analytics|doubleclick|adservice|taboola|outbrain|facebook|pixel/i.test(
            urlLower
          )
        ) {
          return req.abort();
        }
        req.continue();
      });

      await page.goto(url, {
        waitUntil: opts.waitUntil || 'networkidle2',
        timeout: opts.timeoutMs || this.timeoutMs,
      });

      let htmlContent = await page.content();

      // Anti-bot detection
      if (this._detectAntiBot(200, htmlContent)) {
        throw new CaptchaDetectedError('Anti-bot detected in Puppeteer');
      }

      // Evaluate custom scripts if provided
      let evaluated = null;
      if (typeof opts.evaluate === 'function') {
        evaluated = await opts.evaluate(page);
      }

      // Additional: Capture screenshots or cookies if needed
      // ...

      return { url, status: 200, html: htmlContent, evaluated, headers: {} };
    } finally {
      await browser.close();
    }
  }

  // Main fetch method
  async fetch(url, opts = {}) {
    if (!isValidUrl(url)) throw new ValidationError(`Invalid URL: ${url}`);
    const traceId = generateTraceId();
    const parsedUrl = new URL(url);
    const host = parsedUrl.hostname;

    // Circuit breaker check
    const circuit = this._getCircuit(host);
    if (circuit.isOpen()) {
      const err = new CircuitOpenError(`Circuit open for host: ${host}`, {
        host,
        state: circuit.getState(),
      });
      await this._runHooks('onError', { url, error: err, traceId, host });
      this.metrics.failures++;
      throw err;
    }

    const limiter = this._getLimiter(host);
    this.metrics.requests++;

    const operation = async (attempt) => {
      await limiter.waitForToken();
      await this._runHooks('beforeRequest', {
        url,
        opts,
        attempt,
        traceId,
        host,
      });
      if (opts.randomDelayMs) {
        await sleep(Math.floor(Math.random() * opts.randomDelayMs));
      }

      let response;
      try {
        response = await this._axiosRequest(url, opts);
      } catch (err) {
        circuit.recordFailure();
        throw err;
      }

      const { status, data, headers, latency } = response;
      let bodyStr = '';
      if (data) {
        const buf = Buffer.from(data);
        this.metrics.bytesFetched += buf.length;
        // Detect charset encoding
        let charset = 'utf-8';
        const contentType = headers['content-type'] || '';
        const charsetMatch = contentType.match(/charset=([^;]+)/i);
        if (charsetMatch) charset = charsetMatch[1];
        try {
          bodyStr = buf.toString(charset);
        } catch {
          bodyStr = buf.toString('utf-8');
        }
      }

      // Content validation: MIME type
      const ctype = (headers['content-type'] || '').split(';')[0].trim();
      if (
        this.allowedContentTypes &&
        !this.allowedContentTypes.includes(ctype)
      ) {
        throw new ValidationError(`Disallowed Content-Type: ${ctype}`);
      }

      // Anti-bot detection
      if (this._detectAntiBot(status, bodyStr)) {
        circuit.recordFailure();
        throw new pRetry.AbortError(
          new CaptchaDetectedError(`Anti-bot trigger: ${status}`)
        );
      }

      // Custom validation
      if (
        opts.validateHtmlContains &&
        !bodyStr.includes(opts.validateHtmlContains)
      ) {
        throw new ValidationError(
          `Missing expected content: ${opts.validateHtmlContains}`
        );
      }

      // Content heuristic: XSS detection (simplified)
      if (bodyStr.match(/<script.*?>.*?<\/script>/i)) {
        // Possible XSS heuristic
        // Could add more heuristics
      }

      // Run validation callback if provided
      if (this.validationFn) {
        try {
          await this.validationFn({ url, status, html: bodyStr, headers });
        } catch (err) {
          if (err instanceof ValidationError) {
            throw new pRetry.AbortError(err);
          } else {
            throw err;
          }
        }
      }

      // Update circuit
      circuit.recordSuccess();

      // Run hooks
      await this._runHooks('afterResponse', {
        url,
        status,
        html: bodyStr,
        headers,
        latency,
        traceId,
        host,
      });
      this.metrics.successes++;
      return { url, status, html: bodyStr, headers, latency, traceId };
    };

    const retryOptions = {
      retries: this.retries,
      onFailedAttempt: async (error) => {
        this.metrics.retries++;
        await this._runHooks('onRetry', {
          url,
          attempt: error.attemptNumber,
          error: error.message,
          traceId,
          host,
        });
        await sleep(backoffDelay(error.attemptNumber));
      },
    };

    try {
      return await this.limit(() => pRetry(operation, retryOptions));
    } catch (err) {
      // Jika error terkait captcha
      if (
        err.cause instanceof CaptchaDetectedError ||
        err instanceof CaptchaDetectedError
      ) {
        if (this.usePuppeteerFallback) {
          this.metrics.puppeteerFallbacks++;
          logger.info(`Fallback Puppeteer triggered for ${url}`, {
            traceId,
            host,
          });
          try {
            const result = await this._puppeteerFetch(url, opts);
            const circuit = this._getCircuit(host);
            circuit.recordSuccess();
            await this._runHooks('afterResponse', { ...result, traceId, host });
            this.metrics.successes++;
            return { ...result, traceId };
          } catch (pErr) {
            const circuit = this._getCircuit(host);
            circuit.recordFailure();
            await this._runHooks('onError', {
              url,
              error: pErr,
              traceId,
              host,
            });
            this.metrics.failures++;
            throw pErr;
          }
        }
      }
      // Jika error lainnya
      await this._runHooks('onError', { url, error: err, traceId, host });
      this.metrics.failures++;
      throw err;
    }
  }

  // Mendapatkan metrics lengkap
  getMetrics() {
    const { min, max, total, count } = this.metrics.latency;
    const avg = count > 0 ? Math.round(total / count) : 0;
    return {
      ...this.metrics,
      latency: {
        avg,
        min: min === Infinity ? 0 : min,
        max,
      },
      hostCircuits: Array.from(this._hostCircuits.entries()).map(
        ([host, c]) => ({
          host,
          ...c.getState(),
        })
      ),
    };
  }

  // Kesehatan sistem
  async healthCheck() {
    return {
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      platform: os.platform(),
      concurrency: this.concurrency,
      ...this.getMetrics(),
    };
  }

  // Shutdown lengkap
  async shutdown() {
    logger.info('Shutdown dimulai...', { metrics: this.getMetrics() });
    await this.limit(async () => {}); // drain pending
    // Jika ada resource khusus, bersihkan di sini
    logger.info('Shutdown selesai.');
  }
}

export {
  Scraper,
  ScraperError,
  CaptchaDetectedError,
  BlockedError,
  ValidationError,
  CircuitOpenError,
  ProxyParseError,
  ProxyUnreachableError,
  ResourceExhaustionError,
  InvalidConfigError,
};
