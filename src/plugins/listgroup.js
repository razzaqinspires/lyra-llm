// src/plugins/listgroup.js

export default {
  name: 'listgroup',
  aliases: ['listgc', 'gruplist'],
  description: 'Menampilkan daftar semua grup di mana Lyra menjadi anggota.',
  category: 'owner',
  permission: 'owner',

  args: [],
  access: { api: [], source: [] },

  async execute(sock, smsg, context) {
    try {
      await smsg.react('📊');

      // Mengambil data semua grup di mana bot adalah partisipan
      const groups = await sock.groupFetchAllParticipating();
      const groupArray = Object.values(groups);

      if (groupArray.length === 0) {
        return smsg.reply('Saat ini saya tidak berada di dalam grup mana pun.');
      }

      let responseText = `*PROTOKOL SENSUS GRUP*\n\n`;
      responseText += `Saya saat ini berada di *${groupArray.length}* grup:\n\n`;

      // Urutkan grup berdasarkan jumlah anggota, dari yang terbanyak
      groupArray.sort(
        (a, b) => (b.participants?.length || 0) - (a.participants?.length || 0)
      );

      groupArray.forEach((group, index) => {
        const groupName = group.subject;
        const memberCount = group.participants?.length || 'N/A';
        responseText += `${index + 1}. *${groupName}*\n`;
        responseText += `   - Anggota: ${memberCount}\n`;
        responseText += `   - ID: \`${group.id}\`\n\n`;
      });

      await smsg.reply(responseText);
    } catch (error) {
      console.error('[ListGroupPlugin] Error:', error);
      await smsg.reply(
        'Terjadi kesalahan internal saat mencoba mengambil daftar grup.'
      );
    }
  },
};
