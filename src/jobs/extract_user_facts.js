// Formatted by Razzaq-Formatter ✨

import InsightPillar from '../pillars/insight_pillar.js';

export default {
  key: 'extract_user_facts',

  async execute(data) {
    await InsightPillar.extractFactsFromMessage(data.smsg);
  },
};
