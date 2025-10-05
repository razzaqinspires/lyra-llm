// ./src/plugins/workout.js (Versi Superior - Penjaga Gerbang Cerdas)
import WorkoutPillar from '../pillars/workout_pillar.js';

export default {
  // --- PENINGKATAN: Metadata yang Lebih Lengkap & Deskriptif ---
  name: 'workout',
  aliases: ['olahraga', 'latihan'],
  description:
    'Pusat kebugaran pribadi Anda. Memulai, menghentikan, dan melacak sesi latihan cerdas yang dipandu oleh AI.',
  category: 'kesehatan',

  // Menambahkan cooldown 5 detik untuk mencegah spam membuka menu hub
  cooldown: 5,

  // Aturan izin tidak lagi diperlukan di sini karena kita tangani di dalam 'execute'
  // permissions: { apply: ['private'] },

  /**
   * @param {object} sock - Instance socket Baileys
   * @param {object} smsg - Objek pesan yang sudah diserialisasi
   * @param {object} context - Berisi { session, args, flags, ... }
   */
  async execute(sock, smsg, { session, args, flags }) {
    // --- PENINGKATAN: Penanganan Konteks Grup vs. Pribadi ---
    // Fitur ini sangat personal, maka kita paksa untuk hanya berjalan di chat pribadi.
    if (smsg.isGroup) {
      await smsg.react('🔒');
      return smsg.reply(
        'Fitur kebugaran bersifat pribadi. Silakan gunakan perintah ini di chat pribadi dengan saya.'
      );
    }

    try {
      // Menggunakan 'args' dari CommandParser, bukan lagi split manual
      const subCommand = args[0]?.toLowerCase();

      switch (subCommand) {
        case 'stop':
        case 'selesai':
        case 'batal':
          // Mendelegasikan tugas ke pilar dengan konteks lengkap
          return await WorkoutPillar.stopActiveSession(smsg, sock);

        case 'pb':
        case 'best':
        case 'rekor':
          return await WorkoutPillar.showPersonalBests(smsg);

        default:
          // Jika tidak ada sub-perintah, tampilkan hub utama
          return await WorkoutPillar.startWorkoutHub(smsg, session);
      }
    } catch (error) {
      console.error('[WorkoutPlugin] Terjadi error:', error);
      await smsg.reply(
        'Maaf, terjadi kesalahan pada modul kebugaran. Tim internal saya akan segera memeriksanya.'
      );
      // Laporkan error ke Auditor untuk ditinjau
      addJob('log_error', { origin: 'workout.js', error: error.stack });
    }
  },
};
