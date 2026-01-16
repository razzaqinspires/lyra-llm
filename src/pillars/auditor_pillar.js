// Formatted by Razzaq-Formatter ✨

let sockInstance = null;
let warRoomJid = null;

function initialize(sock, jid) {
  sockInstance = sock;
  warRoomJid = jid;
  if (warRoomJid) {
    console.log(
      `[Auditor] Pilar Auditor aktif. Semua laporan akan dikirim ke: ${warRoomJid}`
    );
    report(
      'Pilar Auditor telah diinisialisasi dan terhubung ke ruang rapat ini. Sistem aktif.'
    );
  } else {
    console.log(
      '[Auditor] Pilar Auditor siaga (tidak ada ruang rapat yang dikonfigurasi).'
    );
  }
}

async function report(message) {
  if (!sockInstance || !warRoomJid) {
    return;
  }

  try {
    const formattedMessage = `*Laporan Aktivitas Lyra AI* 📝\n\n${message}`;
    await sockInstance.sendMessage(warRoomJid, {
      text: formattedMessage,
    });
  } catch (e) {
    console.error(
      `[Auditor] Gagal mengirim laporan ke Ruang Rapat:`,
      e.message
    );
  }
}

async function reportWith(specificSock, message) {
  if (!specificSock || !warRoomJid) return;
  try {
    const formattedMessage = `*Laporan Aktivitas Lyra AI* 📝\n\n${message}`;
    await specificSock.sendMessage(warRoomJid, {
      text: formattedMessage,
    });
  } catch (e) {
    console.error(`[Auditor] Gagal mengirim laporan (reportWith):`, e.message);
  }
}

export default { initialize, report, reportWith };
