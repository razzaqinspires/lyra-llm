// src/workers/code_generator.js
import { parentPort } from 'worker_threads';
import ArchitectPillar from '../pillars/architect_pillar.js';
import fs from 'fs/promises';
import path from 'path';

if (!parentPort) {
    throw new Error('This script must be run as a worker thread.');
}

parentPort.on('message', async (jobData) => {
    const { featureRequest, featureName } = jobData;

    try {
        // Laporkan status awal ke thread utama jika perlu
        parentPort.postMessage({ status: 'processing', name: featureName });

        const finalCode = await ArchitectPillar.superviseFeatureCreation(featureRequest, featureName);

        const filePath = path.join(process.cwd(), 'src', 'plugins', `${featureName}.js`);
        await fs.writeFile(filePath, finalCode);
        
        parentPort.postMessage({
            status: 'success',
            name: featureName,
            path: filePath
        });

    } catch (error) {
        console.error(`[Worker-CodeGenerator] Gagal total membuat fitur '${featureName}':`, error);
        parentPort.postMessage({
            status: 'error',
            name: featureName,
            error: error.message
        });
    }
});