// ./src/replies/workout_running_session.js
import SocialCore from '../core/social_core.js';
import WorkoutPillar from '../pillars/workout_pillar.js';

// Anda bisa memindahkan ini ke file utilitas
function formatDuration(ms) {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} menit, ${seconds} detik`;
}

export default {
  key: 'workout_running_session',
  async execute(smsg, sessionData, { sock, session }) {
    const cmd = smsg.text.toLowerCase().trim();
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const run = userProfile.workout.currentSession;

    if (!run || run.type !== 'Lari') {
      await smsg.reply('Sesi lari Anda sepertinya sudah tidak valid.');
      return true;
    }

    switch (cmd) {
      case 'start':
        if (run.status !== 'ready') return false;
        run.status = 'running';
        run.startTime = Date.now();
        await smsg.reply(
          '🏁 *Lari Dimulai!* Nikmati waktumu. Balas `pause` untuk jeda atau `stop` untuk menyelesaikan.'
        );
        break;

      case 'pause':
        if (run.status !== 'running') return false;
        run.totalTime += Date.now() - run.startTime;
        run.status = 'paused';
        await smsg.reply(
          `⏸️ *Lari Dijeda.* Total waktu sejauh ini: *${formatDuration(run.totalTime)}*.\nBalas 'lanjut' untuk memulai kembali atau 'stop'.`
        );
        break;

      case 'lanjut':
        if (run.status !== 'paused') return false;
        run.status = 'running';
        run.startTime = Date.now();
        await smsg.reply('▶️ *Lari Dilanjutkan!*');
        break;

      case 'stop':
        // Delegasikan ke fungsi stop utama untuk finalisasi, save, dan share
        return await WorkoutPillar.stopActiveSession(smsg, sock);

      default:
        await smsg.reply(
          '❌ Perintah tidak valid selama sesi lari. Gunakan `start`, `pause`, `lanjut`, atau `stop`.'
        );
        break;
    }

    // Jaga sesi tetap aktif kecuali jika dihentikan
    return false;
  },
};
