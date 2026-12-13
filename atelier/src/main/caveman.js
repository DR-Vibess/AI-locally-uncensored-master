'use strict';
// Optional "Token saver": runs the third-party Caveman CLI (npm: @caveman-ai/cli, via npx) and its local proxy,
// and lets the Assistant route requests through that proxy. Everything here is opt-in and fail-open:
// if anything is missing or breaks, the Assistant simply talks to the API directly.
//
// Why system Node and not Electron's: Caveman needs Node >= 22.13; Electron's bundled Node is older.
// Why the app (not the plugin process) owns the proxy: on Windows a plugin process is killed without cleanup,
// which would orphan the proxy. The app stops it itself on quit.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const net = require('net');
const os = require('os');

const PKG = '@caveman-ai/cli';
const SPEC_RE = /^(latest|\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?)$/;   // also what keeps the shell-free spawn args safe
const MIN_NODE = [22, 13];
const DEFAULT_API = 'https://api.anthropic.com';
const DEFAULTS = { enabled: false, mode: 'compress', spec: 'latest', port: 18787, telemetry: false, consented: false };

function sanitize(c) {
  const o = { ...DEFAULTS, ...(c && typeof c === 'object' ? c : {}) };
  o.spec = SPEC_RE.test(String(o.spec).trim()) ? String(o.spec).trim() : 'latest';
  const p = Number(o.port); o.port = Number.isInteger(p) && p >= 1024 && p <= 65535 ? p : DEFAULTS.port;
  o.mode = o.mode === 'record' ? 'record' : 'compress';          // record = measure only, never changes your requests
  o.enabled = !!o.enabled; o.telemetry = !!o.telemetry; o.consented = !!o.consented;
  return o;
}

function vparts(v) { return String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0); }
function nodeOk(v) { const a = vparts(v); return a[0] > MIN_NODE[0] || (a[0] === MIN_NODE[0] && a[1] >= MIN_NODE[1]); }

// GUI apps (especially on macOS) start with a minimal PATH, so look in the usual Node install places too.
function extraDirs() {
  const home = os.homedir(), d = [];
  if (process.platform === 'win32') {
    d.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs'), path.join(process.env.LOCALAPPDATA || '', 'Programs', 'nodejs'), path.join(process.env.APPDATA || '', 'npm'));
  } else {
    d.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', path.join(home, '.volta', 'bin'), path.join(home, '.local', 'bin'));
    for (const base of [path.join(home, '.nvm', 'versions', 'node'), path.join(home, '.local', 'share', 'fnm', 'node-versions')]) {
      try {
        const vs = fs.readdirSync(base).sort((a, b) => { const x = vparts(a), y = vparts(b); return (y[0] - x[0]) || (y[1] - x[1]) || (y[2] - x[2]); });
        for (const v of vs) d.push(path.join(base, v, 'bin'), path.join(base, v, 'installation', 'bin'));
      } catch { /* not installed */ }
    }
  }
  return d.filter(Boolean);
}
function searchPath() { return [...(process.env.PATH || '').split(path.delimiter), ...extraDirs()].filter(Boolean); }
function which(name) {
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', ''] : [''];
  for (const dir of searchPath()) for (const e of exts) { const f = path.join(dir, name + e); try { if (fs.statSync(f).isFile()) return f; } catch { /* next */ } }
  return null;
}

function probePort(port, host = '127.0.0.1', ms = 700) {
  return new Promise((resolve) => {
    const s = net.connect({ port, host }); const done = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(ms); s.once('connect', () => done(true)); s.once('timeout', () => done(false)); s.once('error', () => done(false));
  });
}

function killTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  try {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else { try { process.kill(-child.pid, 'SIGTERM'); } catch { child.kill('SIGTERM'); } setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, 4000).unref(); }
  } catch { /* already gone */ }
}

class Caveman {
  constructor({ dir }) { this.dir = dir; this.child = null; this.logTail = ''; this._node = null; fs.mkdirSync(dir, { recursive: true }); }

