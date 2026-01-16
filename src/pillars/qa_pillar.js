// Formatted by Razzaq-Formatter ✨

import { addJob } from '../core/jobQueue.js';
import Auditor from './auditor_pillar.js';
import llmProvider from '../lib/llmProvider.js';
import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';
import { extractCode } from '../utils/parser_utils.js';

const execAsync = util.promisify(exec);

async function generateAndRunTests(featureName, filePath) {
  try {
    Auditor.report(
      `*Pilar QA* memulai pembuatan unit test untuk: \`${featureName}\`.`
    );
    const pluginCode = await fs.readFile(filePath, 'utf-8');

    const prompt = `Anda adalah seorang QA Engineer AI. Tugas Anda adalah menulis file unit test lengkap menggunakan framework 'jest' untuk kode plugin berikut. Buat mock untuk objek 'smsg' dan 'sock'. Tes harus memverifikasi setidaknya satu skenario sukses dan satu skenario gagal (misal: input salah). Balas HANYA dengan blok kode.
--- KODE UNTUK DITES ---
\`\`\`javascript
${pluginCode}
\`\`\`
--- FILE TEST JEST ---`;

    const testCodeRaw = await llmProvider.generate(prompt, 'code_generation');

    const testCode = extractCode(testCodeRaw);

    if (!testCode) {
      throw new Error('AI gagal menghasilkan kode tes yang valid.');
    }

    const testDir = path.join(process.cwd(), 'tests');
    await fs.mkdir(testDir, { recursive: true });
    const testPath = path.join(testDir, `${featureName}.test.js`);
    await fs.writeFile(testPath, testCode, 'utf-8');
    Auditor.report(
      `Unit test untuk \`${featureName}\` berhasil dibuat. Memulai eksekusi tes...`
    );

    const { stdout, stderr } = await execAsync(`npx jest ${testPath}`);

    if (stderr && !stderr.includes('PASS')) {
      throw new Error(stderr);
    }

    Auditor.report(
      `✅ Tes untuk \`${featureName}\` LULUS.\n\`\`\`${stdout}\`\`\``
    );
    await fs.unlink(testPath);
  } catch (e) {
    Auditor.report(
      `❌ Tes untuk \`${featureName}\` GAGAL.\n*Error:* ${e.message}\n\nMemulai siklus perbaikan diri...`
    );
    addJob('initiate_self_repair', {
      error: `Test failed for ${featureName}: ${e.message}`,
      origin: `QA Pillar Test for ${featureName}`,
    });
  }
}

export default { generateAndRunTests };
