// ./src/plugins/profile.js
import SocialCore from '../core/social_core.js';
import { addJob } from '../core/jobQueue.js';

export default {
    name: 'profile',
    description: 'Menampilkan atau mengatur kartu profil pengguna.',
    aliases: ['me', 'profil'],

    async execute(sock, smsg, { session, args, collection }) {
        // Logika parsing argumen Anda yang canggih tetap dipertahankan
        const ownerNumbers = Array.isArray(collection.owner) ? collection.owner : [collection.owner];
        const isOwner = ownerNumbers.some(num => smsg.sender.startsWith(num));
        
        const rawArgs = smsg.text.split(' ').slice(1);
        const viewMode = rawArgs.includes('--view');
        const debugMode = rawArgs.includes('--debug');

        if (viewMode) {
            if (!smsg.isGroup) return smsg.reply('Opsi --view hanya untuk di grup.');
            
            const targetJid = smsg.quoted?.sender || smsg.mentionedJid[0] || (rawArgs.find(arg => arg.includes('@')) || '').replace('@', '') + '@s.whatsapp.net';
            if (!targetJid || !targetJid.includes('@s.whatsapp.net')) {
                return smsg.reply('Sebutkan target (@mention atau reply) untuk dilihat profilnya.');
            }
            
            await smsg.reply(`Memuat kartu profil untuk @${targetJid.split('@')[0]}...`);
            addJob('generate_profile_card', { smsg, targetJid });
            return;
        }

        if (smsg.isGroup) {
            return smsg.reply('Gunakan `.profile` di chat pribadi untuk melihat profilmu, atau `.profile --view <@target>` di grup.');
        }

        const user = SocialCore.getUserProfile(smsg.sender);
        // Cek jika profil sudah dibuat (logika ini bisa diperdalam)
        if (user && user.xp > 10) { 
            await smsg.reply('Memuat kartu profil Anda...');
            addJob('generate_profile_card', { smsg, targetJid: smsg.sender });
        } else {
            // (Logika setup profil interaktif Anda tetap di sini)
            session[smsg.chat] = { expecting: 'profile_setup_name' };
            await smsg.reply('Profil Anda belum dibuat atau belum lengkap. Mari kita buat sekarang!\n\nSiapa nama lengkap Anda?');
        }
    },
};