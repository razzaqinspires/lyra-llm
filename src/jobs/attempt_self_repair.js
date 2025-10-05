// Formatted by Razzaq-Formatter ✨

import ImmunePillar from '../pillars/immune_pillar.js';
import { addJob } from '../core/jobQueue.js';

export default {
  key: 'attempt_self_repair',
  async execute(data) {
    const { success, originalCode, fixedCode, errorStack } = await ImmunePillar.attemptSelfRepair(
      data.errorStack,
      data.origin,
    );

    if (success) {
      addJob('conduct_post_mortem', {
        originalCode,
        fixedCode,
        errorStack,
      });
      addJob('sync_brain');
    }
  },
};
