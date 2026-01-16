// src/workers/resource_sentinel_worker.js
import { parentPort } from 'worker_threads';
import fs from 'fs/promises';
import path from 'path';
import fetch from 'node-fetch';
// Note: We need to import ApiKeyManager carefully in a worker
// Assuming ApiKeyManager is correctly exported as default from its file
import ApiKeyManager from '../lib/apiKeyManager.js';

const MATRIX_PATH = path.resolve(
  process.cwd(),
  'src',
  'database',
  'data',
  'resource_matrix.json'
);
const CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes

async function checkResources() {
  let matrix = {};
  try {
    matrix = JSON.parse(await fs.readFile(MATRIX_PATH, 'utf-8'));
  } catch (e) {
    console.error('[SentinelWorker] FATAL: Cannot read Resource Matrix.', e);
    return; // Stop if matrix is inaccessible
  }

  let matrixChanged = false;
  const checkPromises = Object.entries(matrix).map(
    async ([apiName, resource]) => {
      let currentStatus = 'unavailable';
      try {
        if (resource.type === 'api_key') {
          // Make sure ApiKeyManager is loaded and accessible
          currentStatus = ApiKeyManager.getActiveKey(apiName)
            ? 'operational'
            : 'degraded';
        } else if (resource.type === 'endpoint' && resource.status_endpoint) {
          const res = await fetch(resource.status_endpoint, { timeout: 8000 }); // Increased timeout slightly
          // Check various success statuses or specific JSON content if needed
          currentStatus = res.ok ? 'operational' : 'unavailable';
        } else {
          currentStatus = 'unknown'; // Type not recognized or no check possible
        }
      } catch (e) {
        console.warn(
          `[SentinelWorker] Check failed for ${apiName}: ${e.message}`
        );
        currentStatus = 'unavailable';
      }

      if (matrix[apiName].status !== currentStatus) {
        matrix[apiName].status = currentStatus;
        matrix[apiName].last_checked = new Date().toISOString();
        matrixChanged = true;
      }
    }
  );

  await Promise.all(checkPromises);

  if (matrixChanged) {
    try {
      await fs.writeFile(MATRIX_PATH, JSON.stringify(matrix, null, 2));
      console.log('[SentinelWorker] Resource Matrix updated.');
    } catch (e) {
      console.error(
        '[SentinelWorker] FATAL: Cannot write updated Resource Matrix.',
        e
      );
    }
  }

  if (parentPort) parentPort.postMessage('check_complete');
}

// --- Worker Execution ---
console.log('[SentinelWorker] Initializing...');

// Run the check immediately on start
checkResources().catch((err) =>
  console.error('[SentinelWorker] Initial check failed:', err)
);

// Then run periodically
const intervalId = setInterval(() => {
  checkResources().catch((err) =>
    console.error('[SentinelWorker] Periodic check failed:', err)
  );
}, CHECK_INTERVAL);

// Handle shutdown signal if needed
if (parentPort) {
  parentPort.on('close', () => {
    console.log('[SentinelWorker] Shutting down...');
    clearInterval(intervalId);
  });
} else {
  // If run directly (not as a worker), exit after some time for testing, or keep running
  // For a real worker, it should stay alive until the main thread terminates it.
}
