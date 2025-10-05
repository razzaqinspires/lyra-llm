// ./src/replies/workout_hub_selection.js (Versi Superior - Manajer Sesi)
import WorkoutPillar from '../pillars/workout_pillar.js';
import Auditor from '../pillars/auditor_pillar.js';

export default {
  // Kunci ini harus cocok dengan nilai 'expecting' yang diatur di session
  key: 'workout_hub_selection',

  /**
   * Mengeksekusi pilihan pengguna dari Hub Olahraga.
   * @param {object} smsg Objek pesan balasan dari pengguna.
   * @param {object} sessionData Data dari sesi sebelumnya (jika ada).
   * @param {object} context Konteks eksekusi, berisi { sock, session }.
   * @returns {Promise<boolean>} Mengembalikan 'true' untuk menghapus sesi setelah selesai.
   */
  async execute(smsg, sessionData, { sock, session }) {
    const choice = smsg.text.trim();

    // Validasi input: pastikan pengguna memasukkan angka
    if (!['1', '2', '3'].includes(choice)) {
      await smsg.reply(
        'Pilihan tidak valid. Silakan balas dengan angka 1, 2, atau 3.'
      );
      // Kembalikan 'false' agar sesi tidak dihapus dan pengguna bisa mencoba lagi.
      return false;
    }

    try {
      switch (choice) {
        case '1':
          // Memulai latihan terjadwal
          await smsg.react('🏃');
          await smsg.reply(
            'Baik, mempersiapkan latihan terjadwal Anda untuk hari ini...'
          );
          await WorkoutPillar.startScheduledWorkout(smsg, sock, session);
          break;

        case '2':
          // Memulai sesi kalistenik baru dari AI
          await smsg.react('💪');
          await WorkoutPillar.startCalisthenicsSession(smsg, sock, session);
          break;

        case '3':
          // Menampilkan rekor pribadi
          await smsg.react('🏆');
          await WorkoutPillar.showPersonalBests(smsg);
          break;
      }
    } catch (error) {
      console.error(
        '[Reply:WorkoutHub] Terjadi error saat mengeksekusi pilihan:',
        error
      );
      Auditor.report(
        `Terjadi error pada Workout Hub saat pengguna ${smsg.sender} memilih opsi ${choice}.\n*Error:* ${error.message}`
      );
      await smsg.reply(
        'Maaf, terjadi kesalahan internal saat memproses pilihan Anda. Silakan coba lagi nanti.'
      );
    }

    // Kembalikan 'true' untuk menandakan bahwa sesi interaktif ini telah selesai
    // dan harus dihapus dari memori.
    return true;
  },
};
