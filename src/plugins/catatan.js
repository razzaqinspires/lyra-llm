// Formatted by Razzaq-Formatter ✨

export default {
  name: 'catatan',
  aliases: ['note', 'keep'],
  args: ['<note>'],
  access: {
    api: [],
    source: [],
  },
  permissions: {
    apply: [],
    do: { text: null, image: null },
  },

  async execute(sock, smsg, context) {
    const { args, db, events } = context;
    const note = args.join(' ');

    if (!note) {
      return await smsg.reply('Mohon cantumkan catatan.');
    }

    try {
      const noteId = await db.notes.insert({ text: note, user: smsg.sender });

      await smsg.reply(
        `Catatan tersimpan dengan ID: ${noteId}. \nIsi: ${note}`
      );

      events.emit('featureUsed', {
        user: smsg.sender,
        feature: 'catatan',
        noteId,
      });
    } catch (error) {
      await smsg.reply(
        'Terjadi kesalahan saat menyimpan catatan. Mohon coba lagi.'
      );
      console.error('[Catatan] Kesalahan saat menyimpan catatan:', error);
    }
  },

  async call(sock, smsg, context) {},
};
