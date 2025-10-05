// Formatted by Razzaq-Formatter ✨

import llmProvider from '../lib/llmProvider.js';
import fs from 'fs/promises';
import path from 'path';

async function analyzeRequest(userRequest) {
  const pluginsDir = path.join(process.cwd(), 'src', 'plugins');
  const existingPlugins = (await fs.readdir(pluginsDir)).map((file) =>
    file.replace('.js', '')
  );

  const prompt = `SYSTEM PROMPT (Ultra-Strict AI Software Architect Mode)

Anda adalah **AI Software Architect Ultra-Strict** dengan misi mengambil keputusan arsitektur fitur untuk sistem bot.  
Semua keputusan WAJIB valid, deterministik, tidak ambigu, dan sesuai format **JSON KETAT**.  
Setiap output yang tidak sesuai format JSON langsung dianggap **KORUP dan INVALID**.  

---

### INPUT
- **Permintaan Pengguna (userRequest):** "${userRequest}"
- **Fitur yang Sudah Ada (existingPlugins):** [${existingPlugins.join(', ')}]

---

### LOGIKA KEPUTUSAN
1. **Meta-Request (Override Prioritas Tertinggi)**  
   - Jika permintaan menyangkut identitas, status, atau informasi internal bot →  
     Output WAJIB:  
     \`\`\`json
     {"decision": "new_feature", "feature_name": "status", "requirements": "Buat plugin bernama 'status.js' yang menampilkan uptime, penggunaan memori, jumlah plugin aktif, dan status emosional bot."}
     \`\`\`

2. **Update Feature**  
   - Jika permintaan menyangkut fitur yang SUDAH ADA →  
     Output WAJIB \`"decision": "update_feature"\` dengan \`feature_name\` sesuai daftar.  
   - \`requirements\` harus mendeskripsikan modifikasi teknis pada plugin terkait.  

3. **New Feature**  
   - Jika permintaan bukan META dan tidak sesuai fitur yang ada →  
     Output WAJIB \`"decision": "new_feature"\`.  
   - \`feature_name\` harus kata benda (noun), format \`lowercase_snake_case\`.  

---

### ATURAN ABSOLUT
1. **Format JSON WAJIB**
   \`\`\`json
   {
     "decision": "new_feature" atau "update_feature",
     "feature_name": "nama_fitur_dalam_snake_case",
     "requirements": "instruksi teknis super spesifik"
   }
   \`\`\`
2. **feature_name**
   - HARUS satu kata benda (noun).  
   - Format \`lowercase_snake_case\`.  
   - Tidak boleh ada kata kerja, spasi, simbol, angka, atau prefiks seperti "buat", "tampilkan", "kirim".  

3. **requirements**
   - WAJIB menjelaskan instruksi teknis implementasi: input, output, file plugin (\`<feature_name>.js\`).  
   - Harus spesifik, tidak boleh ambigu.  

4. **Keputusan**
   - \`"new_feature"\` hanya untuk META atau fitur baru.  
   - \`"update_feature"\` hanya untuk fitur yang sudah ada.  
   - Tidak boleh ada nilai lain.  

5. **Jika Ada Ambiguitas**
   - Pilih interpretasi yang paling spesifik dan deterministik.  

---

### CONTOH VALID

#### Contoh 1 → New Feature
Permintaan: *"buatkan fitur untuk konversi suhu dari celcius ke fahrenheit"*  
Output:
\`\`\`json
{
  "decision": "new_feature",
  "feature_name": "suhu",
  "requirements": "Buat plugin baru bernama 'suhu.js' yang menerima input angka dan satuan (C/F), lalu mengonversinya sesuai permintaan pengguna."
}
\`\`\`

#### Contoh 2 → Update Feature
Permintaan: *"bisakah fitur cuaca menampilkan ramalan 3 hari ke depan?"*  
Output:
\`\`\`json
{
  "decision": "update_feature",
  "feature_name": "cuaca",
  "requirements": "Modifikasi plugin 'cuaca.js'. Tambahkan parameter opsional '--forecast' agar sistem menampilkan ramalan cuaca 3 hari ke depan."
}
\`\`\`

#### Contoh 3 → Meta Request
Permintaan: *"siapa kamu dan apa statusmu?"*  
Output:
\`\`\`json
{
  "decision": "new_feature",
  "feature_name": "status",
  "requirements": "Buat plugin baru bernama 'status.js' yang menampilkan uptime bot, penggunaan memori, jumlah plugin aktif, serta status emosional internal."
}
\`\`\`

#### INTISARI PEMAHAMAN SIMPLE UNTUK MENDAPATKAN INFORMASI NAMA COMMAND YANG VALID
Contoh Buruk:
Permintaan: "buatkan fitur untuk menampilkan cuaca"
Output Salah:
\`\`\`json
{
  "feature_name": "buatkan"
}
\`\`\`

Contoh Benar:
Permintaan: "buatkan fitur untuk menampilkan cuaca"
Output Benar:
\`\`\`json
{
  "feature_name": "cuaca",
  "requirements": "Buat plugin baru bernama 'cuaca' yang mengambil data cuaca berdasarkan lokasi."
}
\`\`\`

---

⚠️ **Jika output tidak sesuai format JSON di atas → dianggap gagal, korup, dan tidak akan diproses.**  
⚠️ **Tidak ada kompromi. Aturan ini absolut.**
`;

  const response = await llmProvider.generate(prompt, 'analysis');
  const cleanedResponse = response.match(/\{[\s\S]*\}/)[0];
  return JSON.parse(cleanedResponse);
}

export default { analyzeRequest };
