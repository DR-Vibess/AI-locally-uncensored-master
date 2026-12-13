'use strict';
const fs = require('fs');
const { safeStorage } = require('electron');

const DEFAULTS = {
  theme: 'midnight',
  model: 'claude-sonnet-5-5',
  apiBase: 'https://api.anthropic.com',
  registryUrl: '',
  outputDir: '',
  replyStyle: 'normal',          // 'normal' | 'brief'
  caveman: {},                    // optional Token saver; sanitised in main.js (see caveman.js)
};

class Settings {
  constructor(file) { this.file = file; this.data = { ...DEFAULTS, ...this._read() }; }
  _read() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return {}; } }
  _write() { fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2)); }

  get() { const { apiKeyEnc, ...rest } = this.data; return { ...rest, hasApiKey: !!apiKeyEnc }; }
  set(patch) {
    const allowed = Object.keys(DEFAULTS);
    for (const k of allowed) if (k in patch) this.data[k] = patch[k];
    this._write(); return this.get();
  }
  setApiKey(key) {
    if (!key) { delete this.data.apiKeyEnc; this._write(); return; }
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is unavailable on this system, so the key was not saved.');
    this.data.apiKeyEnc = safeStorage.encryptString(key).toString('base64'); this._write();
  }
  getApiKey() {
    if (!this.data.apiKeyEnc) return null;
    try { return safeStorage.decryptString(Buffer.from(this.data.apiKeyEnc, 'base64')); } catch { return null; }
  }
}
module.exports = { Settings };
