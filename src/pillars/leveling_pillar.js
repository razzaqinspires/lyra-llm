// src/pillars/leveling_pillar.js
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import SocialCore from '../core/social_core.js';
import { addJob } from '../core/jobQueue.js';

const XP_PER_LEVEL = 350;

function calculateLevel(xp) {
    return Math.floor(xp / XP_PER_LEVEL);
}

function getLevelProgress(xp) {
    const currentLevelXp = xp % XP_PER_LEVEL;
    return (currentLevelXp / XP_PER_LEVEL) * 100;
}

async function generateLevelUpImage(userId) {
    const user = SocialCore.getUserProfile(userId);
    const level = calculateLevel(user.xp);
    const progress = getLevelProgress(user.xp);

    const W = 1080, H = 300;
    const barHeight = 40;
    const progressWidth = Math.floor((W - 160) * (progress / 100));

    const svg = `
    <svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:#00c6ff;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#0072ff;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${W}" height="${H}" fill="#1a1a1a" />
      <text x="80" y="100" font-family="sans-serif" font-size="64" fill="#ffffff">LEVEL UP!</text>
      <text x="80" y="180" font-family="sans-serif" font-size="42" fill="#e0e0e0">${user.profile.fullName || user.pushName}</text>
      <text x="${W - 80}" y="100" font-family="sans-serif" font-size="72" fill="#00c6ff" text-anchor="end">Lv. ${level}</text>
      
      <rect x="80" y="${H - 80 - barHeight}" width="${W - 160}" height="${barHeight}" fill="#4a4a4a" rx="20"/>
      <rect x="80" y="${H - 80 - barHeight}" width="${progressWidth}" height="${barHeight}" fill="url(#grad)" rx="20"/>
    </svg>
    `;
    return sharp(Buffer.from(svg)).png().toBuffer();
}

function checkProgress(userId, oldXp, newXp, smsg, sock) {
    // Hanya proses notifikasi di grup
    if (!smsg.isGroup) return;

    const oldLevel = calculateLevel(oldXp);
    const newLevel = calculateLevel(newXp);
    
    if (newLevel > oldLevel) {
        // LEVEL UP!
        addJob('send_levelup_notification', { userId, smsgData: { chat: smsg.chat } });
    } else {
        // Cek threshold 80%
        const oldProgress = getLevelProgress(oldXp);
        const newProgress = getLevelProgress(newXp);
        
        if (oldProgress < 80 && newProgress >= 80) {
            const user = SocialCore.getUserProfile(userId);
            const message = `🔥 *PERHATIAN* 🔥\n@${userId.split('@')[0]} hampir mencapai *Level ${newLevel + 1}*! Teruslah berinteraksi!`;
            sock.sendMessage(smsg.chat, { text: message, mentions: [userId] });
        }
    }
}

export default { checkProgress, generateLevelUpImage };