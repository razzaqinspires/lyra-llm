// Formatted by Razzaq-Formatter ✨

import { getDevice, downloadMediaMessage } from '@whiskeysockets/baileys';
import { getName, resolveJid } from '../utils/jidResolver.js'; // 'utils' bukan 'lib'
import { db } from '../../database.js';

export default async function serialize(m, sock) {
  if (!m) return null;
  if (!db || !db.metadata || !db.contacts) {
    console.error('[Serializer] KESALAHAN KRITIS: Database belum siap.');
    return null;
  }

  const smsg = {};
  smsg.key = m.key;
  smsg.message = m.message;
  smsg.chat = m.key.remoteJid;
  smsg.isGroup = smsg.chat.endsWith('@g.us');

  // --- PENINGKATAN #1: Purifikasi JID Pengirim di Sumbernya ---
  const rawSender = smsg.isGroup ? m.key.participant : m.key.remoteJid;
  smsg.sender = await resolveJid(rawSender, sock, smsg.chat);

  smsg.pushName = await getName(smsg.sender, sock, { pushName: m.pushName });
  if (!smsg.sender.includes('@lid')) {
    // Hanya simpan kontak yang sudah bersih
    db.contacts
      .set(smsg.sender, { name: smsg.pushName, lastSeen: Date.now() })
      .catch(() => {});
  }

  const messageContent = smsg.message;
  if (!messageContent) return smsg;

  smsg.type = Object.keys(messageContent)[0];
  smsg.text =
    messageContent.conversation ||
    messageContent[smsg.type]?.text ||
    messageContent[smsg.type]?.caption ||
    '';
  smsg.mime = messageContent[smsg.type]?.mimetype || null;

  // --- PENINGKATAN #2: Purifikasi JID yang di-Mention ---
  const rawMentioned =
    messageContent[smsg.type]?.contextInfo?.mentionedJid || [];
  smsg.mentionedJid = await Promise.all(
    rawMentioned.map((jid) => resolveJid(jid, sock, smsg.chat))
  );

  if (smsg.isGroup) {
    smsg.groupMetadata = await db.metadata.get(smsg.chat);
    if (!smsg.groupMetadata) {
      try {
        smsg.groupMetadata = await sock.groupMetadata(smsg.chat);
        if (smsg.groupMetadata)
          await db.metadata.set(smsg.chat, smsg.groupMetadata);
      } catch (e) {
        smsg.groupMetadata = null;
      }
    }

    if (smsg.groupMetadata && Array.isArray(smsg.groupMetadata.participants)) {
      const senderMetadata = smsg.groupMetadata.participants.find(
        (p) => p.id === smsg.sender
      );
      smsg.isAdmin = !!senderMetadata?.admin;
      const botJid = await resolveJid(sock.user.id, sock);
      const botMetadata = smsg.groupMetadata.participants.find(
        (p) => p.id === botJid
      );
      smsg.isBotAdmin = !!botMetadata?.admin;
    } else {
      smsg.isAdmin = false;
      smsg.isBotAdmin = false;
    }
  }

  const quotedMessageContainer =
    messageContent[smsg.type]?.contextInfo?.quotedMessage;
  smsg.quoted = null;
  if (quotedMessageContainer) {
    // --- PENINGKATAN #3: Purifikasi JID Partisipan di Pesan yang Dikutip ---
    const rawQuotedParticipant =
      messageContent[smsg.type].contextInfo.participant;
    const resolvedQuotedParticipant = await resolveJid(
      rawQuotedParticipant,
      sock,
      smsg.chat
    );

    const botJid = await resolveJid(sock.user.id, sock);
    const fakeQuotedMsg = {
      key: {
        remoteJid: smsg.chat,
        fromMe: resolvedQuotedParticipant === botJid,
        id: messageContent[smsg.type].contextInfo.stanzaId,
        participant: resolvedQuotedParticipant, // Gunakan JID yang sudah bersih
      },
      message: quotedMessageContainer,
      pushName: '', // Akan diisi oleh panggilan rekursif
    };
    smsg.quoted = await serialize(fakeQuotedMsg, sock);
  }

  smsg.reply = (content, options = {}) => {
    const payload = typeof content === 'string' ? { text: content } : content;
    return sock.sendMessage(smsg.chat, payload, {
      quoted: m,
      ...options,
    });
  };

  smsg.react = (emoji) =>
    sock.sendMessage(smsg.chat, {
      react: { text: emoji, key: smsg.key },
    });

  smsg.download = () => {
    const messageToDownload = smsg.quoted?.message || smsg.message;
    if (!messageToDownload)
      throw new Error('Tidak ada media yang bisa diunduh.');
    return downloadMediaMessage(
      messageToDownload,
      'buffer',
      {},
      {
        logger: pino({ level: 'silent' }),
        reuploadRequest: sock.updateMediaMessage,
      }
    );
  };

  return smsg;
}
