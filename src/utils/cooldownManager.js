// Formatted by Razzaq-Formatter ✨

class CooldownManager {
  constructor() {
    this.cooldowns = new Map();
  }

  _getKey(jid, featureName) {
    return `${jid}:${featureName}`;
  }

  isOnCooldown(jid, featureName) {
    const key = this._getKey(jid, featureName);
    const cooldownEndTime = this.cooldowns.get(key);

    if (cooldownEndTime && Date.now() < cooldownEndTime) {
      return true;
    }

    this.cooldowns.delete(key);
    return false;
  }

  setCooldown(jid, featureName, durationSeconds) {
    if (durationSeconds <= 0) return;

    const key = this._getKey(jid, featureName);
    const cooldownEndTime = Date.now() + durationSeconds * 1000;
    this.cooldowns.set(key, cooldownEndTime);

    setTimeout(
      () => {
        if (this.cooldowns.get(key) === cooldownEndTime) {
          this.cooldowns.delete(key);
        }
      },
      durationSeconds * 1000 + 100,
    );
  }

  getRemaining(jid, featureName) {
    const key = this._getKey(jid, featureName);
    const cooldownEndTime = this.cooldowns.get(key);

    if (!cooldownEndTime) {
      return 0;
    }

    const remainingMs = cooldownEndTime - Date.now();
    return remainingMs > 0 ? remainingMs / 1000 : 0;
  }
}

export default new CooldownManager();
