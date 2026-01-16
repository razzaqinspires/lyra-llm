// Formatted by Razzaq-Formatter ✨

import {
  jidDecode,
  jidNormalizedUser,
  areJidsSameUser,
} from '@whiskeysockets/baileys';

export async function resolveJid(rawJid, sock, groupId) {
  if (!rawJid) return rawJid;
  try {
    const decoded = jidDecode(rawJid);
    if (!decoded || decoded.server !== 'lid') {
      return jidNormalizedUser(rawJid);
    }

    const store = sock.store;
    if (store && store.contacts) {
      for (const contact of Object.values(store.contacts)) {
        if (contact.lid === rawJid && contact.id) return contact.id;
      }
    }

    if (groupId) {
      try {
        const metadata = await sock.groupMetadata(groupId);
        for (const p of metadata.participants) {
          if (areJidsSameUser(p.id, rawJid)) return jidNormalizedUser(p.id);
        }
      } catch (e) {}
    }

    return rawJid;
  } catch (err) {
    return rawJid;
  }
}

export async function getName(rawJid, sock, options = {}) {
  if (!rawJid) return '';
  const { pushName, groupId } = options;
  if (pushName) return pushName;

  const jid = await resolveJid(rawJid, sock, groupId);
  const store = sock.store;

  if (store && store.contacts && store.contacts[jid]) {
    const contact = store.contacts[jid];
    return (
      contact.name || contact.verifiedName || contact.notify || 'Tanpa Nama'
    );
  }

  const decoded = jidDecode(jid) || {};
  return decoded.user || jid;
}
