// Formatted by Razzaq-Formatter ✨

export default {
  name: 'owner',
  aliases: ['creator', 'pemilik'],
  args: [],

  access: {
    api: [],
    source: [],
  },

  permissions: {
    apply: [],
    do: { text: null, image: null },
  },

  async execute(sock, smsg, { collection }) {
    const owners = Array.isArray(collection.owner)
      ? collection.owner
      : [collection.owner];

    if (!owners || owners.length === 0) {
      return smsg.reply('Maaf, kontak owner belum dikonfigurasi.');
    }

    await smsg.reply(
      `Berikut adalah kontak developer/owner dari Lyra AI. Silakan simpan...`
    );

    const vcards = owners.map((ownerNumber, index) => {
      const sanitizedNumber = ownerNumber.replace(/[^0-9]/g, '');

      const displayNumber = `+${sanitizedNumber.slice(0, 2)} ${sanitizedNumber.slice(2, 5)}-${sanitizedNumber.slice(5, 9)}-${sanitizedNumber.slice(9)}`;

      const vcard =
        `BEGIN:VCARD\n` +
        `VERSION:3.0\n` +
        `FN:Owner Lyra AI ${index + 1}\n` +
        `ORG:Lyra AI Project;\n` +
        `TEL;type=CELL;type=VOICE;waid=${sanitizedNumber}:${displayNumber}\n` +
        `END:VCARD`;

      return {
        displayName: `Owner Lyra AI ${index + 1}`,
        vcard: vcard,
      };
    });

    await sock.sendMessage(smsg.chat, {
      contacts: {
        displayName: `${vcards.length} Kontak Owner`,
        contacts: vcards,
      },
    });
  },
};
