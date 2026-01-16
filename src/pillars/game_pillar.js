// ./src/pillars/game_pillar.js (Mesin Game MMORPG Lyra AI - Final)
import fs from 'fs/promises';
import path from 'path';
import SocialCore from '../core/social_core.js';
import {
  createButtonMessage,
  createListMessage,
} from '../utils/interactive_message_builder.js';
import llmProvider from '../lib/llmProvider.js';
import Auditor from './auditor_pillar.js';

class GamePillar {
  constructor() {
    this.gameData = {};
    this._loadGameData().catch((e) =>
      console.error('[GamePillar] Gagal memuat Buku Dunia:', e)
    );
  }

  async _loadGameData() {
    const gameDataPath = path.resolve('./src/database/game_data.json');
    this.gameData = JSON.parse(await fs.readFile(gameDataPath, 'utf-8'));
    console.log('[GamePillar] Buku Dunia (game_data.json) berhasil dimuat.');
  }

  // --- FUNGSI UTAMA ANTARMUKA ---

  async startGameHub(smsg, sock, session) {
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const locationData = this.gameData.locations[userProfile.game.location];
    const hubText =
      `Selamat datang kembali, *${userProfile.profile.name}*!\n\n` +
      `📍 Lokasi: *${locationData?.name || 'Tidak Diketahui'}*\n` +
      `❤️ HP: ${userProfile.game.hp}/${userProfile.game.max_hp}\n` +
      `✨ MP: ${userProfile.game.mp}/${userProfile.game.max_mp}`;
    const buttons = [
      { id: 'explore', text: 'Jelajahi' },
      { id: 'status', text: 'Status Karakter' },
      { id: 'inventory', text: 'Inventaris' },
    ];
    const buttonMessage = createButtonMessage(
      hubText,
      buttons,
      'Apa yang ingin kamu lakukan, petualang?'
    );
    await sock.sendMessage(smsg.chat, buttonMessage);
    session[smsg.chat] = { expecting: 'game_hub_selection' };
  }

  async explore(smsg, sock, session) {
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const locationData = this.gameData.locations[userProfile.game.location];
    if (!locationData) throw new Error('Lokasi saat ini tidak valid.');

    await smsg.react('🗺️');
    await smsg.reply(`Kamu menjelajahi *${locationData.name}*...`);
    await new Promise((r) => setTimeout(r, 2000)); // Jeda dramatis

    const roll = Math.random();
    if (roll < 0.6 && locationData.monsters.length > 0) {
      // 60% bertemu monster
      const monsterId =
        locationData.monsters[
          Math.floor(Math.random() * locationData.monsters.length)
        ];
      return await this.startCombat(smsg, sock, session, monsterId);
    } else if (roll < 0.85) {
      // 25% menemukan item (jika ada)
      const possibleLoot =
        this.gameData.items_by_location?.[userProfile.game.location];
      if (possibleLoot && possibleLoot.length > 0) {
        const itemFound =
          possibleLoot[Math.floor(Math.random() * possibleLoot.length)];
        userProfile.game.inventory.push(itemFound.item_id);
        await smsg.reply(
          `Kamu menemukan sebuah peti tua dan mendapatkan: *${this.gameData.items[itemFound.item_id].name}*!`
        );
      } else {
        await smsg.reply(
          'Kamu tidak menemukan apa-apa selain pemandangan yang indah.'
        );
      }
    } else {
      // 15% event naratif
      const prompt = `Buat deskripsi naratif singkat (1-2 kalimat) tentang suasana di lokasi bernama "${locationData.name}". Fokus pada detail sensorik.`;
      const narrative = await llmProvider.generate(prompt, 'narrative');
      await smsg.reply(narrative);
    }
  }

  async showInventory(smsg, sock) {
    // ... (fungsi ini tidak berubah dari versi sebelumnya)
  }

  // --- FUNGSI INTI PERTARUNGAN ---

  async startCombat(smsg, sock, session, monsterId) {
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const monsterData = this.gameData.monsters[monsterId];

    session[smsg.chat] = {
      expecting: 'combat_action',
      combat: {
        playerId: smsg.sender,
        monster: { ...monsterData, current_hp: monsterData.hp },
      },
    };
    const text = `⚔️ Kamu bertemu *${monsterData.name}* (Lv. ${monsterData.level})!\n\n*${userProfile.profile.name}:* ❤️ ${userProfile.game.hp}/${userProfile.game.max_hp}\n*${monsterData.name}:* ❤️ ${monsterData.hp}/${monsterData.hp}\n\nApa tindakanmu?`;
    const buttons = [
      { id: 'attack', text: 'Serang 🗡️' },
      { id: 'skill', text: 'Skill ✨' },
      { id: 'flee', text: 'Kabur 🏃' },
    ];
    await sock.sendMessage(smsg.chat, createButtonMessage(text, buttons));
  }

