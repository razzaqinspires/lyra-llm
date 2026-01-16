// ./src/utils/profile_template.js (Final - Dengan Template Ganda Superior)

// Helper untuk keamanan, mencegah injeksi HTML dari data pengguna.
const escapeHTML = (str) => {
  if (!str || typeof str !== 'string') return '';
  return str.replace(
    /[&<>"']/g,
    (match) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[match]
  );
};

export function getProfileHTML(userData, mode = 'default') {
  // --- MODE KARTU KARAKTER RPG ---
  if (mode === 'rpg') {
    const { profile, game, familiarity } = userData;
    const isOwner = familiarity === 'Pencipta';

    // Data yang sudah dibersihkan dan diformat
    const name = escapeHTML(profile.name || 'Anonymous');
    const level = profile.level || 1;
    const className = escapeHTML(profile.class || 'Novice');
    const race = escapeHTML(profile.race || 'Unknown');
    const avatarUrl =
      profile.avatarUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1a1a1a&color=fff&bold=true`;

    const hpPercent = Math.max(0, Math.min(100, (game.hp / game.max_hp) * 100));
    const mpPercent = Math.max(0, Math.min(100, (game.mp / game.max_mp) * 100));
    const xpPercent = Math.max(
      0,
      Math.min(100, (profile.xp_game / profile.next_level_xp) * 100)
    );

    const accentColor = isOwner ? '#E5C100' : '#C70039';
    const bgColor = isOwner
      ? 'linear-gradient(145deg, #2d2a1a, #1a190f)'
      : 'linear-gradient(145deg, #2a0e14, #1a0f0f)';

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@700&family=Lato:wght@400;700&display=swap');
                body { margin: 0; font-family: 'Lato', sans-serif; background: transparent; width: 1280px; height: 720px; color: #EAEAEA; }
                .card { width: 100%; height: 100%; background: ${bgColor}; display: flex; align-items: center; padding: 50px; box-sizing: border-box; position: relative; }
                .character-art { position: absolute; right: 0; bottom: 0; width: 55%; height: 100%; opacity: 0.15; object-fit: cover; }
                .main-content { z-index: 2; display: flex; align-items: center; gap: 40px; }
                .avatar-frame { width: 220px; height: 220px; border: 5px solid ${accentColor}; border-radius: 50%; padding: 8px; box-shadow: 0 0 25px ${accentColor}90; }
                .avatar { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
                .info-panel { width: 800px; }
                .header { border-bottom: 2px solid ${accentColor}50; padding-bottom: 10px; margin-bottom: 20px; }
                .name { font-family: 'Cinzel', serif; font-size: 60px; font-weight: 700; color: #FFFFFF; }
                .title { font-size: 24px; color: ${accentColor}; }
                .bars { display: flex; flex-direction: column; gap: 15px; margin-top: 25px; }
                .bar-container { background: #111; border-radius: 10px; height: 30px; border: 1px solid #444; padding: 3px; }
                .bar { height: 100%; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; text-shadow: 1px 1px 2px #000; }
                .bar-label { position: absolute; left: 15px; font-size: 16px; font-weight: 700; }
                .hp-bar { background: linear-gradient(to right, #e53935, #b71c1c); width: ${hpPercent}%; }
                .mp-bar { background: linear-gradient(to right, #1e88e5, #0d47a1); width: ${mpPercent}%; }
                .xp-bar { background: linear-gradient(to right, #fdd835, #f57f17); width: ${xpPercent}%; }
                .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-top: 30px; text-align: center; }
                .stat-box { background: rgba(0,0,0,0.2); padding: 15px; border-radius: 10px; border: 1px solid #444; }
                .stat-value { font-size: 36px; font-weight: 700; color: ${accentColor}; }
                .stat-name { font-size: 18px; color: #AAA; }
            </style>
        </head>
        <body>
            <div class="card" id="rpg-card">
                <img src="https://i.ibb.co/mCbQZ7m/fantasy-art-warrior.jpg" class="character-art" />
                <div class="main-content">
                    <div class="avatar-frame"><img src="${avatarUrl}" class="avatar" /></div>
                    <div class="info-panel">
                        <div class="header">
                            <div class="name">${name}</div>
                            <div class="title">Lv. ${level} ${className} | ${race}</div>
                        </div>
                        <div class="bars">
                            <div class="bar-container"><div class="bar hp-bar">${game.hp} / ${game.max_hp}</div><span class="bar-label">HP</span></div>
                            <div class="bar-container"><div class="bar mp-bar">${game.mp} / ${game.max_mp}</div><span class="bar-label">MP</span></div>
                            <div class="bar-container"><div class="bar xp-bar">${profile.xp_game} / ${profile.next_level_xp}</div><span class="bar-label">XP</span></div>
                        </div>
                        <div class="stats-grid">
                            <div class="stat-box"><div class="stat-value">${game.stats.str}</div><div class="stat-name">STR</div></div>
                            <div class="stat-box"><div class="stat-value">${game.stats.dex}</div><div class="stat-name">DEX</div></div>
                            <div class="stat-box"><div class="stat-value">${game.stats.int}</div><div class="stat-name">INT</div></div>
                            <div class="stat-box"><div class="stat-value">${game.stats.vit}</div><div class="stat-name">VIT</div></div>
                        </div>
                    </div>
                </div>
            </div>
        </body>
        </html>`;
  }

  // --- MODE KARTU PROFIL DEFAULT ---
  else {
    const { profile, xp, familiarity } = userData;
    const isPremium = familiarity === 'Pencipta';

    const fullName = escapeHTML(profile.fullName || 'Anonymous');
    const level = Math.floor((xp || 0) / 100);
    const avatarUrl =
      profile.avatarUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`;
    const race = escapeHTML(profile.race || 'Unknown');
    const zodiac = escapeHTML(profile.zodiac || 'N/A');

    const accentColor = isPremium ? '#FFD700' : '#00A8FF';

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;700;900&display=swap');
                body { margin: 0; font-family: 'Roboto', sans-serif; background-color: transparent; width: 1280px; height: 720px; }
                .card { width: 1280px; height: 720px; background: linear-gradient(135deg, #0D1B2A, #1B263B); color: #E0E1DD; display: flex; align-items: center; padding: 60px; box-sizing: border-box; position: relative; overflow: hidden; }
                .card::before { content: ''; position: absolute; top: -50%; left: -50%; width: 200%; height: 200%; background-image: radial-gradient(circle at 20% 20%, ${accentColor}10, transparent 20%), radial-gradient(circle at 80% 70%, #415A7730, transparent 30%); animation: rotate 20s linear infinite; }
                @keyframes rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                .avatar-container { min-width: 260px; width: 260px; height: 260px; border-radius: 50%; border: 6px solid ${accentColor}; box-shadow: 0 0 30px ${accentColor}80; margin-right: 60px; padding: 10px; background: #0D1B2A; z-index: 2; }
                .avatar { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
                .info-container { z-index: 2; }
                .name { font-size: 64px; font-weight: 900; text-shadow: 0 0 10px #00000080; }
                .level { font-size: 32px; font-weight: 400; color: #A9B4C2; margin-top: 10px; }
                .stats { margin-top: 40px; display: flex; flex-direction: column; gap: 15px; }
                .stat-item { font-size: 24px; }
                .stat-label { font-weight: 700; color: ${accentColor}; margin-right: 15px; }
                .signature { position: absolute; bottom: 20px; left: 30px; font-size: 18px; color: #E0E1DD40; z-index: 2; }
            </style>
        </head>
        <body>
            <div class="card" id="profile-card">
                <div class="avatar-container">
                    <img src="${avatarUrl}" class="avatar" />
                </div>
                <div class="info-container">
                    <div class="name">${fullName}</div>
                    <div class="level">Level ${level} (XP: ${xp})</div>
                    <div class="stats">
                        <div class="stat-item"><span class="stat-label">Ras:</span> ${race}</div>
                        <div class="stat-item"><span class="stat-label">Zodiak:</span> ${zodiac}</div>
                        <div class="stat-item"><span class="stat-label">Status:</span> ${familiarity}</div>
                    </div>
                </div>
                <div class="signature">Generated by Lyra AI</div>
            </div>
        </body>
        </html>`;
  }
}
