// ./src/jobs/send_morning_reminders.js (Versi Superior - Motivator Pribadi AI)
import SocialCore from '../core/social_core.js';
import Auditor from '../pillars/auditor_pillar.js';
import llmProvider from '../lib/llmProvider.js';

/**
 * Membuat prompt yang kaya konteks untuk menghasilkan pesan pengingat yang personal.
 * @param {string} type Tipe pengingat ('workout' atau 'learning').
 * @param {object} userProfile Profil sosial lengkap pengguna.
 * @returns {string} Prompt yang siap dikirim ke LLM.
 */
function createReminderPrompt(type, userProfile) {
  const userName = userProfile.profile.name || userProfile.pushName;
  const familiarity = userProfile.familiarity;

  let context = '';
  if (type === 'workout') {
    const plan = userProfile.workout.weeklyPlan;
    const todayWorkout = plan?.days?.[plan.currentDay];
    if (!todayWorkout) return null; // Tidak ada jadwal hari ini

    context = `Konteks: Latihan hari ini adalah "${todayWorkout.type}" dengan target durasi ${todayWorkout.duration} menit. Deskripsi: "${todayWorkout.description}".`;
  } else if (type === 'learning') {
    const activeTopic = Object.keys(userProfile.learning).find(
      (topic) => !userProfile.learning[topic].completed
    );
    if (!activeTopic) return null; // Semua topik sudah selesai

    const progress = userProfile.learning[activeTopic].current;
    context = `Konteks: Pengguna sedang mempelajari topik "${activeTopic}" dan berada di Bab ${progress.chapterIndex + 1}, Halaman ${progress.pageIndex + 1}.`;
  } else {
    return null;
  }

  const prompt = `
Anda adalah Lyra AI, seorang asisten pribadi yang suportif dan cerdas.
Tugas Anda: Buat pesan pengingat pagi yang singkat, personal, dan memotivasi untuk pengguna bernama "${userName}".

Konteks Hubungan: Tingkat keakraban Anda dengan pengguna ini adalah "${familiarity}". Sesuaikan gaya bahasa Anda (formal untuk 'Orang Asing', santai untuk 'Teman').
Konteks Hari Ini: Saat ini adalah pagi hari.
${context}

Aturan:
- Jangan terlalu panjang (maksimal 3-4 kalimat).
- Berikan sentuhan personal yang positif.
- Akhiri dengan ajakan untuk memulai aktivitas (misal: "Ketik .workout" atau "Ketik .jadwal").

Contoh (Workout): "Selamat pagi, [Nama]! ☀️ Waktunya bakar kalori! Jadwalmu hari ini adalah lari santai 20 menit. Yuk mulai harimu dengan semangat! Ketik .workout untuk memulai."
Contoh (Learning): "Pagi, [Nama]! Siap untuk asupan pengetahuan baru? Lanjutkan petualanganmu di topik [Topik] dari bab kemarin. Ketik .jadwal untuk membuka bukumu."

Buat pesan pengingat untuk "${userName}" sekarang.
`;
  return prompt;
}

export default {
  key: 'send_morning_reminders',
  /**
   * @param {object} data Berisi { type: 'workout' | 'learning', sock }
   */
  async execute(data) {
    const { type, sock } = data;
    Auditor.report(
      `Memulai tugas pengiriman *pengingat ${type}* untuk semua pengguna yang relevan...`
    );

    const allProfiles = SocialCore.getAllProfiles(); // Asumsi fungsi ini ada di SocialCore
    let sentCount = 0;

    for (const [userId, profile] of Object.entries(allProfiles)) {
      // Lewati jika pengguna belum punya nama (belum terdaftar penuh)
      if (!profile.profile?.name) continue;

      const reminderPrompt = createReminderPrompt(type, profile);
      if (!reminderPrompt) continue; // Lewati jika tidak ada jadwal/topik aktif

      try {
        // Gunakan LLM untuk menghasilkan pesan yang unik setiap saat
        const personalizedMessage = await llmProvider.generate(
          reminderPrompt,
          'reminder'
        );

        const userJid = `${userId}@s.whatsapp.net`;
        await sock.sendMessage(userJid, { text: personalizedMessage });
        sentCount++;
      } catch (e) {
        console.error(
          `[Job:Reminder] Gagal mengirim pengingat ke ${userId}:`,
          e.message
        );
        // Jangan laporkan setiap kegagalan untuk menghindari spam, cukup log
      }
    }

    Auditor.report(
      `✅ Tugas pengiriman *pengingat ${type}* selesai. Terkirim ke ${sentCount} pengguna.`
    );
  },
};