  async handleCombatTurn(smsg, sock, session, choice) {
    const combatState = session[smsg.chat]?.combat;
    if (!combatState) return true;

    const userProfile = SocialCore.getUserProfile(combatState.playerId);
    let player = userProfile.game;
    let monster = combatState.monster;
    let combatLog = [];

    // Giliran Pemain
    if (choice === 'attack') {
      const playerDamage = Math.max(
        1,
        player.stats.str - (monster.def || 0) + Math.floor(Math.random() * 5)
      );
      monster.current_hp = Math.max(0, monster.current_hp - playerDamage);
      combatLog.push(
        `💥 Kamu menyerang *${monster.name}* dan memberikan *${playerDamage}* kerusakan!`
      );
    } else if (choice === 'flee') {
      if (Math.random() < 0.5) {
        await smsg.reply('Kamu berhasil kabur dari pertarungan!');
        return true;
      } else {
        combatLog.push('Kamu gagal kabur!');
      }
    } else if (choice === 'skill') {
      combatLog.push(
        'Kamu mencoba menggunakan skill, tetapi belum mempelajarinya!'
      );
    } else {
      return false; // Abaikan input tidak valid
    }

    if (monster.current_hp <= 0) {
      return await this.handleVictory(smsg, sock, combatState);
    }

    // Giliran Monster
    const monsterDamage = Math.max(
      1,
      monster.attack - (player.armor || 0) + Math.floor(Math.random() * 3)
    );
    player.hp = Math.max(0, player.hp - monsterDamage);
    combatLog.push(
      `🩸 *${monster.name}* menyerangmu dan memberikan *${monsterDamage}* kerusakan!`
    );

    if (player.hp <= 0) {
      return await this.handleDefeat(smsg, sock, combatState);
    }

    const text = `${combatLog.join('\n')}\n\n*${userProfile.profile.name}:* ❤️ ${player.hp}/${player.max_hp}\n*${monster.name}:* ❤️ ${monster.current_hp}/${monster.hp}\n\nGiliranmu selanjutnya!`;
    const buttons = [
      { id: 'attack', text: 'Serang 🗡️' },
      { id: 'skill', text: 'Skill ✨' },
      { id: 'flee', text: 'Kabur 🏃' },
    ];
    await sock.sendMessage(smsg.chat, createButtonMessage(text, buttons));

    session[smsg.chat].combat.player = player;
    session[smsg.chat].combat.monster = monster;
    return false;
  }

  async handleVictory(smsg, sock, combatState) {
    const userProfile = SocialCore.getUserProfile(combatState.playerId);
    const monster = combatState.monster;

    userProfile.profile.xp_game += monster.xp_reward;
    let lootLog = '';
    if (monster.drops) {
      monster.drops.forEach((drop) => {
        if (Math.random() < drop.chance) {
          userProfile.game.inventory.push(drop.item_id);
          lootLog += `\n- Kamu mendapatkan: *${this.gameData.items[drop.item_id].name}*`;
        }
      });
    }

    let victoryText = `🎉 *KEMENANGAN!*\n\nKamu berhasil mengalahkan *${monster.name}*.\nKamu mendapatkan *${monster.xp_reward} XP*.${lootLog}`;

    const newLevel = SocialCore.levelUpCheck(combatState.playerId);
    if (newLevel) {
      victoryText += `\n\n✨ **LEVEL UP!** ✨\nKamu sekarang mencapai Level *${newLevel}*! HP dan MP dipulihkan sepenuhnya, dan stat meningkat!`;
      Auditor.report(
        `⚔️ Pengguna ${userProfile.profile.name} telah naik ke Level ${newLevel}!`
      );
    }

    await smsg.reply(victoryText);
    return true;
  }

  async handleDefeat(smsg, sock, combatState) {
    const userProfile = SocialCore.getUserProfile(combatState.playerId);
    userProfile.game.hp = 1;
    userProfile.game.location = 'Avanthale_Town_Square';

    await smsg.reply(
      `☠️ Kamu telah dikalahkan...\nKamu terbangun kembali di *Alun-Alun Kota Avanthale* dengan sisa tenaga yang ada.`
    );
    return true;
  }
}

export default new GamePillar();
