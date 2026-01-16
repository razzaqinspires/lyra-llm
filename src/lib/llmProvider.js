// src/lib/llmProvider.js (Versi Superior 5.0 - Sticky, Resilient, & Immune-Ready)

import { db } from '../../database.js';
import ApiKeyManager from './apiKeyManager.js';
import { addJob } from '../core/jobQueue.js'; // Impor untuk memicu Sistem Imun
import fetch from 'node-fetch';
import Groq from 'groq-sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';

// Urutan prioritas: dari yang paling canggih/diinginkan ke yang tercepat/fallback
const providerChain = ['openai', 'gemini', 'groq', 'orion-e1'];
let activeProviderIndex = 0; // Indeks provider yang sedang aktif

const installModel = {
  groq: 'llama-3.1-8b-instant',
  gemini: 'gemini-2.5-flash', // Nama model yang dikoreksi
  openai: 'gpt-4o-mini',
  orion: 'orion-e1:latest',
};

/**
 * Fungsi pencatatan statistik yang difortifikasi dan anti-rapuh.
 */
async function logLlmStat(provider, success) {
  if (!db || !db.stats) {
    console.warn(
      '[LLM Provider] Statistik DB tidak tersedia, pencatatan dilewati.'
    );
    return;
  }
  try {
    const stats = db.stats.data || {};
    if (!stats.llm) {
      stats.llm = {};
    }
    if (!stats.llm[provider]) {
      stats.llm[provider] = { total: 0, success: 0, failed: 0 };
    }
    stats.llm[provider].total++;
    if (success) {
      stats.llm[provider].success++;
    } else {
      stats.llm[provider].failed++;
    }
    await db.stats.set('llm', stats.llm);
  } catch (e) {
    console.error(
      `[LLM Provider] FATAL: Gagal mencatat statistik LLM: ${e.message}`
    );
  }
}

