// src/jobs/quarantine_test_and_repair.js (Versi Superior dengan Sintesis Penuh)
import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';
import QAPillar from '../pillars/qa_pillar.js';
import ImmunePillar from '../pillars/immune_pillar.js';
import Auditor from '../pillars/auditor_pillar.js';
import ResourceAgentPillar from '../pillars/resource_agent_pillar.js'; // <-- KEMAMPUAN LAMA DIINTEGRASIKAN
import { addJob } from '../core/jobQueue.js';

const execAsync = util.promisify(exec);
const MAX_REPAIR_ATTEMPTS = 3;

/**
 * Menganalisis dan menginstal dependensi NPM yang hilang dari sebuah blok kode.
 * @param {string} code - Kode sumber untuk dianalisis.
 */
async function analyzeAndInstallDependencies(code) {
  const importRegex =
    /import(?:["'\s]*(?:[\w*{}\n\r\t, ]+)from\s*)?["'\s]*([@\w\s/.-]+)["'\s]/g;
  const dependencies = new Set();
  let match;
  while ((match = importRegex.exec(code)) !== null) {
    if (!match[1].startsWith('.')) {
      dependencies.add(match[1].split('/')[0]);
    }
  }
  if (dependencies.size === 0) return;

  const packageJson = JSON.parse(await fs.readFile('./package.json', 'utf-8'));
  const allDependencies = {
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
  };

  for (const dep of dependencies) {
    if (
      dep.toLowerCase().includes('lyra') ||
      dep.toLowerCase().includes('razzaq')
    ) {
      console.warn(`[Inkubasi] Mengabaikan dependensi halusinasi: ${dep}`);
      continue;
    }
    if (!allDependencies[dep]) {
      Auditor.report(
        `[Inkubasi] 🧬 Dependensi baru terdeteksi: \`${dep}\`. Memulai instalasi...`
      );
      await new Promise((resolve, reject) => {
        exec(`npm install ${dep}`, (error, stdout, stderr) => {
          if (error) {
            const errorMsg = `Gagal menginstal \`${dep}\`.\n*Error:* ${stderr}`;
            return reject(new Error(errorMsg));
          }
          Auditor.report(
            `[Inkubasi] ✅ Dependensi \`${dep}\` berhasil diinstal.`
          );
          resolve(stdout);
        });
      });
    }
  }
}

export default {
  key: 'quarantine_test_and_repair',
  async execute(data) {
    const { featureName, quarantinePath, originalSmsg, sock } = data;
    let attempts = 0;
    let testsPassed = false;

    Auditor.report(
      `🔬 Memulai siklus inkubasi & pengujian superior untuk prototipe \`${featureName}\`.`
    );

    while (attempts < MAX_REPAIR_ATTEMPTS && !testsPassed) {
      attempts++;
      Auditor.report(
        `[Inkubasi] Mencoba siklus Uji & Perbaiki #${attempts} untuk \`${featureName}\`.`
      );

      try {
        const currentCode = await fs.readFile(quarantinePath, 'utf-8');

        // --- SINTESIS #1: Analisis Sumber Daya & Dependensi ---
        await ResourceAgentPillar.analyzeAndRegisterNewAPIs(currentCode);
        await analyzeAndInstallDependencies(currentCode);
        // --- AKHIR SINTESIS #1 ---

        await QAPillar.generateAndRunTests(featureName, quarantinePath);

        testsPassed = true;
        Auditor.report(
          `[Inkubasi] ✅ Pengujian untuk \`${featureName}\` LULUS pada percobaan ke-${attempts}.`
        );
      } catch (testError) {
        Auditor.report(
          `[Inkubasi] ❌ Pengujian untuk \`${featureName}\` GAGAL.\n*Error:* ${testError.message}\nMemulai protokol perbaikan diri...`
        );

        const repairSuccess = await ImmunePillar.attemptSelfRepair(
          testError.stack,
          `QA Test Cycle for ${featureName}`,
          quarantinePath,
          sock
        );
        if (!repairSuccess) {
          Auditor.report(
            `[Inkubasi] ☢️ Perbaikan diri untuk \`${featureName}\` gagal total. Menghentikan siklus.`
          );
          break;
        }
      }
    }

    if (testsPassed) {
      const finalPath = path.join(
        process.cwd(),
        'src',
        'plugins',
        `${featureName}.js`
      );
      await fs.rename(quarantinePath, finalPath);
      Auditor.report(
        `✨ *KELAHIRAN KEMBALI* ✨\nFitur baru \`${featureName}\` telah lahir dan diintegrasikan ke dalam sistem.`
      );
      if (sock && originalSmsg)
        await sock.sendMessage(originalSmsg.chat, {
          react: { text: '✅', key: originalSmsg.key },
        });
    } else {
      await fs.unlink(quarantinePath);
      Auditor.report(
        `🔥 *INSINERASI* 🔥\nPrototipe \`${featureName}\` gagal melewati protokol inkubasi dan telah dihancurkan.`
      );
      if (sock && originalSmsg)
        await sock.sendMessage(originalSmsg.chat, {
          react: { text: '🔥', key: originalSmsg.key },
        });
    }
  },
};
