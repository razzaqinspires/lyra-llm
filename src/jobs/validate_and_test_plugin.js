// Formatted by Razzaq-Formatter ✨

import QAPillar from '../pillars/qa_pillar.js';

export default {
  key: 'validate_and_test_plugin',

  async execute(data) {
    await QAPillar.generateAndRunTests(data.featureName, data.filePath);
  },
};
