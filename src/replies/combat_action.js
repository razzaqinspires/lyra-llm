// ./src/replies/combat_action.js
import GamePillar from '../pillars/game_pillar.js';

export default {
  key: 'combat_action',
  async execute(smsg, sessionData, { sock, session }) {
    const choice =
      smsg.message.buttonsResponseMessage?.selectedButtonId ||
      smsg.text.toLowerCase().trim();
    const combatEnded = await GamePillar.handleCombatTurn(
      smsg,
      sock,
      session,
      choice
    );
    return combatEnded;
  },
};
