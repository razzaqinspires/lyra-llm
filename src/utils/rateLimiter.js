// Formatted by Razzaq-Formatter ✨

class RateLimiter {
  constructor() {
    this.MESSAGE_LIMIT = 5;
    this.TIME_WINDOW_MS = 5000;

    this.userRequests = new Map();

    this.notifiedUsers = new Set();
  }

  check(jid) {
    const now = Date.now();
    const windowStart = now - this.TIME_WINDOW_MS;

    const requestTimestamps = this.userRequests.get(jid) || [];

    const recentTimestamps = requestTimestamps.filter((ts) => ts > windowStart);

    if (recentTimestamps.length >= this.MESSAGE_LIMIT) {
      this.userRequests.set(jid, recentTimestamps);
      return false;
    }

    recentTimestamps.push(now);
    this.userRequests.set(jid, recentTimestamps);

    this.notifiedUsers.delete(jid);
    return true;
  }

  shouldNotify(jid) {
    if (this.notifiedUsers.has(jid)) {
      return false;
    }
    this.notifiedUsers.add(jid);

    setTimeout(() => this.notifiedUsers.delete(jid), this.TIME_WINDOW_MS * 2);
    return true;
  }
}

export default new RateLimiter();
