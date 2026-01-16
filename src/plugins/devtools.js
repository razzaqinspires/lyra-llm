// Formatted by Razzaq-Formatter ✨

import { exec } from 'child_process';
import util from 'util';
import fs from 'fs/promises';
import path from 'path';

import AccessControl from '../utils/accessControl.js';
import ApiKeyManager from '../lib/apiKeyManager.js';
import * as llmProvider from '../lib/llmProvider.js';

import Groq from 'groq-sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';

const execAsync = util.promisify(exec);

async function runShellCommand(command) {
  const blocked = [
    'rm -rf',
    'shutdown',
    'reboot',
    ':(){:|:&};:',
    'mkfs',
    'dd if=',
  ];
  if (blocked.some((kw) => command.includes(kw))) {
    return `❌ *Eksekusi Ditolak:*\nPerintah ini termasuk kategori berbahaya & dilarang.`;
  }

  try {
    const { stdout, stderr } = await execAsync(command, { timeout: 15000 });
    if (stderr?.trim()) return `⚠️ STDERR:\n\`\`\`\n${stderr}\n\`\`\``;
    return stdout || '✅ Perintah berhasil tanpa output.';
  } catch (e) {
    return `🔥 EXEC ERROR:\n\`\`\`\n${e.message}\n\`\`\``;
  }
}

async function listModels(providerName) {
  const apiKey = ApiKeyManager.getKey(providerName);
  if (!apiKey) {
    return `🚫 Tidak ada API Key valid untuk *${providerName}*.\nSilakan cek modul \`.keymaster\`.`;
  }

  try {
    switch (providerName) {
      case 'groq': {
        const groq = new Groq({ apiKey });
        const res = await groq.models.list();
        return `📦 *Daftar Model Groq (${res.data.length}):*\n${res.data.map((m) => `- ${m.id}`).join('\n')}`;
      }
      case 'gemini': {
        const genAI = new GoogleGenerativeAI(apiKey);
        const res = await genAI.listModels();
        return `🌌 *Daftar Model Gemini (${res.models.length}):*\n${res.models.map((m) => `- ${m.name}`).join('\n')}`;
      }
      case 'openai': {
        const openai = new OpenAI({ apiKey });
        const res = await openai.models.list();
        return `🧠 *Daftar Model OpenAI (${res.data.length}):*\n${res.data.map((m) => `- ${m.id}`).join('\n')}`;
      }
      default:
        return `❓ Provider *${providerName}* belum mendukung fitur --list.`;
    }
  } catch (err) {
    console.error(`[DevTools] SDK error untuk ${providerName}:`, err.message);

    let cmd;
    switch (providerName) {
      case 'groq':
        cmd = `curl -s -X GET "https://api.groq.com/openai/v1/models" -H "Authorization: Bearer ${apiKey}"`;
        break;
      case 'gemini':
        cmd = `curl -s "https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}"`;
        break;
      case 'openai':
        cmd = `curl -s https://api.openai.com/v1/models -H "Authorization: Bearer ${apiKey}"`;
        break;
    }
    const fallback = await runShellCommand(cmd);
    return `⚠️ *SDK gagal untuk ${providerName}, mencoba fallback CURL:*\n\n${fallback}`;
  }
}

export default {
  name: 'devtools',
  aliases: ['groq', 'gemini', 'openai', 'orion-e1'],

  async execute(sock, smsg, { collection }) {
    try {
      const providerName = smsg.text
        .match(/^[./!]([a-zA-Z0-9-]+)/)[1]
        .toLowerCase();
      const args = smsg.text.split(' ').slice(1);
      const option = args[0] || '';
      const value = args.slice(1).join(' ');

      const userRole = await AccessControl.getUserRole(
        smsg.sender,
        collection,
        collection.owner
      );
      const isOwner = AccessControl.isOwner(smsg.sender, collection.owner);

      console.log(
        `[DevTools] Command diterima dari ${smsg.sender} | Role=${userRole} | Provider=${providerName}`
      );

      if (option.startsWith('--') && !isOwner) {
        return smsg.reply(
          '🚫 Opsi developer hanya bisa digunakan oleh pemilik bot.'
        );
      }

      switch (option) {
        case '--list_model':
        case '--list': {
          await smsg.reply(
            `🔍 Mengambil daftar model dari provider: *${providerName}*...`
          );
          const models = await listModels(providerName);
          return smsg.reply(models);
        }

        case '--add_apikey': {
          return smsg.reply(
            '🔑 *Fitur ini deprecated.*\n' +
              'Gunakan modul `.keymaster` untuk manajemen kunci API.\n\n' +
              '*Contoh:* `.km push groq gsk_...`'
          );
        }

        case '--set':
          return smsg.reply('⚠️ Fitur --set model belum diimplementasikan.');

        case '--create':
          return smsg.reply(
            '⚠️ Fitur --create plugin belum diimplementasikan.'
          );

        case '--exec': {
          if (!isOwner) {
            return smsg.reply(
              '🚫 Otoritas Anda tidak mencukupi untuk menggunakan --exec.'
            );
          }
          if (!value)
            return smsg.reply('⚠️ Sediakan perintah shell untuk dieksekusi.');

          await smsg.reply(
            `🖥️ Mengeksekusi shell command:\n\`\`\`bash\n$ ${value}\n\`\`\``
          );
          const output = await runShellCommand(value);
          return smsg.reply(output);
        }

        default: {
          const prompt = smsg.text.substring(smsg.text.indexOf(' ') + 1).trim();
          if (!prompt || smsg.text.split(' ').length === 1) {
            return smsg.reply(`💡 Gunakan: .${providerName} [prompt Anda]`);
          }

          await smsg.reply(
            `🧪 *Eksperimen LLM*\n` +
              `Provider: *${providerName}*\n` +
              `Role Anda: *${userRole}*\n` +
              `Prompt: \`${prompt.slice(0, 200)}${prompt.length > 200 ? '...' : ''}\`\n\n` +
              `⏳ Menunggu respons model...`
          );

          try {
            const response = await llmProvider.generateWith(
              providerName,
              prompt
            );
            return smsg.reply(
              `✅ *Respons dari ${providerName}:*\n\n${response}`
            );
          } catch (e) {
            console.error(
              `[DevTools] Gagal menjalankan tes untuk ${providerName}:`,
              e
            );
            return smsg.reply(
              `🔴 *Gagal menjalankan tes untuk ${providerName}.*\n\n` +
                `*Error:* ${e.message}\n\n` +
                `💡 Tips: Coba cek koneksi, API key, atau gunakan provider lain.`
            );
          }
        }
      }
    } catch (fatal) {
      console.error('[DevTools] Fatal error:', fatal);
      return smsg.reply(
        `🚨 *Fatal Error di modul devtools:*\n\`\`\`${fatal.message}\`\`\``
      );
    }
  },
};
