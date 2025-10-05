// ./src/utils/interactive_message_builder.js
/**
 * Menciptakan pesan dengan tombol.
 * @param {string} text Teks utama pesan.
 * @param {Array<object>} buttons Array objek tombol, e.g., [{id: '1', text: 'Pilihan 1'}]
 * @param {string} footer Teks footer.
 * @returns {object} Objek pesan tombol untuk Baileys.
 */
export function createButtonMessage(
  text,
  buttons,
  footer = 'Pilih salah satu opsi di bawah:'
) {
  const buttonMessages = buttons.map((btn, i) => ({
    buttonId: btn.id || `btn_${i + 1}`,
    buttonText: { displayText: btn.text },
    type: 1,
  }));

  return {
    text: text,
    footer: footer,
    buttons: buttonMessages,
    headerType: 1,
  };
}

// Di masa depan, kita bisa tambahkan createListMessage, dll. di sini
