// ./src/pillars/game_pillar.js (Mesin Game MMORPG Lyra AI - Final)
import fs from 'fs/promises';
import SocialCore from '../core/social_core.js';
import { db } from '../../database.js';
import { createButtonMessage } from '../utils/interactive_message_builder.js';
import llmProvider from '../lib/llmProvider.js';
import Auditor from './auditor_pillar.js';

// Helper untuk format durasi
function formatDuration(ms) {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} menit, ${seconds} detik`;
}

class GamePillar {
  constructor() {
    this.gameData = {};
    this._loadGameData();
  }

  async _loadGameData() {
    // Asumsi game_data.json ada di dalam folder database
    this.gameData = JSON.parse(
      await fs.readFile('./src/database/game_data.json', 'utf-8')
    );
    console.log('[GamePillar] Buku Dunia (game_data.json) berhasil dimuat.');
  }

  // --- FUNGSI UTAMA ANTARMUKA ---

  /**
   * Memulai hub utama game, menampilkan menu pilihan kepada pengguna.
   */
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

  /**
   * Memulai alur eksplorasi, bisa memicu pertarungan atau event lain.
   */
  async explore(smsg, sock, session) {
    const userProfile = SocialCore.getUserProfile(smsg.sender);
    const locationData = this.gameData.locations[userProfile.game.location];

    if (!locationData) throw new Error('Lokasi saat ini tidak valid.');

    await smsg.reply(`Kamu menjelajahi *${locationData.name}*...`);

    // Roll untuk event
    const roll = Math.random();
    if (roll < 0.6 && locationData.monsters.length > 0) {
      // 60% kemungkinan bertemu monster
      const monsterId =
        locationData.monsters[
          Math.floor(Math.random() * locationData.monsters.length)
        ];
      await this.startCombat(smsg, sock, session, monsterId);
    } else if (roll < 0.85) {
      // 25% kemungkinan menemukan item
      await smsg.reply('Kamu menemukan sebuah peti tua di semak-semak!');
      // TODO: Logika loot item
    } else {
      // 15% event naratif
      const prompt = `Buat deskripsi naratif singkat (1-2 kalimat) tentang suasana di lokasi bernama "${locationData.name}". Fokus pada detail sensorik seperti suara, bau, atau pemandangan.`;
      const narrative = await llmProvider.generate(prompt, 'narrative');
      await smsg.reply(narrative);
    }
  }

  // --- FUNGSI INTI PERTARUNGAN ---

  /**
   * Memulai sesi pertarungan dengan monster.
   */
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

    const text =
      `⚔️ Kamu bertemu *${monsterData.name}* (Lv. ${monsterData.level})!\n\n` +
      `*${userProfile.profile.name}:* ❤️ ${userProfile.game.hp}/${userProfile.game.max_hp}\n` +
      `*${monsterData.name}:* ❤️ ${monsterData.hp}/${monsterData.hp}\n\n` +
      `Apa tindakanmu?`;
    const buttons = [
      { id: 'attack', text: 'Serang' },
      { id: 'flee', text: 'Kabur' },
    ];
    await sock.sendMessage(smsg.chat, createButtonMessage(text, buttons));
  }

  /**
   * Memproses satu giliran pertarungan.
   */
  async handleCombatTurn(smsg, sock, session, choice) {
    const combatState = session[smsg.chat]?.combat;
    if (!combatState) return true; // Sesi pertarungan tidak valid, hentikan.

    const userProfile = SocialCore.getUserProfile(combatState.playerId);
    let player = userProfile.game;
    let monster = combatState.monster;
    let combatLog = [];

    // Giliran Pemain
    if (choice === 'attack') {
      const playerDamage = Math.max(
        1,
        player.stats.str - (monster.def || 0) + Math.floor(Math.random() * 3)
      );
      monster.current_hp -= playerDamage;
      combatLog.push(
        `💥 Kamu menyerang *${monster.name}* dan memberikan *${playerDamage}* kerusakan!`
      );
    } else if (choice === 'flee') {
      if (Math.random() < 0.5) {
        // 50% kemungkinan kabur
        await smsg.reply('Kamu berhasil kabur dari pertarungan!');
        return true; // Pertarungan selesai
      } else {
        combatLog.push('Kamu gagal kabur!');
      }
    }

    // Cek jika monster kalah
    if (monster.current_hp <= 0) {
      return await this.handleVictory(smsg, sock, combatState);
    }

    // Giliran Monster
    const monsterDamage = Math.max(
      1,
      monster.attack - (player.armor || 0) + Math.floor(Math.random() * 3)
    );
    player.hp -= monsterDamage;
    combatLog.push(
      `🩸 *${monster.name}* menyerangmu dan memberikan *${monsterDamage}* kerusakan!`
    );

    // Cek jika pemain kalah
    if (player.hp <= 0) {
      return await this.handleDefeat(smsg, sock, combatState);
    }

    // Lanjutkan pertarungan
    const text =
      `${combatLog.join('\n')}\n\n` +
      `*${userProfile.profile.name}:* ❤️ ${player.hp}/${player.max_hp}\n` +
      `*${monster.name}:* ❤️ ${monster.current_hp}/${monster.hp}\n\n` +
      `Giliranmu selanjutnya!`;
    const buttons = [
      { id: 'attack', text: 'Serang' },
      { id: 'flee', text: 'Kabur' },
    ];
    await sock.sendMessage(smsg.chat, createButtonMessage(text, buttons));

    // Simpan state pertarungan terbaru ke sesi
    session[smsg.chat].combat.player = player;
    session[smsg.chat].combat.monster = monster;

    return false; // Pertarungan berlanjut
  }

  /**
   * Menangani logika kemenangan pertarungan.
   */
  async handleVictory(smsg, sock, combatState) {
    const userProfile = SocialCore.getUserProfile(combatState.playerId);
    const monster = combatState.monster;

    userProfile.profile.xp_game += monster.xp_reward;

    let lootLog = '';
    monster.drops.forEach((drop) => {
      if (Math.random() < drop.chance) {
        userProfile.game.inventory.push(drop.item_id);
        lootLog += `\n- Kamu mendapatkan: *${this.gameData.items[drop.item_id].name}*`;
      }
    });

    let victoryText =
      `🎉 *KEMENANGAN!*\n\nKamu berhasil mengalahkan *${monster.name}*.\n` +
      `Kamu mendapatkan *${monster.xp_reward} XP*.${lootLog}`;

    const newLevel = SocialCore.levelUpCheck(combatState.playerId);
    if (newLevel) {
      victoryText += `\n\n✨ **LEVEL UP!** ✨\nKamu sekarang mencapai Level *${newLevel}*! HP dan MP dipulihkan sepenuhnya.`;
    }

    await smsg.reply(victoryText);
    return true; // Pertarungan selesai
  }

  /**
   * Menangani logika kekalahan pertarungan.
   */
  async handleDefeat(smsg, sock, combatState) {
    const userProfile = SocialCore.getUserProfile(combatState.playerId);
    userProfile.game.hp = 1; // Kembali hidup dengan 1 HP
    userProfile.game.location = 'Avanthale_Town_Square'; // Kembali ke kota

    await smsg.reply(
      `☠️ Kamu telah dikalahkan...\nKamu terbangun kembali di *Alun-Alun Kota Avanthale* dengan sisa tenaga yang ada.`
    );
    return true; // Pertarungan selesai
  }
}

export default new GamePillar();