  /* ---- environment ---- */
  nodeInfo() {
    if (this._node && Date.now() - this._node.t < 30000) return this._node.v;
    const exe = which('node'); let v = { found: false, ok: false, version: null, exe: null };
    if (exe) {
      try {
        const out = require('child_process').execFileSync(exe, ['--version'], { encoding: 'utf8', timeout: 8000, windowsHide: true }).trim();
        v = { found: true, ok: nodeOk(out), version: out, exe };
      } catch { /* unusable */ }
    }
    this._node = { t: Date.now(), v }; return v;
  }
  // Returns the command + leading args that run npx without a shell on every OS.
  _npx() {
    const n = this.nodeInfo(); if (!n.ok) throw new Error(n.found ? `Node.js ${n.version} is too old. Caveman needs Node.js ${MIN_NODE.join('.')} or newer (nodejs.org).` : 'Node.js was not found on this computer. Install Node.js 22.13 or newer from nodejs.org, then reopen Atelier.');
    const cli = path.join(path.dirname(n.exe), 'node_modules', 'npm', 'bin', 'npx-cli.js');
    if (process.platform === 'win32' && fs.existsSync(cli)) return { cmd: n.exe, pre: [cli] };
    const npx = which('npx'); if (!npx) throw new Error('npx was not found next to Node.js. Reinstall Node.js from nodejs.org.');
    return { cmd: npx, pre: [] };
  }
  _env(cfg, extra = {}) {
    const e = { ...process.env, PATH: searchPath().join(path.delimiter), CAVEMAN_HOME: this.dir, NO_COLOR: '1', npm_config_update_notifier: 'false', npm_config_fund: 'false', ...extra };
    for (const k of ['CAVEMAN_MODE', 'CAVEMAN_LISTEN', 'CAVEMAN_PROXY_BIN']) if (!(k in extra)) delete e[k];
    if (!cfg.telemetry) { e.DO_NOT_TRACK = '1'; e.CAVEMAN_TELEMETRY = 'off'; } else { delete e.DO_NOT_TRACK; delete e.CAVEMAN_TELEMETRY; }
    return e;
  }
  _spawn(cfg, args, extraEnv, opts = {}) {
    const { cmd, pre } = this._npx();
    return spawn(cmd, [...pre, '-y', `${PKG}@${cfg.spec}`, ...args], { env: this._env(cfg, extraEnv), cwd: this.dir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' && !!opts.detached });
  }
  _run(cfg, args, { onLine, timeoutMs = 10 * 60 * 1000 } = {}) {
    return new Promise((resolve, reject) => {
      let p; try { p = this._spawn(cfg, args); } catch (e) { return reject(e); }
      let out = ''; const feed = (d) => { const s = d.toString('utf8'); out += s; if (onLine) s.split(/\r?\n/).filter(Boolean).forEach(onLine); };
      p.stdout.on('data', feed); p.stderr.on('data', feed);
      const t = setTimeout(() => { killTree(p); reject(new Error('Timed out. Check your internet connection and try again.')); }, timeoutMs);
      p.on('error', (e) => { clearTimeout(t); reject(new Error('Could not run npx: ' + e.message)); });
      p.on('close', (code) => { clearTimeout(t); resolve({ code, out }); });
    });
  }

  /* ---- state ---- */
  binPath(n = 'caveman-proxy') { return path.join(this.dir, 'bin', n + (process.platform === 'win32' ? '.exe' : '')); }
  installed() { return fs.existsSync(this.binPath('caveman-proxy')) && fs.existsSync(this.binPath('caveman-mcp')); }
  running() { return !!this.child && this.child.exitCode === null; }
  _link() { try { return JSON.parse(fs.readFileSync(path.join(this.dir, 'link.json'), 'utf8')); } catch { return {}; } }
  _writeLink(cfg, extra = {}) { fs.writeFileSync(path.join(this.dir, 'link.json'), JSON.stringify({ ...this._link(), spec: cfg.spec, port: cfg.port, mode: cfg.mode, telemetry: cfg.telemetry, running: this.running(), ...extra }, null, 2)); }

  async status(cfg) {
    cfg = sanitize(cfg); const n = this.nodeInfo(), link = this._link();
    return { node: { found: n.found, ok: n.ok, version: n.version, needs: MIN_NODE.join('.') }, installed: this.installed(), running: this.running(), port: cfg.port, mode: cfg.mode, spec: cfg.spec, resolvedVersion: link.resolved || null, lastError: this.lastError || null };
  }
  // Base URL for the Assistant, or null to go direct. Only the standard Anthropic address is rerouted, because the proxy
  // forwards to Anthropic and would not know about a custom gateway.
  routeFor(settings) {
    const c = sanitize(settings && settings.caveman);
    if (!c.enabled || !this.running()) return null;
    const base = String((settings && settings.apiBase) || DEFAULT_API).replace(/\/+$/, '');
    return base === DEFAULT_API ? `http://127.0.0.1:${c.port}` : null;
  }

  /* ---- actions ---- */
  async install(cfg, onLine = () => {}) {
    cfg = sanitize(cfg); if (!cfg.consented) throw new Error('Please confirm the set-up notice first.');
    onLine(`Checking Node.js… ${this.nodeInfo().version || ''}`);
    const r = await this._run(cfg, ['setup', '--install'], { onLine });
    if (r.code !== 0 || !this.installed()) throw new Error('Caveman set-up did not finish. ' + r.out.trim().split(/\r?\n/).slice(-3).join(' | '));
    let resolved = null;
    try { const v = await this._run(cfg, ['--version'], { timeoutMs: 120000 }); resolved = JSON.parse(v.out.slice(v.out.indexOf('{'))).version; } catch { /* cosmetic */ }
    this._writeLink(cfg, { resolved }); return { resolvedVersion: resolved };
  }
  async start(cfg, onLine = () => {}) {
    cfg = sanitize(cfg); this.lastError = null;
    if (this.running()) return { already: true };
    if (!this.installed()) throw new Error('Caveman is not set up yet.');
    if (await probePort(cfg.port)) throw new Error(`Port ${cfg.port} is already in use by another program. Pick a different port in the Token saver settings.`);
    onLine('Refreshing Caveman…');
    const up = await this._run(cfg, ['setup', '--install'], { timeoutMs: 5 * 60 * 1000 });     // fast when current; keeps @latest and its binaries in step
    if (up.code !== 0) throw new Error('Could not refresh Caveman. ' + up.out.trim().split(/\r?\n/).slice(-2).join(' | '));
    onLine(`Starting the local proxy on 127.0.0.1:${cfg.port} (${cfg.mode === 'compress' ? 'compress' : 'measure only'})…`);
    const child = this._spawn(cfg, ['start', '--host', '127.0.0.1', '--port', String(cfg.port)], { CAVEMAN_MODE: cfg.mode }, { detached: true });
    this.child = child; this.logTail = '';
    const keep = (d) => { this.logTail = (this.logTail + d.toString('utf8')).slice(-3000); };
    child.stdout.on('data', keep); child.stderr.on('data', keep);
    child.on('error', (e) => { this.lastError = e.message; });
    child.on('exit', () => { this._writeLink(cfg, { running: false }); });
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      if (child.exitCode !== null) { this.child = null; this.lastError = 'The proxy exited right away. ' + this.logTail.trim().split(/\r?\n/).slice(-2).join(' | '); throw new Error(this.lastError); }
      if (await probePort(cfg.port)) { this._writeLink(cfg, { running: true }); return { started: true, port: cfg.port }; }
      await new Promise((r) => setTimeout(r, 400));
    }
    this.stop(); this.lastError = 'The proxy did not start in time.'; throw new Error(this.lastError);
  }
  stop() { const c = this.child; this.child = null; killTree(c); try { this._writeLink(sanitize(this._link()), { running: false }); } catch { /* ignore */ } return true; }
  async stats(cfg) {
    cfg = sanitize(cfg); if (!this.installed()) return 'Caveman is not set up yet.';
    const r = await this._run(cfg, ['stats'], { timeoutMs: 120000 }); return r.out.trim().slice(0, 4000);
  }
  async forget() { this.stop(); await new Promise((r) => setTimeout(r, 800)); fs.rmSync(this.dir, { recursive: true, force: true }); fs.mkdirSync(this.dir, { recursive: true }); return true; }
}

module.exports = { Caveman, sanitize, nodeOk, probePort, which, SPEC_RE, DEFAULTS, DEFAULT_API };
