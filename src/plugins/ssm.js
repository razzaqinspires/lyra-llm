// Formatted by Razzaq-Formatter ✨

export default {
  name: 'ssm',
  aliases: ['ssm-test'],
  args: [],

  access: {
    api: [],
    source: [],
  },

  permissions: {
    apply: [],
    do: { text: null, image: null },
  },

  // --- PENINGKATAN: Tanda Tangan Fungsi Diperbaiki ---
  async execute(sock, smsg, context) {
    // 'events' sekarang di-destrukturisasi dengan benar dari 'context'
    const { events } = context;

    const startTime = performance.now();

    const sentMsg = await smsg.reply('SSM TSS in progress...');

    const processingTime = 1000 + 500;
    await new Promise((resolve) => setTimeout(resolve, processingTime));

    const latency = performance.now() - startTime;

    // Mengedit pesan awal untuk respons yang lebih bersih
    await sock.sendMessage(
      smsg.chat,
      {
        text: `SSM TSS completed! 🎉\nProcessing Time: ${processingTime} ms\nTotal Latency: ${latency.toFixed(2)} ms`,
      },
      { edit: sentMsg.key }
    ); // Gunakan edit

    events.emit('featureUsed', {
      user: smsg.sender,
      feature: 'ssm',
      processingTime,
      latency,
    });
  },

  async call(sock, smsg, context) {},
};
