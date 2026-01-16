// Formatted by Razzaq-Formatter ✨

import { VM } from 'vm2';

export default {
  name: 'sandbox',
  aliases: ['run', 'eval_safe'],
  permission: 'owner',
  description:
    'Mengeksekusi kode JavaScript di dalam lingkungan sandbox yang aman.',

  async execute(sock, smsg, { args }) {
    const codeToExecute = args.join(' ');
    if (!codeToExecute) {
      return smsg.reply('Masukkan kode JavaScript yang ingin dieksekusi.');
    }

    const vm = new VM({
      timeout: 5000,
      sandbox: {
        console: {
          log: (...args) => {},
        },
      },
      eval: false,
      wasm: false,
      allowAsync: true,
    });

    await smsg.reply('Mengeksekusi kode di dalam sandbox terisolasi...');

    try {
      const result = await vm.run(codeToExecute);
      const output =
        result === undefined
          ? 'Eksekusi selesai tanpa output.'
          : JSON.stringify(result, null, 2);

      return smsg.reply(`*✅ Hasil Eksekusi:*\n\`\`\`\n${output}\n\`\`\``);
    } catch (error) {
      return smsg.reply(
        `*❌ Eksekusi Gagal:*\n\`\`\`\n${error.message}\n\`\`\``
      );
    }
  },
};
