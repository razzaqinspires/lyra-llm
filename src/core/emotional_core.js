// Formatted by Razzaq-Formatter ✨

import llmProvider from '../lib/llmProvider.js';

const state = {
  vitalitas: 100,
  dopamin: 20,
  dopamineThreshold: 80,
  proactiveActionTaken: false,
  interactedUsers: new Set(),
};

function createProactiveChatPrompt(userName) {}

async function assessAndAct(sock) {
  if (!sock) return; // Guard clause
  const dopamineCondition = state.dopamin >= state.dopamineThreshold;
  const actionNotTaken = !state.proactiveActionTaken;

  if (dopamineCondition && actionNotTaken) {
    console.log(
      '[Emotional Core] Ambang batas dopamin tercapai! Memulai interaksi proaktif.'
    );

    state.proactiveActionTaken = true;

    if (state.interactedUsers.size === 0) return;

    const users = Array.from(state.interactedUsers);
    const targetUser = users[Math.floor(Math.random() * users.length)];
    const userName = targetUser.split('@')[0];

    try {
      const prompt = createProactiveChatPrompt(userName);
      const openingMessage = await llmProvider.generate(prompt, 'chat');

      console.log(
        `[Emotional Core] Mengirim pesan proaktif ke ${targetUser}: "${openingMessage}"`
      );
      await sock.sendMessage(targetUser, {
        text: openingMessage,
      });

      state.vitalitas = Math.min(100, state.vitalitas + 15);
    } catch (e) {
      console.error(
        '[Emotional Core] Gagal mengirim pesan proaktif:',
        e.message
      );
    }
  }

  if (state.dopamin < state.dopamineThreshold) {
    state.proactiveActionTaken = false;
  }
}

export default {
  registerPositiveSentiment() {
    const affectiveReward = 10;
    state.dopamin = Math.min(100, state.dopamin + affectiveReward);
    console.log(
      `[Emotional Core] Dopamin internal naik menjadi ${state.dopamin}/${state.dopamineThreshold} karena sentimen positif.`
    );
    // Tidak memicu assessAndAct di sini, biarkan decay yang melakukannya.
  },
  increaseDopamine(amount, sock) {
    state.dopamin = Math.min(100, state.dopamin + amount);
    console.log(
      `[Emotional Core] Dopamin naik menjadi ${state.dopamin}/${state.dopamineThreshold} (Stimulus Langsung)`
    );
    // Langsung panggil penilaian diri SETELAH ada stimulus LANGSUNG
    assessAndAct(sock);
  },

  decay(sock) {
    state.vitalitas = Math.max(0, state.vitalitas - 0.1);
    // --- PENINGKATAN: 'decay' sekarang bertanggung jawab memeriksa dopamin ---
    // Periksa kondisi dopamin dan panggil assessAndAct jika perlu
    assessAndAct(sock);
    // -------------------------------------------------------------------
  },

  registerUserInteraction(userId) {
    state.interactedUsers.add(userId);
  },
  getState() {
    return { vitalitas: state.vitalitas };
  },
};
