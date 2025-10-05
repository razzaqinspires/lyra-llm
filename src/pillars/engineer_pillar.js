// Formatted by Razzaq-Formatter ✨

import llmProvider from '../lib/llmProvider.js';
import fs from 'fs/promises';
import path from 'path';

function createPlan(spec) {
  return `Laporan Penerimaan Tugas:\nSpesifikasi diterima. Rencana implementasi: Studi dependensi, studi konteks internal, fase pengembangan.`;
}

async function generateCodeFromSpec(spec) {
  const prompt = `Berdasarkan spesifikasi berikut, buatkan kode plugin lengkap untuk Lyra AI:\n\n${spec}`;
  const code = await llmProvider.generate(prompt, 'code_generation');

  const fileName = 'fitur_baru.js';
  return { code, fileName };
}

async function writeFileToSystem(fileName, code) {
  const filePath = path.join(process.cwd(), 'src', 'plugins', fileName);
  await fs.writeFile(filePath, code);
}

export default {
  createPlan,
  generateCodeFromSpec,
  writeFileToSystem,
};
