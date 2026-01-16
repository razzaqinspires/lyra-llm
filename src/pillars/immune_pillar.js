// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import util from 'util';
import llmProvider from '../lib/llmProvider.js';
import Auditor from './auditor_pillar.js';
import { addJob } from '../core/jobQueue.js';
import config from '../database/config/config.js';
import { exec } from 'child_process';

async function initiateSelfRepair(errorStack, origin, sock) {
  if (!sock) {
    console.error(
      '[ImmunePillar] Gagal meminta izin: koneksi (sock) tidak tersedia.'
    );
    return;
  }
  const repairId = `repair-${Date.now()}`;
  // --- PENINGKATAN: Ekstrak dan Simpan Path ---
  const filePath = errorStack.match(/file:\/\/(.*?\.js):\d+:\d+/)?.[1];
  // --- AKHIR PENINGKATAN ---
  const report =
    `*Sistem Imun Mendeteksi Anomali Kritis*\n\n` +
    `*Asal Error:* \`${origin}\`\n` +
    `*Jejak Error:*\n\`\`\`${errorStack.slice(0, 200)}...\`\`\`\n\n` +
    `Izinkan Lyra untuk mencoba perbaikan diri? Balas dengan:\n` +
    `\`.approve_repair ${repairId}\``;

  Auditor.reportWith(sock, report);

  global.pendingRepairs = global.pendingRepairs || {};
  // --- PENINGKATAN: Simpan filePath jika ditemukan ---
  global.pendingRepairs[repairId] = { errorStack, origin, sock, filePath };
}

async function attemptSelfRepair(errorStack, origin, data, sock) {
  // Changed 3rd parameter to 'data'
  if (!sock) {
    Auditor.report(
      `☢️ *Kegagalan Sistem Imun Kritis: Koneksi (sock) tidak tersedia saat attemptSelfRepair.*`
    );
    console.error(
      '[ImmunePillar] FATAL: sock is not defined during self-repair attempt.'
    );
    return false;
  }

  Auditor.report(
    `Izin perbaikan diri diterima. Memulai siklus debug mandiri untuk anomali: ${origin}`
  );

  // --- PENINGKATAN: Fleksibel dalam menentukan path ---
  // Coba dapatkan path dari data job ('filePath' or 'quarantinePath'),
  // atau fallback ke ekstraksi dari stack trace.
  const targetPath =
    data?.filePath ||
    data?.quarantinePath ||
    errorStack.match(/file:\/\/(.*?\.js):\d+:\d+/)?.[1];

  if (!targetPath) {
    Auditor.report(
      `❌ Perbaikan Gagal: Tidak dapat menentukan path file target.`
    );
    console.error(
      '[ImmunePillar] Failed to determine target file path from stack or job data.'
    );
    return false;
  }
  // --- AKHIR PENINGKATAN ---

  Auditor.report(`🎯 Target perbaikan: \`${path.basename(targetPath)}\``);

  let originalCode;
  try {
    originalCode = await fs.readFile(targetPath, 'utf-8');
  } catch (readError) {
    Auditor.report(
      `❌ Perbaikan Gagal: Tidak dapat membaca file target \`${path.basename(targetPath)}\`. Error: ${readError.message}`
    );
    return false;
  }

  // --- Pencadangan ---
  const backupName = `backup-pre-repair-${Date.now()}.zip`;
  Auditor.report(`Mencadangkan seluruh proyek ke \`${backupName}\`...`);
  try {
    await util.promisify(exec)(
      `zip -qr ${backupName} . -x "node_modules/*" "session/*" "backups/*"`
    );
    await sock.sendMessage(config.owner[0] + '@s.whatsapp.net', {
      document: { stream: fs.createReadStream(backupName) },
      fileName: backupName,
    });
    await fs.unlink(backupName);
  } catch (e) {
    Auditor.report(
      `⚠️ Peringatan: Gagal membuat/mengirim cadangan darurat. Error: ${e.message}`
    );
  }

  // --- Logika Perbaikan dengan LLM ---
  const prompt = `Anda adalah Lyra AI dalam mode perbaikan diri. Error kritis terjadi.
Tugas Anda:
1. Analisis kode sumber yang menyebabkan error.
2. Analisis laporan error.
3. Perbaiki bug di dalam kode.
4. Kembalikan HANYA blok kode javascript yang berisi SELURUH file yang sudah diperbaiki.

--- KODE BERMASALAH (${path.basename(filePath)}) ---
\`\`\`javascript
${originalCode}
\`\`\`

--- LAPORAN ERROR ---
\`\`\`
${errorStack}
\`\`\`

--- KODE BARU YANG SUDAH DIPERBAIKI ---`;
  try {
    const fixedCodeRaw = await llmProvider.generate(prompt, 'self_repair');
    const fixedCode = extractCode(fixedCodeRaw);
    if (!fixedCode)
      throw new Error('LLM gagal menghasilkan blok kode yang valid.');

    const tempFilePath = `${targetPath}.${Date.now()}.tmp`;
    await fs.writeFile(tempFilePath, fixedCode, 'utf-8');

    // Validasi sintaks sederhana (import test)
    Auditor.report(`🔬 Menjalankan tes validasi sintaks pada perbaikan...`);
    try {
      await import(`file://${tempFilePath}?v=${Date.now()}`);
      Auditor.report(`✅ Tes validasi sintaks LULUS.`);
      await fs.rename(tempFilePath, targetPath);
      Auditor.report(
        `✅ Perbaikan diri berhasil diterapkan pada \`${path.basename(targetPath)}\`. Disarankan restart.`
      );
      return true; // Perbaikan berhasil
    } catch (testError) {
      Auditor.report(
        `❌ Tes validasi GAGAL. Perbaikan dibatalkan.\n*Error:* ${testError.message}`
      );
      await fs.unlink(tempFilePath);
      return false; // Perbaikan gagal
    }
  } catch (repairError) {
    Auditor.report(
      `❌ Proses perbaikan diri gagal total: ${repairError.message}`
    );
    return false; // Perbaikan gagal
  }
}

export default { initiateSelfRepair, attemptSelfRepair };
