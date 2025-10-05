// src/plugins/refactor.js
import fs from 'fs/promises';
import path from 'path';
import llmProvider from '../lib/llmProvider.js';
import { extractCode } from '../utils/parser_utils.js';

const PLUGINS_DIR = path.join(process.cwd(), 'src', 'plugins');

async function refactorPlugin(pluginName, smsg) {
    const filePath = path.join(PLUGINS_DIR, `${pluginName}.js`);
    try {
        await smsg.reply(`Menganalisis \`${pluginName}.js\`...`);
        const originalCode = await fs.readFile(filePath, 'utf-8');

        const prompt = `
Anda adalah seorang Principal AI Engineer. Tugas Anda adalah menganalisis kode plugin Lyra AI berikut dan melengkapi blok metadatanya.
Properti yang harus dilengkapi: 'description', 'args', 'access', 'permissions', dan 'category'.
- 'description': Jelaskan fungsi plugin dalam satu kalimat singkat.
- 'args': Definisikan argumen yang dibutuhkan.
- 'access': Tentukan jika plugin mengakses API eksternal atau sumber data tertentu.
- 'permissions': Tentukan siapa yang bisa menggunakannya ('owner', 'standard', 'admin').
- 'category': Kategorikan plugin ke dalam salah satu: 'tools', 'downloader', 'game', 'info', 'owner'.

KEMBALIKAN HANYA KODE LENGKAP FILE YANG SUDAH DISEMPURNAKAN DALAM BLOK KODE.

--- KODE UNTUK DIREFAKTOR ---
\`\`\`javascript
${originalCode}
\`\`\`
`;

        const refactoredCodeRaw = await llmProvider.generate(prompt, 'code_generation');
        const finalCode = extractCode(refactoredCodeRaw);

        if (!finalCode || finalCode.length < 50) {
            throw new Error('AI gagal menghasilkan kode refaktor yang valid.');
        }

        await fs.writeFile(filePath, finalCode, 'utf-8');
        await smsg.reply(`✅ Refaktorisasi \`${pluginName}.js\` berhasil.`);
        return true;

    } catch (error) {
        console.error(`[Refactor] Gagal memproses ${pluginName}:`, error);
        await smsg.reply(`❌ Gagal merefaktor \`${pluginName}.js\`.\n*Alasan:* ${error.message}`);
        return false;
    }
}


export default {
    name: 'refactor',
    permission: 'owner',
    description: 'Menganalisis dan melengkapi metadata untuk satu atau semua plugin.',

    async execute(sock, smsg, { args, flags }) {
        if (flags.all) {
            await smsg.reply('Memulai refaktorisasi massal untuk semua plugin...');
            const files = await fs.readdir(PLUGINS_DIR);
            let successCount = 0;
            for (const file of files.filter(f => f.endsWith('.js'))) {
                const pluginName = file.replace('.js', '');
                if (await refactorPlugin(pluginName, smsg)) {
                    successCount++;
                }
            }
            return smsg.reply(`Refaktorisasi massal selesai. ${successCount} dari ${files.length} plugin berhasil disempurnakan.`);
        }

        const pluginName = args[0];
        if (!pluginName) {
            return smsg.reply('Gunakan: `.refactor <nama_plugin>` atau `.refactor --all`');
        }
        
        await refactorPlugin(pluginName, smsg);
    }
};