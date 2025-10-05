// ./src/pillars/workout_pillar.js (Otak Kebugaran Lyra AI)
import SocialCore from '../core/social_core.js';
import llmProvider from '../lib/llmProvider.js';
import { addJob } from '../core/jobQueue.js';
import Auditor from './auditor_pillar.js';
import config from '../database/config/config.js';

// --- FUNGSI-FUNGSI HELPER ---

/**
 * Memformat durasi dari milidetik menjadi string yang mudah dibaca.
 * @param {number} ms Milidetik
 * @returns {string}
 */
function formatDuration(ms) {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  let result = '';
  if (hours > 0) result += `${hours} jam, `;
  if (minutes > 0) result += `${minutes} menit, `;
  result += `${seconds} detik`;
  return result;
}

/**
 * Memperbarui rekor pribadi (Personal Bests) pengguna setelah latihan.
 */
function updatePersonalBests(userProfile, summary) {
  const pb = userProfile.workout.personalBests || {};
  let newRecord = false;
  if (summary.type.toLowerCase().includes('lari') && summary.details.duration) {
    if (!pb.longestRun || summary.details.duration > pb.longestRun.duration) {
      pb.longestRun = {
        duration: summary.details.duration,
        date: summary.date,
      };
      newRecord = true;
    }
  }
  if (newRecord) {
    Auditor.report(
      `🏆 Pengguna ${userProfile.profile.name || userProfile.pushName} mencetak rekor pribadi baru!`
    );
  }
  userProfile.workout.personalBests = pb;
}

/**
 * Membagikan hasil latihan ke grup komunitas jika diaktifkan.
 */
async function maybeShareToGroup(userProfile, summary, sock) {
  if (!userProfile.profile.shareWorkout) return;
  const groupId = config.WORKOUT_GROUP_ID;
  if (!groupId) return;

  let text = `🏆 *Laporan Latihan dari ${userProfile.profile.name || userProfile.pushName}* 🏆\n\n`;
  text += `Dia baru saja menyelesaikan latihan *${summary.type}*!\n`;
  text += `⏱️ Durasi: *${formatDuration(summary.details.duration)}*.\n\n`;
  text += `Beri dia semangat! 🔥`;
  try {
    await sock.sendMessage(groupId, { text });
  } catch (e) {
    console.error(`[WorkoutPillar] Gagal share ke grup workout:`, e);
  }
}

// --- FUNGSI-FUNGSI UTAMA YANG DIEKSPOR ---

/**
 * Memulai hub utama olahraga, menampilkan menu pilihan.
 */
async function startWorkoutHub(smsg, session) {
  const userProfile = SocialCore.getUserProfile(smsg.sender);
  if (userProfile.workout.currentSession) {
    return smsg.reply(
      `⚠️ Anda memiliki sesi *${userProfile.workout.currentSession.type}* yang aktif. Selesaikan atau batalkan dulu dengan \`.workout stop\`.`
    );
  }

  let text =
    '🏋️ *Hub Olahraga Lyra AI*\n\nPilih aktivitas dengan membalas pesan ini:\n\n';
  text += '1. 🏃 Mulai Latihan Hari Ini (Sesuai Jadwal)\n';
  text += '2. 💪 Mulai Latihan Kalistenik (Rutin Baru dari AI)\n';
  text += '3. 🏆 Lihat Rekor Pribadi (Personal Bests)\n\n';

  await smsg.reply(text);
  session[smsg.chat] = { expecting: 'workout_hub_selection' };
}

/**
 * Menampilkan rekor pribadi (Personal Bests) pengguna.
 */
async function showPersonalBests(smsg) {
  const userProfile = SocialCore.getUserProfile(smsg.sender);
  const pb = userProfile.workout.personalBests || {};
  let txt = '🏆 *Personal Bests*\n\n';
  if (pb.longestRun) {
    txt += `• 🏃 Lari Terlama: *${formatDuration(pb.longestRun.duration)}*\n   (${new Date(pb.longestRun.date).toLocaleDateString('id-ID')})\n`;
  }
  // Tambahkan tampilan PB lain di sini
  if (Object.keys(pb).length === 0)
    txt += 'Belum ada data. Mulai latihan dulu! 💪';
  await smsg.reply(txt);
}

/**
 * Menghentikan sesi latihan yang sedang aktif.
 */
async function stopActiveSession(smsg, sock) {
  const userProfile = SocialCore.getUserProfile(smsg.sender);
  const sessionData = userProfile.workout.currentSession;

  if (!sessionData) {
    await smsg.reply('⚠️ Tidak ada sesi latihan aktif untuk dihentikan.');
    return true; // Sesi memang tidak ada, jadi anggap selesai.
  }

  // Hitung durasi final jika sesi sedang berjalan
  if (sessionData.status === 'running') {
    sessionData.totalTime += Date.now() - sessionData.startTime;
  }
  if (sessionData.type === 'Kalistenik') {
    sessionData.totalTime = Date.now() - sessionData.startTime;
  }

  const summary = {
    date: new Date().toISOString(),
    type: sessionData.type,
    details: {
      duration: sessionData.totalTime || 0,
      routine: sessionData.routine || null,
    },
  };

  // Hanya simpan history jika durasi signifikan
  if (summary.details.duration > 10000) {
    // lebih dari 10 detik
    userProfile.workout.history.push(summary);
    updatePersonalBests(userProfile, summary);
    maybeShareToGroup(userProfile, summary, sock);
  }

  // Hapus sesi saat ini
  userProfile.workout.currentSession = null;
  await smsg.reply(`🚫 Sesi *${sessionData.type}* telah dihentikan.`);

  // --- PENINGKATAN ---
  // Kembalikan 'true' untuk memberitahu handler agar menghapus sesi dari memori.
  return true;
}

