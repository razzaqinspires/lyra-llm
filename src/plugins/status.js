// src/plugins/status.js
import os from 'os';
import fs from 'fs/promises';
import path from 'path';
import EmotionalCore from '../core/emotional_core.js';
import { db } from '../../database.js';
import IntrospectionPillar from '../pillars/introspection_pillar.js';

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatUptime(seconds) {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor(seconds % (3600 * 24) / 3600);
    const m = Math.floor(seconds % 3600 / 60);
    const s = Math.floor(seconds % 60);
    return `${d}h ${h}j ${m}m ${s}d`;
}

function createProgressBar(value, maxValue, length = 10) {
    if (maxValue === 0) return `[${'░'.repeat(length)}] 0.0%`;
    const percentage = value / maxValue;
    const progress = Math.round(length * percentage);
    const empty = length - progress;
    return `[${'█'.repeat(progress)}${'░'.repeat(empty)}] ${(percentage * 100).toFixed(1)}%`;
}


export default {
    name: 'status',
    aliases: ['stats', 'diag'],
    description: 'Menampilkan dasbor diagnostik dan status holistik Lyra AI.',
    category: 'owner',
    permission: 'owner',

    async execute(sock, smsg, context) {
        const startTime = Date.now();
        const { db } = context;

        // --- MENGAMBIL SEMUA DATA DIAGNOSTIK ---
        // Data dari OS & Proses
        const platform = os.platform();
        const arch = os.arch();
        const cpuModel = os.cpus()[0].model;
        const totalMem = os.totalmem();
        const freeMem = os.freemem();
        const uptime = os.uptime();
        const memoryUsage = process.memoryUsage().rss;
        const pluginsDir = path.join(process.cwd(), 'src', 'plugins');
        const totalPlugins = (await fs.readdir(pluginsDir)).filter(f => f.endsWith('.js')).length;

        // Data dari Core & Statistik
        const { vitalitas } = EmotionalCore.getState ? EmotionalCore.getState() : { vitalitas: 0 };
        const stats = db.stats.data || {};
        const hits = stats.hits || { total: 0, daily: 0, date: new Date().toISOString().slice(0, 10), last_hit_timestamp: 'N/A' };
        const llmStats = stats.llm || {};
        const today = new Date().toISOString().slice(0, 10);
        if (hits.date !== today) hits.daily = 0;

        // --- PENINGKATAN: MEMANGGIL DATA DARI INTROSPECTION PILLAR ---
        const introspectionData = await IntrospectionPillar.getIntrospectionData();
        
        // --- MEMBANGUN TEKS OUTPUT ---
        let statusText = `*LYRA AI - DASBOR INTROSPEKSI HOLISTIK*\n\n`;

        statusText += `*VITALITAS & KINERJA* 🧠\n`;
        statusText += `├─ Vitalitas: ${createProgressBar(vitalitas, 100)}\n`;
        statusText += `├─ Waktu Aktif: ${formatUptime(uptime)}\n`;
        statusText += `└─ Memori Proses: ${formatBytes(memoryUsage)}\n\n`;

        statusText += `*MATRIKS PERMINTAAN (HITS)* 📊\n`;
        statusText += `├─ Total Pukulan: ${hits.total.toLocaleString()}\n`;
        statusText += `├─ Pukulan Hari Ini: ${hits.daily.toLocaleString()}\n`;
        statusText += `└─ Pukulan Terakhir: ${new Date(hits.last_hit_timestamp).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}\n\n`;

        statusText += `*STATISTIK PENYEDIA KOGNITIF (LLM)* 🤖\n`;
        // ... (logika LLM Stats tetap sama) ...
        for (const provider in llmStats) {
            const p = llmStats[provider];
            const successRate = p.total > 0 ? (p.success / p.total) : 0;
            statusText += `┌─ *${provider.toUpperCase()}*\n`;
            statusText += `│  ├─ Total Panggilan: ${p.total.toLocaleString()}\n`;
            statusText += `│  ├─ Berhasil: ${p.success.toLocaleString()}\n`;
            statusText += `│  └─ Gagal: ${p.failed.toLocaleString()}\n`;
            statusText += `└─ Tingkat Keberhasilan: ${createProgressBar(p.success, p.total)}\n\n`;
        }

        // --- PENINGKATAN: MENAMPILKAN DATA DARI INTROSPECTION PILLAR ---
        statusText += `*KONFIGURASI INTI* ⚙️\n`;
        statusText += `├─ Otoritas Owner: ${introspectionData.config.ownerCount}\n`;
        statusText += `├─ Auditor Ruang Rapat: ${introspectionData.config.warRoomStatus}\n`;
        statusText += `├─ Sinkronisasi GitHub: ${introspectionData.config.githubSyncStatus}\n`;
        statusText += `└─ Cache Pengguna Aktif: ${introspectionData.database.userCacheSize}\n\n`;

        statusText += `*ARSITEKTUR & LINGKUNGAN* 🔩\n`;
        statusText += `├─ Platform: ${platform} (${arch})\n`;
        statusText += `├─ CPU: ${cpuModel.split('@')[0].trim()}\n`;
        statusText += `├─ RAM Sistem: ${createProgressBar(totalMem - freeMem, totalMem)}\n`;
        statusText += `└─ Total Kemampuan: ${totalPlugins} plugins\n\n`;

        const latency = Date.now() - startTime;
        statusText += `_Dasbor ini dihasilkan dalam ${latency} ms_`;

        await smsg.reply(statusText);
    }
};