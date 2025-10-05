// ./src/replies/calisthenics_session.js
import SocialCore from '../core/social_core.js';
import WorkoutPillar from '../pillars/workout_pillar.js';

export default {
  key: 'calisthenics_session',
  async execute(smsg, sessionData, { sock, session }) {
    const cmd = smsg.text.toLowerCase().trim();
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const currentSess = userProfile.workout.currentSession;

    // Validasi: Hentikan jika sesi sudah tidak valid
    if (!currentSess || currentSess.type !== 'Kalistenik') {
      await smsg.reply(
        'Sesi latihan kalistenik Anda sepertinya sudah tidak valid. Silakan mulai lagi dengan perintah `.workout`.'
      );
      return true;
    }

    const currentExercise =
      currentSess.routine[currentSess.currentExerciseIndex];

    if (cmd === 'mulai' || cmd === 'lanjut') {
      if (currentSess.status === 'exercising') {
        await smsg.reply(
          '⚠️ Anda sedang dalam set. Balas `selesai` jika sudah.'
        );
        return false;
      }
      currentSess.status = 'exercising';
      await smsg.reply(
        `🔁 *Latihan:* ${currentExercise.exercise}\n*Set ${currentSess.currentSet}/${currentExercise.sets}* — Target: ${currentExercise.reps}.\n\nSetelah selesai, balas \`selesai\`. Untuk membatalkan, balas \`stop\`.`
      );
    } else if (cmd === 'selesai') {
      if (currentSess.status !== 'exercising') {
        await smsg.reply('⚠️ Mulai set dulu dengan `mulai` atau `lanjut`.');
        return false;
      }

      if (currentSess.currentSet < currentExercise.sets) {
        currentSess.currentSet++;
        currentSess.status = 'resting';
        await smsg.reply(
          `✅ Set ${currentSess.currentSet - 1} selesai! Istirahat selama *${currentExercise.rest} detik*.\n\nSaya akan ingatkan jika sudah selesai. Balas 'lanjut' jika siap lebih awal.`
        );

        // Set timeout untuk pengingat istirahat
        setTimeout(async () => {
          const latestProfile = SocialCore.getUserProfile(smsg.sender);
          if (latestProfile.workout.currentSession?.status === 'resting') {
            await sock.sendMessage(smsg.chat, {
              text: `⏱️ Waktu istirahat selesai! Siap untuk Set ${currentSess.currentSet}? Balas \`lanjut\`.`,
            });
          }
        }, currentExercise.rest * 1000);
      } else {
        currentSess.currentExerciseIndex++;
        if (currentSess.currentExerciseIndex < currentSess.routine.length) {
          currentSess.currentSet = 1;
          currentSess.status = 'ready';
          const nextExercise =
            currentSess.routine[currentSess.currentExerciseIndex];
          await smsg.reply(
            `🔥 Kerja bagus! Latihan *${currentExercise.exercise}* selesai.\n\nLatihan berikutnya: *${nextExercise.exercise}*\nTarget: *${nextExercise.sets} set x ${nextExercise.reps} repetisi*\n\nBalas 'mulai'.`
          );
        } else {
          await smsg.react('🎉');
          return await WorkoutPillar.stopActiveSession(smsg, sock);
        }
      }
    } else if (cmd === 'batal' || cmd === 'stop') {
      return await WorkoutPillar.stopActiveSession(smsg, sock);
    } else {
      await smsg.reply(
        '❌ Perintah tidak valid selama sesi kalistenik. Gunakan `mulai`, `selesai`, `lanjut`, atau `stop`.'
      );
    }

    // Jaga sesi tetap aktif
    return false;
  },
};
