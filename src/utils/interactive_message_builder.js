// src/utils/interactive_message_builder.js
// Placeholder - Implementasi sesungguhnya bergantung pada kebutuhan GamePillar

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

// Ekspor createListMessage KOSONG untuk saat ini agar impor tidak gagal
export function createListMessage(content) {
  console.warn(
    '[InteractiveMsgBuilder] createListMessage belum diimplementasikan sepenuhnya.'
  );
  // Kembalikan struktur pesan teks biasa sebagai fallback
  let text = content.title + '\n\n' + content.text + '\n\nSections:\n';
  content.sections.forEach((section) => {
    text += `*${section.title}*\n`;
    section.rows.forEach((row) => {
      text += `- ${row.title}\n`;
    });
    text += '\n';
  });
  return { text: text + '(List belum aktif)' };
}
