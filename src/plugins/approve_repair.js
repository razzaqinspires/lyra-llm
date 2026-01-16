// src/plugins/approve_repair.js
import { addJob } from '../core/jobQueue.js';
import { db } from '../../database.js'; // Impor db

export default {
  name: 'approve_repair',
  permission: 'owner',
  category: 'owner',
  async execute(smsg, { args, sock }) {
    // Ambil sock dari context
    const repairId = args[0];

    const statsDB = db.stats;
    let pendingRepairs = (await statsDB.get('pendingRepairs')) || {};

    if (!repairId || !pendingRepairs[repairId]) {
      return smsg.reply('ID Perbaikan tidak valid atau sudah kedaluwarsa.');
    }

    const repairTask = pendingRepairs[repairId];

    await smsg.reply(
      `Persetujuan diterima untuk ${repairId}. Memulai job perbaikan...`
    );

    // Hapus 'sock' dari sini, 'attempt_self_repair' akan mengambilnya dari global
    addJob('attempt_self_repair', {
      ...repairTask,
      repairId: repairId, // Teruskan repairId untuk logging
    });

    // Tandai sebagai disetujui
    repairTask.status = 'approved';
    await statsDB.set('pendingRepairs', pendingRepairs);
  },
};