async function startScheduledWorkout(smsg, sock, session) {
  const userProfile = SocialCore.getUserProfile(smsg.sender);
  const plan = userProfile.workout.weeklyPlan;

  if (!plan || !plan.days || plan.currentDay >= plan.days.length) {
    await smsg.reply(
      'Rencana latihan Anda untuk minggu ini belum dibuat atau sudah selesai. Saya akan membuatkan yang baru untuk besok.'
    );
    addJob('plan_weekly_workouts', { userId: smsg.sender }); // Picu pembuatan rencana baru
    return;
  }

  const todayWorkout = plan.days[plan.currentDay];
  await smsg.reply(
    `Sesuai jadwal, latihan Anda hari ini adalah *${todayWorkout.type}* selama *${todayWorkout.duration} menit*.`
  );

  // Asumsi latihan terjadwal adalah lari. Bisa diperluas di masa depan.
  await startGuidedRunningSession(smsg, sock, session, todayWorkout);
}

async function startCalisthenicsSession(smsg, sock, session) {
  await smsg.reply(
    '🏋️ Mempersiapkan sesi kalistenik baru dari AI, mohon tunggu...'
  );
  const userProfile = SocialCore.getUserProfile(smsg.sender);

  try {
    const prompt = `Buat sebuah rencana latihan kalistenik singkat untuk pemula, terdiri dari 3-4 gerakan. Untuk setiap gerakan, tentukan nama ('exercise'), jumlah set ('sets'), jumlah repetisi ('reps'), dan durasi istirahat dalam detik ('rest'). Balas HANYA dengan format JSON: {"routine": [...]}`;
    const response = await llmProvider.generate(prompt, 'workout_plan');
    const routinePlan = JSON.parse(response.match(/\{[\s\S]*\}/)[0]);

    userProfile.workout.currentSession = {
      type: 'Kalistenik',
      startTime: Date.now(),
      routine: routinePlan.routine,
      currentExerciseIndex: 0,
      currentSet: 1,
      status: 'ready',
    };

    const firstExercise = routinePlan.routine[0];
    let initialText = `*Sesi Kalistenik Siap Dimulai*\n\nLatihan pertama: *${firstExercise.exercise}*\nTarget: *${firstExercise.sets} set x ${firstExercise.reps} repetisi*\n\nBalas \`mulai\` untuk memulai set pertama.`;

    await smsg.reply(initialText);
    // --- ATUR SESI UNTUK HANDLER BALASAN ---
    session[smsg.chat] = { expecting: 'calisthenics_session' };
  } catch (e) {
    console.error('[WorkoutPillar] Gagal membuat rencana kalistenik:', e);
    await smsg.reply(
      '❌ Maaf, gagal membuat rencana latihan saat ini. Coba lagi nanti.'
    );
  }
}

async function startGuidedRunningSession(smsg, sock, session, workoutGoal) {
  const userProfile = SocialCore.getUserProfile(smsg.sender);
  userProfile.workout.currentSession = {
    type: 'Lari',
    startTime: 0,
    totalTime: 0,
    status: 'ready',
    goal: workoutGoal,
  };

  let text = `🏃 *Sesi Lari Siap Dimulai*\n\n`;
  text += `Latihan: *${workoutGoal.type || 'Lari Bebas'}*\n`;
  text += `Target: *${workoutGoal.duration ? workoutGoal.duration + ' menit' : 'Tanpa target'}*\n\n`;
  text += 'Balas pesan ini dengan `start` untuk mulai.';

  await smsg.reply(text);
  // --- ATUR SESI UNTUK HANDLER BALASAN ---
  session[smsg.chat] = { expecting: 'workout_running_session' };
}

/**
 * [FUNGSI BARU] Membuat rencana latihan mingguan untuk pengguna. Dipanggil oleh Job Queue.
 */
async function generateWeeklyPlan(userId) {
  const userProfile = SocialCore.getUserProfile(userId);
  if (!userProfile) return;

  console.log(
    `[WorkoutPillar] Membuat rencana latihan mingguan untuk: ${userId}`
  );
  const prompt = `Buat rencana latihan 5 hari untuk seorang pengguna. Fokus pada kardio (lari) dan 1 hari istirahat. Format jawaban HANYA sebagai JSON: {"days": [{"day": 1, "type": "Lari Santai", "duration": 20, "description": "Lari dengan kecepatan stabil untuk membangun stamina."}, ...]}`;

  try {
    const response = await llmProvider.generate(prompt, 'workout_plan');
    const plan = JSON.parse(response.match(/\{[\s\S]*\}/)[0]);

    userProfile.workout.weeklyPlan = {
      ...plan,
      generatedAt: Date.now(),
      currentDay: 0,
    };
    // Tidak perlu save di sini karena SocialCore akan menyimpan secara periodik
  } catch (e) {
    console.error(
      `[WorkoutPillar] Gagal membuat rencana mingguan untuk ${userId}:`,
      e
    );
  }
}

export default {
  startWorkoutHub,
  showPersonalBests,
  stopActiveSession,
  startCalisthenicsSession,
  startScheduledWorkout, // <-- Diekspor
  startGuidedRunningSession, // <-- Diekspor
  generateWeeklyPlan, // <-- Diekspor
};
