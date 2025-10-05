// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import path from 'path';

const LOG_FILE_PATH = path.join(process.cwd(), 'lyra_messages.log');
let logQueue = [];
let isWriting = false;

async function flushQueue() {
  if (isWriting || logQueue.length === 0) return;
  isWriting = true;

  const itemsToLog = logQueue.splice(0, logQueue.length);
  const logString = itemsToLog.join('\n') + '\n';

  try {
    await fs.appendFile(LOG_FILE_PATH, logString, 'utf-8');
  } catch (e) {
    console.error('[Job:LogDisk] Gagal menulis log ke disk:', e);

    logQueue.unshift(...itemsToLog);
  } finally {
    isWriting = false;

    if (logQueue.length > 0) {
      setTimeout(flushQueue, 100);
    }
  }
}

export default {
  key: 'log_message_to_disk',
  async execute(data) {
    const { smsgObject } = data;
    if (!smsgObject) return;

    const logEntry = {
      timestamp: new Date().toISOString(),
      chat: smsgObject.chat,
      sender: smsgObject.sender,
      pushName: smsgObject.pushName,
      isGroup: smsgObject.isGroup,
      text: smsgObject.text,
      type: smsgObject.type,
      key: smsgObject.key.id,
    };

    logQueue.push(JSON.stringify(logEntry));
    flushQueue();
  },
};
