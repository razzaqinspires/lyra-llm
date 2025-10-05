// src/plugins/menu.js
import fs from 'fs/promises';
import path from 'path';

export default {
    name: 'menu',
    aliases: ['help', 'list'],
    description: 'Menampilkan daftar perintah yang tersedia.',
    category: 'info',
    
    async execute(sock, smsg) {
        const pluginDir = path.join(process.cwd(), 'src', 'plugins');
        const files = await fs.readdir(pluginDir);

        const categorizedPlugins = {};
        let totalPlugins = 0;

        for (const file of files.filter(f => f.endsWith('.js'))) {
            try {
                const plugin = (await import(`file://${path.join(pluginDir, file)}?v=${Date.now()}`)).default;
                if (plugin && plugin.name) {
                    const category = plugin.category || 'misc';
                    if (!categorizedPlugins[category]) {
                        categorizedPlugins[category] = [];
                    }
                    categorizedPlugins[category].push(plugin.name);
                    totalPlugins++;
                }
            } catch (e) {
                console.error(`[Menu] Gagal memuat metadata plugin: ${file}`, e);
            }
        }

        let menuText = `╭─「 *Lyra AI Menu* 」\n`;
        menuText += `│ 🕊️ Total Perintah: ${totalPlugins}\n`;
        menuText += `╰─────────────────\n\n`;

        // Urutkan kategori untuk konsistensi
        const sortedCategories = Object.keys(categorizedPlugins).sort();

        for (const category of sortedCategories) {
            menuText += `╭─「 *${category.charAt(0).toUpperCase() + category.slice(1)}* 」\n`;
            categorizedPlugins[category].sort().forEach(pluginName => {
                menuText += `│ • \`/${pluginName}\`\n`;
            });
            menuText += `╰─────────────────\n\n`;
        }
        
        if (global.featureCreationStatus && Object.keys(global.featureCreationStatus).length > 0) {
            menuText += '╭─「 *Dalam Pengerjaan* ⏳ 」\n';
            for (const feature in global.featureCreationStatus) {
                menuText += `│ ⚡ \`/${feature}\` (${global.featureCreationStatus[feature]})\n`;
            }
            menuText += '╰─────────────────\n';
        }

        await smsg.reply(menuText);
    }
};