// src/pillars/resource_agent_pillar.js
import fs from 'fs/promises';
import path from 'path';
import llmProvider from '../lib/llmProvider.js';
import { extractJson } from '../utils/parser_utils.js';

const MATRIX_PATH = path.join(
  process.cwd(),
  'src',
  'database',
  'data',
  'resource_matrix.json'
);

/**
 * Menganalisis kode plugin untuk menemukan dan mendaftarkan dependensi API baru.
 * @param {string} pluginCode - Kode sumber dari plugin baru.
 */
async function analyzeAndRegisterNewAPIs(pluginCode) {
  const matrix = JSON.parse(await fs.readFile(MATRIX_PATH, 'utf-8'));
  const existingAPIs = Object.keys(matrix);

  const prompt = `
Anda adalah seorang AI Arsitek yang menganalisis kode. Kode berikut adalah sebuah plugin baru.
Identifikasi semua API eksternal yang dipanggil. Abaikan API internal seperti 'openai', 'groq', 'gemini' yang sudah terdaftar.
Fokus pada domain atau layanan baru yang diakses melalui 'fetch' atau library seperti 'axios'.

Kode:
\`\`\`javascript
${pluginCode}
\`\`\`

Jika Anda menemukan API baru, balas HANYA dengan format JSON:
{"found_new_api": true, "api_name": "nama-api-unik", "api_type": "endpoint", "status_endpoint": "https://api.example.com/status"}
Jika tidak, balas dengan:
{"found_new_api": false}
`;

  const response = await llmProvider.generate(prompt, 'analysis');
  const result = extractJson(response);

  if (
    result &&
    result.found_new_api &&
    !existingAPIs.includes(result.api_name)
  ) {
    console.log(
      `[ResourceAgent] API baru terdeteksi: ${result.api_name}. Menambahkan ke Matriks...`
    );
    matrix[result.api_name] = {
      type: result.api_type,
      status_endpoint: result.status_endpoint || null,
      status: 'unknown',
      last_checked: null,
    };
    await fs.writeFile(MATRIX_PATH, JSON.stringify(matrix, null, 2));
    return true;
  }
  return false;
}

export default { analyzeAndRegisterNewAPIs };
