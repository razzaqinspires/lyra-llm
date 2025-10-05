// Formatted by Razzaq-Formatter ✨

export default {
  name: 'ping',
  aliases: ['test', 'speed'],
  args: [],

  access: {
    api: [],
    source: [],
  },

  permissions: {
    apply: [],
    do: { text: null, image: null },
  },

  async execute(sock, smsg, db, session, events) {
    const startTime = Date.now();

    const sentMsg = await smsg.reply('Pinging...');

    const latency = Date.now() - startTime;

    await sock.sendMessage(
      smsg.chat,
      {
        text: `Pong! 🏓\nLatensi: ${latency} ms`,
      },
      { edit: sentMsg.key },
    );

    events.emit('featureUsed', {
      user: smsg.sender,
      feature: 'ping',
      latency,
    });
  },

  async call(sock, smsg, db, session, events) {},
};
