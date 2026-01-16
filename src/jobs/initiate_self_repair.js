// Formatted by Razzaq-Formatter ✨

import ImmunePillar from '../pillars/immune_pillar.js';

export default {
  key: 'initiate_self_repair',
  async execute(data) {
    await ImmunePillar.initiateSelfRepair(
      data.errorStack,
      data.origin,
      data.sock
    );
  },
};
