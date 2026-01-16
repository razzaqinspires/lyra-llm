// src/jobs/notify_owner_for_repair.js
import Auditor from '../pillars/auditor_pillar.js';

export default {
  key: 'notify_owner_for_repair',
  async execute(data) {
    const { repairId, errorStack, origin } = data;

    // 'sock' global harus tersedia di proses utama tempat job ini dieksekusi
    const sock = global.sock;

    if (!sock) {
      console.error(
        '[Sistem Imun] Gagal mengirim notifikasi: sock global tidak tersedia.'
      );
      return;
    }

    const report =
      `*Sistem Imun Mendeteksi Anomali Kritis*\n\n` +
      `*Asal Error:* \`${origin}\`\n` +
      `*Jejak Error:*\n\`\`\`${errorStack.slice(0, 200)}...\`\`\`\n\n` +
      `Izinkan Lyra untuk mencoba perbaikan diri? Balas dengan:\n` +
      `\`.approve_repair ${repairId}\``;

    // Gunakan Auditor untuk mengirim ke ruang rapat
    Auditor.reportWith(sock, report);
  },
};
