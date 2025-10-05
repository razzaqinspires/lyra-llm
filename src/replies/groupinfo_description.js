// Formatted by Razzaq-Formatter ✨

export default {
  key: 'groupinfo_description',

  async execute(smsg, sessionData) {
    if (smsg.text.toLowerCase().trim() === 'deskripsi') {
      const fullDesc = sessionData.description;
      await smsg.reply(`*Deskripsi Lengkap Grup:*\n\n${fullDesc}`);
      return true;
    }
    return false;
  },
};
