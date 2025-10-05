// src/utils/resourceMonitor.js
import fs from 'fs/promises';
import path from 'path';

const MATRIX_PATH = path.join(
  process.cwd(),
  'src',
  'database',
  'data',
  'resource_matrix.json'
);
let resourceMatrix = {};

// Muat matriks ke memori untuk akses cepat
async function loadMatrix() {
  try {
    resourceMatrix = JSON.parse(await fs.readFile(MATRIX_PATH, 'utf-8'));
  } catch {
    console.error('[ResourceMonitor] Gagal memuat matriks sumber daya.');
  }
}
// Muat saat startup dan secara periodik
loadMatrix();
setInterval(loadMatrix, 60 * 1000); // Sinkronisasi ulang setiap 1 menit

/**
 * Memeriksa status sumber daya dari matriks yang sudah dipantau.
 * @param {string} apiName - Nama API.
 * @returns {boolean} - True jika operasional.
 */
function isApiAvailable(apiName) {
  const resource = resourceMatrix[apiName.toLowerCase()];
  if (!resource) {
    // Jika API tidak terdaftar, anggap tidak tersedia untuk keamanan
    console.warn(
      `[ResourceMonitor] Peringatan: Pengecekan untuk API tidak terdaftar '${apiName}'.`
    );
    return false;
  }
  // Anggap 'degraded' (masih ada kunci) sebagai operasional
  return resource.status === 'operational' || resource.status === 'degraded';
}

export default { isApiAvailable };
