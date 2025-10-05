// Formatted by Razzaq-Formatter ✨

import fs from 'fs/promises';
import config from '../database/config/config.js';
import LevelingPillar from '../pillars/leveling_pillar.js';

const DB_PATH = './src/database/data/social_database.json';

let socialDB = {};

async function loadSocialDB() {
  try {
    const data = await fs.readFile(DB_PATH, 'utf-8');
    socialDB = JSON.parse(data);
    console.log(
      `[SocialCore] Berhasil memuat data sosial untuk ${Object.keys(socialDB).length} pengguna.`
    );
  } catch (e) {
    console.log(
      '[SocialCore] Database sosial tidak ditemukan, memulai dengan database kosong.'
    );
    socialDB = {};
  }
}

async function saveSocialDB() {
  try {
    await fs.writeFile(DB_PATH, JSON.stringify(socialDB, null, 2));
  } catch (e) {
    console.error('[SocialCore] Gagal menyimpan database sosial:', e);
  }
}

setInterval(saveSocialDB, 60 * 1000);

function getFamiliarity(xp) {
  if (xp <= 50) return 'Orang Asing';
  if (xp <= 200) return 'Kenalan Baru';
  if (xp <= 500) return 'Teman';
  return 'Sahabat';
}

function calculateXp(smsg) {
  let xp = 5;
  if (smsg.text.length > 50) xp += 10;
  if (smsg.quoted) xp += 3;
  return xp;
}

function getUserProfile(userId) {
  const isOwner = config.owner.some((num) => userId.startsWith(num));

  if (!socialDB[userId]) {
    const baseProfile = {
      xp: 0,
      familiarity: 'Orang Asing',
      knownFacts: { name: null },
      messageCount: 0,
      firstContact: new Date().toISOString(),
      premium: {
        status: false,
        expires: null,
        tier: null,
      },
      profile: {
        isRegistered: false,
        isSetup: false,
        fullName: null,
        dob: null,
        zodiac: null,
        race: null,
        class: 'Novice',
        gender: null,
        level: 1,
        xp_game: 0,
        next_level_xp: 100,
        character: {
          avatar: null,
          cover: null,
        },
        shareWorkout: false,
      },
      game: {
        stats: { str: 5, dex: 5, int: 5, vit: 10 },
        hp: 100,
        max_hp: 100,
        mp: 50,
        max_mp: 50,
        location: 'Avanthale_Town_Square',
        inventory: [],
        equipment: { weapon: null, armor: null },
      },
      learning: {}, // Untuk menyimpan progres belajar
      workout: {
        // Untuk menyimpan semua data olahraga
        currentSession: null,
        history: [],
        personalBests: {},
        weeklyPlan: null,
      },
    };

    if (isOwner) {
      baseProfile.xp = 9999;
      baseProfile.familiarity = 'Pencipta';
      baseProfile.knownFacts.name = 'Profesor';
      baseProfile.premium = {
        status: true,
        expires: null,
        tier: 'ULTIMATE',
      };
    }
    socialDB[userId] = baseProfile;
  }

  const user = socialDB[userId];
  if (!user.profile) {
    user.profile = {
      isSetup: false,
      fullName: null,
      dob: null,
      zodiac: null,
      race: null,
      character: { avatar: null, cover: null },
    };
  }
  if (!user.premium) {
    user.premium = {
      status: isOwner,
      expires: null,
      tier: isOwner ? 'ULTIMATE' : null,
    };
  }

  if (isOwner) {
    user.familiarity = 'Pencipta';
  }

  return socialDB[userId];
}

function processInteraction(smsg, sock) {
  const userId = smsg.sender;
  const profile = getUserProfile(userId);

  if (!profile) {
    console.error(
      `[SocialCore] Gagal mendapatkan atau membuat profil untuk: ${userId}`
    );
    return;
  }

  const oldXp = profile.xp;
  profile.xp += calculateXp(smsg);
  profile.messageCount++;

  // --- PENINGKATAN: Panggil Pilar Leveling ---
  LevelingPillar.checkProgress(userId, oldXp, profile.xp, smsg, sock);
  if (profile.familiarity === 'Pencipta') {
    profile.messageCount++;
    return;
  }

  profile.xp += calculateXp(smsg);
  profile.messageCount++;
  profile.familiarity = getFamiliarity(profile.xp);
}

function updateUserFacts(userId, newFacts) {
  const profile = getUserProfile(userId);
  if (profile) {
    Object.assign(profile.knownFacts, newFacts);
    console.log(
      `[SocialCore] Database sosial untuk ${userId} telah diperbarui.`
    );
  }
}

function getAllProfiles() {
  return socialDB;
}

function levelUpCheck(userId) {
  const profile = getUserProfile(userId);
  if (profile.profile.xp_game >= profile.profile.next_level_xp) {
    profile.profile.level++;
    profile.profile.xp_game -= profile.profile.next_level_xp;
    profile.profile.next_level_xp = Math.floor(
      profile.profile.next_level_xp * 1.5
    ); // Kurva XP

    // Tingkatkan stats dasar
    profile.game.stats.str++;
    profile.game.stats.dex++;
    profile.game.stats.int++;
    profile.game.max_hp += 10;
    profile.game.max_mp += 5;
    profile.game.hp = profile.game.max_hp; // Pulihkan HP/MP saat naik level
    profile.game.mp = profile.game.max_mp;

    return profile.profile.level; // Kembalikan level baru
  }
  return null; // Tidak ada kenaikan level
}

export default {
  getUserProfile,
  processInteraction,
  loadSocialDB,
  updateUserFacts,
  getAllProfiles,
  levelUpCheck,
};
