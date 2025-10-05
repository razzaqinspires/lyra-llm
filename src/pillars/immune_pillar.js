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
  const report =
    `*Sistem Imun Mendeteksi Anomali Kritis*\n\n` +
    `*Asal Error:* \`${origin}\`\n` +
    `*Jejak Error:*\n\`\`\`${errorStack.slice(0, 200)}...\`\`\`\n\n` +
    `Izinkan Lyra untuk mencoba perbaikan diri? Balas dengan:\n` +
    `\`.approve_repair ${repairId}\``;

  Auditor.reportWith(sock, report);

  if (config.immuneSystem?.autonomous_self_healing) {
    Auditor.report(
      'Mode Penyembuhan Diri Otonom: AKTIF. Memulai prosedur perbaikan secara otomatis...'
    );
    // Langsung tambahkan pekerjaan untuk mencoba memperbaiki
    addJob('attempt_self_repair', { errorStack, origin });
  } else {
    global.pendingRepairs = global.pendingRepairs || {};
    global.pendingRepairs[repairId] = {
      errorStack,
      origin,
      sock,
    };
    Auditor.report(
      'Mode Penyembuhan Diri Otonom: NONAKTIF. Diperlukan intervensi manual dari Pengembang.'
    );
  }
}
async function attemptSelfRepair(errorStack, origin) {
  if (!sock) {
    Auditor.report(
      `☢️ *Kegagalan Sistem Imun Kritis: Koneksi (sock) tidak tersedia saat attemptSelfRepair.*`
    );
    console.error(
      '[ImmunePillar] FATAL: sock is not defined during self-repair attempt.'
    );
    return false; // Kembalikan status kegagalan
  }

  Auditor.report(
    `Izin perbaikan diri diterima. Memulai siklus debug mandiri...`
  );

  // Jika filePath tidak disediakan, coba ekstrak dari stack trace
  const targetPath =
    filePath || errorStack.match(/file:\/\/(.*?\.js):\d+:\d+/)?.[1];
  if (!targetPath) {
    Auditor.report(
      `❌ Perbaikan Gagal: Tidak dapat menentukan path file target dari stack error.`
    );
    return false;
  }

  const originalCode = await fs.readFile(targetPath, 'utf-8');

  // --- Pencadangan sekarang menggunakan 'sock' yang valid ---
  const backupName = `backup-pre-repair-${Date.now()}.zip`;
  Auditor.report(`Mencadangkan seluruh proyek ke \`${backupName}\`...`);
  try {
    await util.promisify(exec)(
      `zip -r ${backupName} . -x "node_modules/*" -x "session/*" "backups/*"`
    );
    // Kirim file backup ke owner menggunakan koneksi yang sekarang tersedia
    await sock.sendMessage(config.owner[0] + '@s.whatsapp.net', {
      document: { stream: fs.createReadStream(backupName) },
      fileName: backupName,
    });
    await fs.unlink(backupName); // Hapus file zip setelah dikirim
  } catch (e) {
    Auditor.report(
      `⚠️ Peringatan: Gagal membuat atau mengirim cadangan darurat. Melanjutkan perbaikan dengan risiko... Error: ${e.message}`
    );
  }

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

  const fixedCode = await llmProvider.generate(prompt, 'self_repair');

  const tempFilePath = `${filePath}.tmp`;
  await fs.writeFile(tempFilePath, extractCode(fixedCode), 'utf-8');

  Auditor.report(`Menjalankan tes validasi pada perbaikan...`);
  try {
    await import(`file://${tempFilePath}?v=${Date.now()}`);
    Auditor.report(`✅ Tes validasi LULUS.`);

    await fs.rename(tempFilePath, filePath);
    Auditor.report(
      `Perbaikan diri berhasil diterapkan pada \`${path.basename(filePath)}\`. Disarankan restart.`
    );
  } catch (testError) {
    Auditor.report(
      `❌ Tes validasi GAGAL. Perbaikan dibatalkan.\n*Error:* ${testError.message}`
    );
    await fs.unlink(tempFilePath);
  }
}

export default {
  initiateSelfRepair,
  attemptSelfRepair,
};
