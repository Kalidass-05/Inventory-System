/**
 * In-memory JWT revocation store keyed by token JTI.
 * Automatically prunes expired token entries so memory remains bounded.
 */
class TokenBlacklist {
  constructor() {
    this.revoked = new Map();
  }

  revoke(jti, expUnixSeconds) {
    if (!jti) return;
    const expiresAtMs = expUnixSeconds ? expUnixSeconds * 1000 : Date.now() + 8 * 3600 * 1000;
    this.revoked.set(jti, expiresAtMs);
    this.prune();
  }

  isRevoked(jti) {
    if (!jti) return false;
    const expiresAtMs = this.revoked.get(jti);
    if (!expiresAtMs) return false;
    if (Date.now() > expiresAtMs) {
      this.revoked.delete(jti);
      return false;
    }
    return true;
  }

  prune() {
    const now = Date.now();
    for (const [key, expiresAtMs] of this.revoked.entries()) {
      if (now > expiresAtMs) {
        this.revoked.delete(key);
      }
    }
  }

  clear() {
    this.revoked.clear();
  }
}

module.exports = new TokenBlacklist();

