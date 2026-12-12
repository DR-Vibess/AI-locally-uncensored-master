'use strict';
// Minimal MCP (Model Context Protocol) client over stdio, newline-delimited JSON-RPC 2.0.
// Any plugin that speaks MCP (any language) can be hosted by Atelier.
const { spawn } = require('child_process');

class McpClient {
  constructor({ command, args = [], env = {}, cwd }) {
    this.spec = { command, args, env, cwd };
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buf = '';
    this.stderrTail = '';
    this.ready = null;
    this.instructions = '';
  }

  start() {
    if (this.ready) return this.ready;
    const { command, args, env, cwd } = this.spec;
    this.proc = spawn(command, args, {
      cwd, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (d) => this._onData(d));
    this.proc.stderr.setEncoding('utf8');
    this.proc.stderr.on('data', (d) => { this.stderrTail = (this.stderrTail + d).slice(-4000); });
    const died = (why) => {
      for (const { reject, timer } of this.pending.values()) { clearTimeout(timer); reject(new Error(why)); }
      this.pending.clear(); this.proc = null; this.ready = null;
    };
    this.proc.on('error', (e) => died(`Could not start plugin process: ${e.message}`));
    this.proc.on('exit', (code) => died(`Plugin process exited (code ${code}). ${this.stderrTail.trim()}`));
    this.ready = this.request('initialize', {
      protocolVersion: '2024-11-05', capabilities: {},
      clientInfo: { name: 'atelier', version: require('../../package.json').version },
    }, 30000).then((r) => { this.instructions = r.instructions || ''; this.notify('notifications/initialized'); return r; })
      .catch((e) => { this.stop(); throw e; });
    return this.ready;
  }

  _onData(chunk) {
    this.buf += chunk;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
      if (!line) continue;
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      const p = msg.id != null && this.pending.get(msg.id);
      if (!p) continue;
      clearTimeout(p.timer); this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || 'MCP error')); else p.resolve(msg.result);
    }
  }

  _send(obj) { this.proc.stdin.write(JSON.stringify(obj) + '\n'); }
  notify(method, params) { if (this.proc) this._send({ jsonrpc: '2.0', method, params }); }

  request(method, params, timeoutMs = 30 * 60 * 1000) {
    return new Promise((resolve, reject) => {
      if (!this.proc) return reject(new Error('Plugin is not running'));
      const id = this.nextId++;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Timed out: ${method}`)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this._send({ jsonrpc: '2.0', id, method, params });
    });
  }

  async listTools() { await this.start(); return (await this.request('tools/list', {}, 60000)).tools || []; }
  async callTool(name, args) { await this.start(); return this.request('tools/call', { name, arguments: args || {} }); }
  stop() { try { this.proc && this.proc.kill(); } catch {} this.proc = null; this.ready = null; }
}

module.exports = { McpClient };
