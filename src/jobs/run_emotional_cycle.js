// Formatted by Razzaq-Formatter ✨

import EmotionalCore from '../core/emotional_core.js';

export default {
  key: 'run_emotional_cycle',

  async execute(data) {
    await EmotionalCore.runEmotionalCycle(data.sock);
  },
};
