// Formatted by Razzaq-Formatter ✨

import { addJob } from '../core/jobQueue.js';

export default {
  name: 'approve_repair',
  permissions: { apply: ['owner'] },
  async execute(smsg, { args }) {
    // Ambil args dari context
    const repairId = args[0];
    if (
      !repairId ||
      !global.pendingRepairs ||
      !global.pendingRepairs[repairId]
    ) {
      return smsg.reply('ID Perbaikan tidak valid atau sudah kedaluwarsa.');
    }
    const repairTask = global.pendingRepairs[repairId];
    await smsg.reply(
      `Persetujuan diterima untuk ${repairId}. Memulai perbaikan...`
    );
    addJob('attempt_self_repair', {
      ...repairTask,
      sock: repairTask.sock, // Pastikan sock diteruskan
    });
    delete global.pendingRepairs[repairId];
  },
};
