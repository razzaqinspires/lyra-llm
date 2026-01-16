// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import path from 'path';
import { pipeline } from '@xenova/transformers';

const MEMORY_FILE_PATH = path.join(
  process.cwd(),
  'src',
  'database',
  'data',
  'memory.json'
);

let memories = [];

const embedder = await pipeline(
  'feature-extraction',
  'Xenova/all-MiniLM-L6-v2'
);

function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function createEmbedding(text) {
  const result = await embedder(text, {
    pooling: 'mean',
    normalize: true,
  });
  return Array.from(result.data);
}

async function loadMemories() {
  try {
    const data = await fs.readFile(MEMORY_FILE_PATH, 'utf-8');
    memories = JSON.parse(data);
    console.log(
      `[MemoryPillar] Berhasil memuat ${memories.length} ingatan dari file.`
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.log(
        '[MemoryPillar] File memori tidak ditemukan, memulai dengan memori kosong.'
      );
      memories = [];
    } else {
      console.error('[MemoryPillar] Gagal memuat file memori:', error);
    }
  }
}

async function saveMemories() {
  try {
    await fs.writeFile(MEMORY_FILE_PATH, JSON.stringify(memories, null, 2));
  } catch (error) {
    console.error('[MemoryPillar] Gagal menyimpan file memori:', error);
  }
}

async function store(messageObj) {
  const text = messageObj.text;
  if (!text || text.split(' ').length < 3) return;

  const embedding = await createEmbedding(text);
  memories.push({
    userId: messageObj.sender,
    text: text,
    timestamp: Date.now(),
    embedding: embedding,
  });

  if (memories.length % 5 === 0) {
    await saveMemories();
  }
}

async function retrieve(currentText, userId, count = 3) {
  if (memories.length === 0) return [];

  const queryEmbedding = await createEmbedding(currentText);

  const userMemories = memories.filter((mem) => mem.userId === userId);
  if (userMemories.length === 0) return [];

  userMemories.forEach((mem) => {
    mem.similarity = cosineSimilarity(queryEmbedding, mem.embedding);
  });

  const sortedMemories = userMemories.sort(
    (a, b) => b.similarity - a.similarity
  );

  return sortedMemories.slice(0, count).map((mem) => mem.text);
}

loadMemories();

export default { store, retrieve };
