// Formatted by Razzaq-Formatter ✨

import PilarAnalis from '../pillars/analyst_pillar.js';
import Auditor from '../pillars/auditor_pillar.js';
import { addJob } from '../core/jobQueue.js';

export default {
  key: 'initiate_feature_dialogue',

  async execute(data) {
    const { smsg, sock, collection } = data;
    try {
      Auditor.report(`*Pilar Analis* mulai menganalisis permintaan pengguna: "${smsg.text}"`);

      const decision = await PilarAnalis.analyzeRequest(smsg.text);

      Auditor.report(
        `*Keputusan Analis:*\n- Tipe: \`${decision.decision}\`\n- Target Fitur: \`${decision.feature_name}\`\n- Persyaratan: ${decision.requirements}`,
      );

      if (decision.decision === 'new_feature') {
        addJob('generate_new_feature', {
          featureRequest: decision.requirements,
          featureName: decision.feature_name,
          sock,
        });
      } else if (decision.decision === 'update_feature') {
        addJob('update_existing_feature', {
          featureName: decision.feature_name,
          updateRequest: decision.requirements,
          sock,
        });
      }
    } catch (e) {
      Auditor.report(`Dialog internal gagal: ${e.message}`);
    }
  },
};
