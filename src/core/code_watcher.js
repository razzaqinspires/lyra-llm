// ./src/core/code_watcher.js (Versi Superior dengan Integrasi Prettier)
import chokidar from 'chokidar';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import chalk from 'chalk';

const execAsync = util.promisify(exec);
let isFormatting = new Set(); // Gunakan Set untuk menangani beberapa file sekaligus

function initialize() {
    console.log(chalk.blue('[CodeWatcher] Pilar Pengamat Kode (Prettier Mode) aktif, mengawasi perubahan...'));

    const watcher = chokidar.watch(['./src', './handler.js', './index.js', './database.js'], {
        ignored: /(^|[\/\\])\..*|.*\.json|.*\.log/, // Abaikan file dot, json, dan log
        persistent: true,
        ignoreInitial: true,
        awaitWriteFinish: {
            stabilityThreshold: 1000,
            pollInterval: 100
        }
    });

    const formatFile = async (filePath) => {
        if (!filePath.endsWith('.js')) return;
        if (isFormatting.has(filePath)) return; // Mencegah loop format

        isFormatting.add(filePath);
        console.log(chalk.yellow(`[CodeWatcher] Perubahan terdeteksi pada: ${filePath}. Menjalankan Prettier...`));
        
        try {
            const { stdout, stderr } = await execAsync(`npx prettier --write "${filePath}"`);
            if (stderr) throw new Error(stderr);
            console.log(chalk.green(`[CodeWatcher] Auto-formatting untuk ${filePath} selesai.`));
        } catch (e) {
            console.error(chalk.red(`[CodeWatcher] Gagal memformat ${filePath}:`), e.message);
        } finally {
            // Hapus dari kunci setelah selesai, bahkan jika gagal
            isFormatting.delete(filePath);
        }
    };

    watcher
        .on('add', formatFile)
        .on('change', formatFile);
}

export default { initialize };