// Formatted by Razzaq-Formatter ✨

import { addJob } from '../core/jobQueue.js';
import { parseSimpleDuration } from '../utils/timeParser.js';

async function sendReminder(data) {
  const { sock, targetJid, reminderText } = data;
  const message = `🔔 *Pengingat!* 🔔\n\nAnda meminta saya untuk mengingatkan Anda tentang:\n_"${reminderText}"_`;
  await sock.sendMessage(targetJid, {
    text: message,
  });
}

export default {
  name: 'remind',
  aliases: ['ingatkan'],
  description: 'Menyetel pengingat sederhana.',

  async execute(sock, smsg, { args }) {
    const fullRequest = args.join(' ');
    if (!fullRequest) {
      return smsg.reply(
        'Penggunaan: .ingatkan <durasi> untuk <tugas>\nContoh: .ingatkan 10 menit untuk cek email'
      );
    }

    const durationMatch = fullRequest.match(/(.*?)\s+untuk\s+(.*)/i);
    if (!durationMatch) {
      return smsg.reply(
        'Format salah. Gunakan: .ingatkan <durasi> untuk <tugas>'
      );
    }

    const durationText = durationMatch[1];
    const reminderText = durationMatch[2];

    const duration = parseSimpleDuration(durationText);
    if (!duration) {
      return smsg.reply(
        `Saya tidak mengerti durasi "${durationText}". Coba gunakan "detik", "menit", atau "jam".`
      );
    }

    if (duration.durationMs < 5000) {
      return smsg.reply('Durasi pengingat minimal adalah 5 detik.');
    }

    await smsg.reply(
      `Baik, Profesor. Saya akan mengingatkan Anda tentang "${reminderText}" dalam ${durationText}.`
    );

    setTimeout(() => {
      sendReminder({
        sock: sock,
        targetJid: smsg.sender,
        reminderText: reminderText,
      });
    }, duration.durationMs);
  },
};
