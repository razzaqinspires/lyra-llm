// Formatted by Razzaq-Formatter ✨

import VersionControlPillar from '../pillars/version_control_pillar.js';

export default {
  key: 'sync_brain',

  async execute(data) {
    await VersionControlPillar.syncOrionBrain();
  },
};
