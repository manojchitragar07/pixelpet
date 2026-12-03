const { app, safeStorage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class SessionStore {
  constructor(customPath = null) {
    this._customPath = customPath;
  }

  _getFilePath() {
    if (this._customPath) return this._customPath;
    return path.join(app.getPath("userData"), "pixel-pet-user.dat");
  }

  save(user) {
    if (!user || !user.id || !UUID_RE.test(String(user.id))) {
      this.clear();
      return;
    }
    const filePath = this._getFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const payload = JSON.stringify({
      id: String(user.id),
      name: String(user.name || ""),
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
      const raw = parsed.enc
        ? safeStorage && safeStorage.isEncryptionAvailable()
          ? JSON.parse(safeStorage.decryptString(Buffer.from(parsed.data, "base64")))
          : null
        : JSON.parse(parsed.data);

      if (!raw?.id || !UUID_RE.test(String(raw.id))) {
        this.clear();
        return null;
      }
      return { id: String(raw.id), name: String(raw.name || "") };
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
