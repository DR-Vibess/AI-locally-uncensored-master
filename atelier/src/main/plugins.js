'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const { McpClient } = require('./mcp-client');
const runtime = require('./runtime');

const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;

class PluginManager {
  constructor({ bundledDir, userDir, stateFile, resourcesPath }) {
    this.bundledDir = bundledDir; this.userDir = userDir; this.stateFile = stateFile;
    this.resourcesPath = resourcesPath;
    this.clients = new Map(); this.toolCache = new Map();
    fs.mkdirSync(userDir, { recursive: true });
  }

  _state() { try { const j = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')); return { disabled: [], enabled: [], ...j }; } catch { return { disabled: [], enabled: [] }; } }
  // Plugins that declare "defaultEnabled": false stay off until the user (or a Settings screen) turns them on.
  _isEnabled(p, st = this._state()) { return p.defaultEnabled === false ? st.enabled.includes(p.id) : !st.disabled.includes(p.id); }
  _saveState(s) { fs.writeFileSync(this.stateFile, JSON.stringify(s, null, 2)); }

  _scan(dir, origin) {
    const out = [];
    if (!fs.existsSync(dir)) return out;
    for (const name of fs.readdirSync(dir)) {
      const root = path.join(dir, name), mf = path.join(root, 'plugin.json');
      if (!fs.existsSync(mf)) continue;
      try {
        const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
        if (!ID_RE.test(m.id || '')) continue;
        out.push({ ...m, root, origin });
      } catch { /* skip malformed manifest */ }
    }
    return out;
  }

  list() {
    const st = this._state();
    const byId = new Map();
    for (const p of [...this._scan(this.bundledDir, 'bundled'), ...this._scan(this.userDir, 'installed')]) byId.set(p.id, p);
    return [...byId.values()].map((p) => ({
      id: p.id, name: p.name, version: p.version, category: p.category, description: p.description,
      origin: p.origin, enabled: this._isEnabled(p, st), license: p.license, attribution: p.attribution,
      agentTools: p.agentTools || null, permissions: p.permissions || [],
    }));
  }

  _get(id) {
    const p = [...this._scan(this.bundledDir, 'bundled'), ...this._scan(this.userDir, 'installed')].reverse().find((x) => x.id === id);
    if (!p) throw new Error(`Unknown plugin: ${id}`);
    return p;
  }

  _client(id) {
    if (this.clients.has(id)) return this.clients.get(id);
    const p = this._get(id), rt = runtime.detect(this.resourcesPath);
    const c = p.command || {};
    const ud = path.dirname(this.stateFile);
    const env = Object.fromEntries(Object.entries(p.env || {}).map(([k, v]) => [k, String(v).replace(/\$\{userData\}/g, ud)]));
    let command, args;
    if (c.python) {
      if (!rt._py) throw new Error('Python runtime not found. Reinstall Atelier, or open Settings → Environment.');
      command = rt._py.path; args = [path.join(p.root, ...c.python.split('/')), ...(c.args || [])];
      env.PYTHONIOENCODING = 'utf-8'; env.PYTHONUTF8 = '1';
    } else if (c.node) {
      command = process.execPath; args = [path.join(p.root, ...c.node.split('/')), ...(c.args || [])];
      env.ELECTRON_RUN_AS_NODE = '1';
    } else throw new Error(`Plugin ${id} has no supported command (python | node).`);
    if (p.needsFFmpeg && rt._ff && rt._ff.dir) env.PATH = rt._ff.dir + path.delimiter + (process.env.PATH || '');
    if (p.needsFFmpeg && !rt._ff) throw new Error('FFmpeg not found. Reinstall Atelier, or open Settings → Environment.');
    const client = new McpClient({ command, args, env, cwd: p.root });
    this.clients.set(id, client);
    return client;
  }

  async tools(id) {
    if (this.toolCache.has(id)) return this.toolCache.get(id);
    const t = await this._client(id).listTools();
    this.toolCache.set(id, t); return t;
  }

  async call(id, tool, args) {
    if (!this._isEnabled(this._get(id))) throw new Error('Plugin is disabled');
    const r = await this._client(id).callTool(tool, args);
    const text = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    let json = null; try { json = JSON.parse(text); } catch {}
    return { isError: !!r.isError, text, json };
  }

  setEnabled(id, on) {
    const s = this._state(), p = this._get(id);
    const dis = new Set(s.disabled), en = new Set(s.enabled);
    if (p.defaultEnabled === false) { on ? en.add(id) : en.delete(id); } else { on ? dis.delete(id) : dis.add(id); }
    this._saveState({ ...s, disabled: [...dis], enabled: [...en] });
    if (!on) this._drop(id);
  }

  _drop(id) { const c = this.clients.get(id); c && c.stop(); this.clients.delete(id); this.toolCache.delete(id); }

  async fetchRegistry(url) {
    if (!/^https:\/\//.test(url)) throw new Error('Registry URL must be https://');
    const r = await fetch(url, { headers: { 'User-Agent': 'Atelier' } });
    if (!r.ok) throw new Error(`Registry returned ${r.status}`);
    const j = await r.json();
    return (j.plugins || []).filter((p) => ID_RE.test(p.id || ''));
  }

  // Install = download zip, verify SHA-256 from the registry, extract safely into the user plugin dir.
  async install(entry) {
    if (!ID_RE.test(entry.id)) throw new Error('Invalid plugin id');
    if (!/^https:\/\//.test(entry.url || '')) throw new Error('Plugin URL must be https://');
    if (!/^[a-f0-9]{64}$/i.test(entry.sha256 || '')) throw new Error('Registry entry has no SHA-256; refusing to install.');
    const r = await fetch(entry.url); if (!r.ok) throw new Error(`Download failed (${r.status})`);
    const buf = Buffer.from(await r.arrayBuffer());
    const got = crypto.createHash('sha256').update(buf).digest('hex');
    if (got.toLowerCase() !== entry.sha256.toLowerCase()) throw new Error('Checksum mismatch; download rejected.');
    const zip = new AdmZip(buf);
    const dest = path.join(this.userDir, entry.id);
    const staging = dest + '.staging';
    fs.rmSync(staging, { recursive: true, force: true }); fs.mkdirSync(staging, { recursive: true });
    for (const e of zip.getEntries()) {
      const target = path.resolve(staging, e.entryName);
      if (!target.startsWith(path.resolve(staging) + path.sep)) throw new Error('Unsafe path in plugin archive');
      if (e.isDirectory) { fs.mkdirSync(target, { recursive: true }); continue; }
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, e.getData());
    }
    // allow archives that wrap everything in one top-level folder
    let root = staging;
    if (!fs.existsSync(path.join(root, 'plugin.json'))) {
      const kids = fs.readdirSync(staging);
      if (kids.length === 1 && fs.existsSync(path.join(staging, kids[0], 'plugin.json'))) root = path.join(staging, kids[0]);
      else throw new Error('Archive has no plugin.json');
    }
    const m = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
    if (m.id !== entry.id) throw new Error('Manifest id does not match registry id');
    this._drop(entry.id);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(root, dest); fs.rmSync(staging, { recursive: true, force: true });
    return true;
  }

  uninstall(id) {
    const p = this._get(id);
    if (p.origin !== 'installed') throw new Error('Built-in plugins cannot be uninstalled (disable them instead).');
    this._drop(id); fs.rmSync(p.root, { recursive: true, force: true });
  }

  shutdown() { for (const id of [...this.clients.keys()]) this._drop(id); }
}

module.exports = { PluginManager };
