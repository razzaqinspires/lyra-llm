// Formatted by Razzaq-Formatter ✨

import { exec } from 'child_process';
import util from 'util';
import config from '../database/config/config.js';
import Auditor from './auditor_pillar.js';

const execAsync = util.promisify(exec);

async function syncOrionBrain() {
  if (!config.github.enabled) {
    console.log('[VersionControl] Sinkronisasi dinonaktifkan di config.');
    return;
  }
  if (!config.github.repoUrl || !config.github.token) {
    console.error(
      '[VersionControl] URL Repo atau Token GitHub belum diatur di config.'
    );
    return;
  }

  Auditor.report('Memulai proses sinkronisasi memori ke repositori GitHub...');

  try {
    await execAsync('git config --global user.name "razzaqinspires"');
    await execAsync(
      'git config --global user.email "razzaqinspires@gmail.com"'
    );

    console.log('[VersionControl] Menarik perubahan dari remote...');
    await execAsync(`git pull origin ${config.github.branch}`);

    console.log('[VersionControl] Menambahkan semua perubahan ke staging...');
    await execAsync('git add .');

    const { stdout: statusOutput } = await execAsync('git status --porcelain');
    if (!statusOutput) {
      console.log('[VersionControl] Tidak ada perubahan untuk disinkronkan.');
      Auditor.report(
        'Proses sinkronisasi selesai. Tidak ada perubahan baru yang terdeteksi.'
      );
      return;
    }

    const commitMessage = `${config.github.commit_message} - ${new Date().toISOString()}`;
    console.log(`[VersionControl] Membuat commit: "${commitMessage}"`);
    await execAsync(`git commit -m "${commitMessage}"`);

    console.log(
      `[VersionControl] Mendorong perubahan ke branch '${config.github.branch}'...`
    );
    const remoteUrl = config.github.repoUrl.replace(
      'https://',
      `https://${config.github.token}@`
    );
    await execAsync(`git push ${remoteUrl} ${config.github.branch}`);

    console.log('[VersionControl] Sinkronisasi ke GitHub berhasil.');
    Auditor.report('✅ Sinkronisasi memori dan kognisi ke GitHub berhasil.');
  } catch (e) {
    console.error('[VersionControl] Gagal total saat sinkronisasi:', e);
    Auditor.report(
      `❌ Gagal total saat melakukan sinkronisasi ke GitHub.\n\n*Error:* ${e.message}`
    );
  }
}

export default { syncOrionBrain };
