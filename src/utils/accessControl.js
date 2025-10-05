// Formatted by Razzaq-Formatter ✨

class AccessControl {
  static ROLE_HIERARCHY = {
    banned: 0,
    standard: 1,
    premium: 2,
    admin: 3,
    owner: 99,
  };

  static async getUserRole(jid, db, owners) {
    if (this.isOwner(jid, owners)) {
      return 'owner';
    }

    try {
      const userData = await db.users.get(jid);
      if (userData?.isBanned) {
        return 'banned';
      }

      return userData?.role || 'standard';
    } catch (error) {
      console.error(`[ACL] Gagal mengambil data user ${jid} dari DB:`, error);
      return 'standard';
    }
  }

  static isOwner(jid, owners) {
    if (!jid || typeof jid !== 'string' || !Array.isArray(owners)) {
      return false;
    }

    const normalizedJid = jid.split('@')[0].replace(/[^0-9]/g, '');

    return owners.some((owner) => owner === normalizedJid);
  }

  static canExecute(userRole, requiredPermission) {
    const userLevel = this.ROLE_HIERARCHY[userRole] ?? 1;
    const requiredLevel = this.ROLE_HIERARCHY[requiredPermission] ?? 1;

    return userLevel >= requiredLevel;
  }
}

export default AccessControl;
