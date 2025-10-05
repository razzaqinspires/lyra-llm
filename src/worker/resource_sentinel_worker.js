// src/workers/resource_sentinel_worker.js
import { parentPort } from 'worker_threads';
import fs from 'fs/promises';
import path from 'path';
import fetch from 'node-fetch';
import ApiKeyManager from '../lib/apiKeyManager.js';

const MATRIX_PATH = path.join(process.cwd(), 'src', 'database', 'data', 'resource_matrix.json');

async function checkResources() {
    const matrix = JSON.parse(await fs.readFile(MATRIX_PATH, 'utf-8'));
    
    for (const apiName in matrix) {
        const resource = matrix[apiName];
        let currentStatus = 'unavailable';

        try {
            if (resource.type === 'api_key') {
                currentStatus = ApiKeyManager.getKey(apiName) ? 'operational' : 'degraded';
            } else if (resource.type === 'endpoint' && resource.status_endpoint) {
                const res = await fetch(resource.status_endpoint, { timeout: 5000 });
                currentStatus = res.ok ? 'operational' : 'unavailable';
            }
        } catch (e) {
            currentStatus = 'unavailable';
        }
        
        resource.status = currentStatus;
        resource.last_checked = new Date().toISOString();
    }
    
    await fs.writeFile(MATRIX_PATH, JSON.stringify(matrix, null, 2));
    if (parentPort) parentPort.postMessage('check_complete');
}

// Jalankan pengecekan setiap 5 menit
setInterval(checkResources, 5 * 60 * 1000);

// Jalankan pengecekan pertama kali saat worker dimulai
checkResources();