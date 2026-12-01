const { app, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

class SessionStore {
  constructor(customPath = null) {
    this._customPath = customPath;
  }

  _getFilePath() {
    if (this._customPath) return this._customPath;
    return path.join(app.getPath("userData"), "pixel-pet-session.dat");
  }

  save(session) {
    if (!session || !session.access_token || !session.refresh_token) {
      this.clear();
      return;
    }
    const filePath = this._getFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const payload = JSON.stringify({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at || null,
    });

    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(payload);
      fs.writeFileSync(filePath, JSON.stringify({ enc: true, data: encrypted.toString("base64") }), {
        mode: 0o600,
      });
    } else {
      fs.writeFileSync(filePath, JSON.stringify({ enc: false, data: payload }), {
        mode: 0o600,
      });
    }
  }

  load() {
    const filePath = this._getFilePath();
    if (!fs.existsSync(filePath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (parsed.enc) {
        if (!safeStorage || !safeStorage.isEncryptionAvailable()) return null;
        const decrypted = safeStorage.decryptString(Buffer.from(parsed.data, "base64"));
        return JSON.parse(decrypted);
      }
      return JSON.parse(parsed.data);
    } catch {
      this.clear();
      return null;
    }
  }

  clear() {
    const filePath = this._getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

module.exports = { SessionStore };
