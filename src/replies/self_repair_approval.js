// Formatted by Razzaq-Formatter ✨

import { addJob } from '../core/jobQueue.js';

export default {
  key: 'self_repair_approval',
  async execute(smsg, sessionData) {
    const expectedReply = `setuju ${sessionData.repairId}`;
    if (smsg.text.toLowerCase().trim() === expectedReply) {
      await smsg.reply(
        `Konfirmasi diterima. Memulai prosedur perbaikan diri...`
      );
      addJob('attempt_self_repair', {
        errorStack: sessionData.errorStack,
        origin: sessionData.origin,
      });
      return true;
    }
    return false;
  },
};