function isKeyError(error) {
  // 429 (Rate Limit), 401 (Auth Gagal), 404 (Model Not Found bisa jadi error kunci/billing)
  return (
    [401, 429, 404].includes(error?.status) ||
    (error?.message || '').includes('quota')
  );
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout(promise, ms = 30000) {
  // Timeout 30 detik
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout setelah ${ms}ms`)), ms)
    ),
  ]);
}

/**
 * Fungsi generate utama dengan kegigihan dan resiliensi.
 */
async function generate(prompt, taskType = 'chat', options = {}) {
  for (let i = 0; i < providerChain.length; i++) {
    const provider = providerChain[activeProviderIndex];
    let apiKey = null;

    if (provider !== 'orion-e1') {
      apiKey = ApiKeyManager.getActiveKey(provider);
      if (!apiKey) {
        console.warn(
          `[LLM Provider] Tidak ada kunci aktif untuk ${provider}. Beralih ke provider berikutnya.`
        );
        activeProviderIndex = (activeProviderIndex + 1) % providerChain.length;
        continue; // Coba provider berikutnya dalam rantai
      }
    }

    try {
      console.log(`[LLM Provider] Menggunakan Provider Aktif: ${provider}`);
      let response = '';

      switch (provider) {
        case 'groq': {
          const groq = new Groq({ apiKey });
          const groqResponse = await withTimeout(
            groq.chat.completions.create({
              messages: [{ role: 'user', content: prompt }],
              model: options.model || installModel.groq,
            })
          );
          response = groqResponse.choices[0]?.message?.content || '';
          break;
        }
        case 'gemini': {
          const genAI = new GoogleGenerativeAI(apiKey);
          const geminiModel = genAI.getGenerativeModel({
            model: options.model || installModel.gemini,
          });
          const geminiResponse = await withTimeout(
            geminiModel.generateContent(prompt)
          );
          response = geminiResponse.response.text();
          break;
        }
        case 'openai': {
          const openai = new OpenAI({ apiKey });
          const openaiResponse = await withTimeout(
            openai.chat.completions.create({
              model: options.model || installModel.openai,
              messages: [{ role: 'user', content: prompt }],
            })
          );
          response = openaiResponse.choices[0]?.message?.content || '';
          break;
        }
        case 'orion-e1': {
          const ollamaResponse = await withTimeout(
            fetch('http://localhost:11434/api/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: options.model || installModel.orion,
                prompt,
                stream: false,
              }),
            }),
            15000 // Timeout lebih pendek untuk lokal
          );
          if (!ollamaResponse.ok)
            throw new Error(
              `Ollama gagal dengan status ${ollamaResponse.status}`
            );
          const ollamaResult = await ollamaResponse.json();
          response = ollamaResult.response;
          break;
        }
      }

      await logLlmStat(provider, true);
      return response; // Berhasil, keluar dari loop
    } catch (error) {
      await logLlmStat(provider, false);

      const errorReport = `*Provider:* ${provider}\n*Tugas:* ${taskType}\n*Kunci (akhir):* ${apiKey ? '...' + apiKey.slice(-4) : 'N/A'}\n*Error:* ${error.message}`;
      console.error(
        `[LLM Provider] Laporan Diagnostik Kegagalan:\n${errorReport}`
      );

      if (apiKey && isKeyError(error)) {
        ApiKeyManager.reportKeyError(apiKey);
        // Jangan beralih provider, biarkan loop mencoba lagi dengan kunci berikutnya
      } else {
        // Jika ini bukan error kunci, provider itu sendiri mungkin bermasalah. Beralih!
        console.error(
          `[LLM Provider] Kegagalan non-kunci pada ${provider}. Beralih ke provider berikutnya.`
        );
        activeProviderIndex = (activeProviderIndex + 1) % providerChain.length;

        // Pemicu Imun yang Sudah Dikopling (Serializable)
        const criticalError = new Error(
          `Kegagalan internal pada llmProvider. ${error.message}`
        );
        criticalError.stack = error.stack;
        addJob('analyze_and_initiate_repair', {
          errorStack: criticalError.stack,
          origin: `LLM Provider Failure (${provider})`,
        });
      }
    }
  }

  // Jika semua provider dalam rantai gagal
  throw new Error(
    'Semua provider LLM gagal setelah mencoba seluruh rantai resiliensi.'
  );
}

async function generateWith(provider, prompt, options = {}) {
  let apiKey = null;
  if (provider !== 'orion-e1') {
    apiKey = ApiKeyManager.getActiveKey(provider);
    if (!apiKey) {
      throw new Error(`Tidak ada kunci API aktif untuk ${provider}.`);
    }
  }

  try {
    let response = '';
    switch (provider) {
      case 'groq': {
        const groq = new Groq({ apiKey });
        const groqResponse = await withTimeout(
          groq.chat.completions.create({
            messages: [{ role: 'user', content: prompt }],
            model: options.model || installModel.groq,
          })
        );
        response = groqResponse.choices[0]?.message?.content || '';
        break;
      }
      case 'gemini': {
        const genAI = new GoogleGenerativeAI(apiKey);
        const geminiModel = genAI.getGenerativeModel({
          model: options.model || installModel.gemini,
        });
        const geminiResponse = await withTimeout(
          geminiModel.generateContent(prompt)
        );
        response = geminiResponse.response.text();
        break;
      }
      case 'openai': {
        const openai = new OpenAI({ apiKey });
        const openaiResponse = await withTimeout(
          openai.chat.completions.create({
            model: options.model || installModel.openai,
            messages: [{ role: 'user', content: prompt }],
          })
        );
        response = openaiResponse.choices[0]?.message?.content || '';
        break;
      }
      case 'orion-e1': {
        const ollamaResponse = await withTimeout(
          fetch('http://localhost:11434/api/generate', {
            method: 'POST',
            body: JSON.stringify({
              model: options.model || installModel.orion,
              prompt,
              stream: false,
            }),
          })
        );
        if (!ollamaResponse.ok)
          throw new Error(`Ollama gagal: ${ollamaResponse.status}`);
        const ollamaResult = await ollamaResponse.json();
        response = ollamaResult.response;
        break;
      }
    }
    await logLlmStat(provider, true);
    return response;
  } catch (error) {
    await logLlmStat(provider, false);
    if (apiKey && isKeyError(error)) {
      ApiKeyManager.reportKeyError(apiKey);
    }
    // Pemicu Imun
    addJob('analyze_and_initiate_repair', {
      errorStack: error.stack,
      origin: `LLM Provider generateWith (${provider})`,
    });
    throw error;
  }
}

async function generateConversationally(
  provider,
  messageHistory,
  options = {}
) {
  let apiKey = null;
  if (provider !== 'orion-e1') {
    apiKey = ApiKeyManager.getActiveKey(provider);
    if (!apiKey)
      throw new Error(`Tidak ada kunci API aktif untuk ${provider}.`);
  }

  try {
    let response = '';
    switch (provider) {
      case 'openai': {
        const openai = new OpenAI({ apiKey });
        const res = await openai.chat.completions.create({
          model: options.model || installModel.openai,
          messages: messageHistory,
        });
        response = res.choices[0].message.content;
        break;
      }
      case 'groq': {
        const groq = new Groq({ apiKey });
        const res = await groq.chat.completions.create({
          model: options.model || installModel.groq,
          messages: messageHistory,
        });
        response = res.choices[0].message.content;
        break;
      }
      case 'gemini': {
        const genAI = new GoogleGenerativeAI(apiKey);
        const geminiModel = genAI.getGenerativeModel({
          model: options.model || installModel.gemini,
        });
        const geminiHistory = messageHistory.slice(0, -1).map((msg) => ({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        }));
        const lastMessage = messageHistory.slice(-1)[0];
        const chat = geminiModel.startChat({ history: geminiHistory });
        const result = await chat.sendMessage(lastMessage.content);
        response = result.response.text();
        break;
      }
      case 'orion-e1': {
        const ollamaResponse = await fetch('http://localhost:11434/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: options.model || installModel.orion,
            messages: messageHistory,
            stream: false,
          }),
        });
        if (!ollamaResponse.ok)
          throw new Error(
            `Ollama gagal dengan status ${ollamaResponse.status}`
          );
        const ollamaResult = await ollamaResponse.json();
        response = ollamaResult.message.content;
        break;
      }
      default:
        throw new Error(
          `Mode percakapan belum didukung untuk provider: ${provider}`
        );
    }
    await logLlmStat(provider, true);
    return response;
  } catch (error) {
    await logLlmStat(provider, false);
    if (apiKey && isKeyError(error)) {
      ApiKeyManager.reportKeyError(apiKey);
    }
    // Pemicu Imun
    addJob('analyze_and_initiate_repair', {
      errorStack: error.stack,
      origin: `LLM Provider generateConversationally (${provider})`,
    });
    throw error;
  }
}

export default { generate, generateWith, generateConversationally };
