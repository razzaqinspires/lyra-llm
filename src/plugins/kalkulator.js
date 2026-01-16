// src/plugins/kalkulator.js
// Formatted by Razzaq-Formatter ✨

export default {
  name: 'kalkulator',
  aliases: ['calc', 'hitung'],
  description: 'Melakukan operasi matematika dasar.',

  async execute(sock, smsg, context) {
    const { args, events } = context;

    // --- PENINGKATAN #1: Validasi Input Absolut ---
    // Memastikan pengguna memberikan tiga argumen yang diperlukan.
    if (args.length < 3) {
      return smsg.reply(
        '*Format Perintah Salah*\n\n' +
          'Gunakan: `.kalkulator <operasi> <angka1> <angka2>`\n' +
          'Operasi yang tersedia: `tambah`, `kurang`, `kali`, `bagi`\n\n' +
          '*Contoh:* `.kalkulator kali 7 8`'
      );
    }

    // --- PENINGKATAN #2: Parsing Argumen yang Tangguh ---
    // Mengambil argumen dari array 'args' dan mengonversi angka.
    const operation = args[0].toLowerCase();
    const operand1 = parseFloat(args[1]);
    const operand2 = parseFloat(args[2]);

    // Memastikan angka yang dimasukkan valid.
    if (isNaN(operand1) || isNaN(operand2)) {
      return smsg.reply(
        'Argumen angka tidak valid. Pastikan Anda memasukkan angka yang benar.'
      );
    }

    let result;
    switch (operation) {
      case 'tambah':
      case '+':
        result = operand1 + operand2;
        break;
      case 'kurang':
      case '-':
        result = operand1 - operand2;
        break;
      case 'kali':
      case '*':
        result = operand1 * operand2;
        break;
      case 'bagi':
      case '/':
        // --- PENINGKATAN #3: Penanganan Kasus Khusus (Division by Zero) ---
        if (operand2 === 0) {
          return smsg.reply(
            'Kesalahan matematis: Tidak dapat melakukan pembagian dengan nol.'
          );
        }
        result = operand1 / operand2;
        break;
      default:
        return smsg.reply(
          'Operasi tidak valid. Gunakan: tambah (+), kurang (-), kali (*), atau bagi (/).'
        );
    }

    await smsg.reply(
      `Hasil dari ${operand1} ${operation} ${operand2} adalah: *${result}*`
    );

    // Memancarkan event dengan benar dari objek 'context'
    events.emit('featureUsed', {
      user: smsg.sender,
      feature: 'kalkulator',
      result,
    });
  },
};
