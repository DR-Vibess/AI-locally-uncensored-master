'use strict';
// Minimal MCP server (stdio, newline-delimited JSON-RPC 2.0), no dependencies.
// Read-only: it never installs, starts or stops anything. Those actions live in Settings → Token saver.
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), net = require('net');

const HOME = process.env.CAVEMAN_HOME || path.join(os.homedir(), '.atelier-caveman');
const SPEC_RE = /^(latest|\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?)$/;
const link = () => { try { return JSON.parse(fs.readFileSync(path.join(HOME, 'link.json'), 'utf8')); } catch { return {}; } };

function dirs() {
  const h = os.homedir(), d = (process.env.PATH || '').split(path.delimiter);
  if (process.platform === 'win32') d.push(path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs'), path.join(process.env.APPDATA || '', 'npm'));
  else d.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', path.join(h, '.volta', 'bin'));
  return d.filter(Boolean);
}
function which(n) { const ex = process.platform === 'win32' ? ['.exe', '.cmd', ''] : ['']; for (const d of dirs()) for (const e of ex) { const f = path.join(d, n + e); try { if (fs.statSync(f).isFile()) return f; } catch {} } return null; }
function nodeVer() { const x = which('node'); if (!x) return null; try { return { exe: x, v: execFileSync(x, ['--version'], { encoding: 'utf8', timeout: 8000, windowsHide: true }).trim() }; } catch { return null; } }
const nodeOk = (v) => { const a = v.replace(/^v/, '').split('.').map(Number); return a[0] > 22 || (a[0] === 22 && a[1] >= 13); };
const probe = (port) => new Promise((res) => { const s = net.connect({ port, host: '127.0.0.1' }); s.setTimeout(700); s.once('connect', () => { s.destroy(); res(true); }); s.once('timeout', () => { s.destroy(); res(false); }); s.once('error', () => res(false)); });

async function status() {
  const l = link(), n = nodeVer(), port = l.port || 18787;
  const installed = fs.existsSync(path.join(HOME, 'bin', 'caveman-proxy' + (process.platform === 'win32' ? '.exe' : '')));
  return { nodeVersion: n ? n.v : null, nodeOk: !!(n && nodeOk(n.v)), installed, proxyRunning: await probe(port), port, mode: l.mode || null, caveman: l.resolved || l.spec || null, telemetry: l.telemetry ? 'on' : 'off' };
}
function stats() {
  return new Promise((resolve) => {
    const n = nodeVer(), l = link();
    if (!n || !nodeOk(n.v)) return resolve('Node.js 22.13+ is required and was not found.');
    if (!fs.existsSync(path.join(HOME, 'bin'))) return resolve('The Token saver is not set up. Ask the user to open Settings → Token saver.');
    const spec = SPEC_RE.test(String(l.spec || '')) ? l.spec : 'latest';
    const cli = path.join(path.dirname(n.exe), 'node_modules', 'npm', 'bin', 'npx-cli.js');
    const [cmd, pre] = process.platform === 'win32' && fs.existsSync(cli) ? [n.exe, [cli]] : [which('npx'), []];
    if (!cmd) return resolve('npx was not found.');
    const env = { ...process.env, PATH: dirs().join(path.delimiter), CAVEMAN_HOME: HOME, NO_COLOR: '1', DO_NOT_TRACK: l.telemetry ? '' : '1', CAVEMAN_TELEMETRY: l.telemetry ? '' : 'off' };
    if (l.telemetry) { delete env.DO_NOT_TRACK; delete env.CAVEMAN_TELEMETRY; }
    let out = ''; const p = spawn(cmd, [...pre, '-y', `@caveman-ai/cli@${spec}`, 'stats'], { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const t = setTimeout(() => { p.kill(); resolve('Timed out reading stats.'); }, 90000);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('error', (e) => { clearTimeout(t); resolve('Could not run npx: ' + e.message); });
    p.on('close', () => { clearTimeout(t); resolve(out.trim().slice(0, 4000) || 'No stats yet.'); });
  });
}

const TOOLS = [
  { name: 'status', description: 'Report whether the Caveman token saver is set up and running (read-only).', inputSchema: { type: 'object', properties: {} } },
  { name: 'stats', description: 'Show Caveman\'s own local estimate of tokens saved. May say "unavailable" until the Assistant has been used with the token saver on; relay that as-is and never invent a number. Estimates, not a bill.', inputSchema: { type: 'object', properties: {} } },
];
// The guidance the model sees is the body of SKILL.md next to this file (single source of truth).
function instructions() {
  try { return fs.readFileSync(path.join(__dirname, 'SKILL.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '').trim(); }
  catch { return 'Caveman is an optional token saver the user controls in Settings → Token saver. You can only read its status and stats. Never invent savings figures.'; }
}

const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');
async function handle(m) {
  const reply = (result) => send({ jsonrpc: '2.0', id: m.id, result });
  const fail = (code, message) => send({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  try {
    if (m.method === 'initialize') return reply({ protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'atelier-caveman', version: '1.0.0' }, instructions: instructions() });
    if (m.method === 'tools/list') return reply({ tools: TOOLS });
    if (m.method === 'tools/call') {
      const name = m.params && m.params.name;
      if (name === 'status') return reply({ content: [{ type: 'text', text: JSON.stringify(await status()) }] });
      if (name === 'stats') return reply({ content: [{ type: 'text', text: await stats() }] });
      return fail(-32602, 'Unknown tool');
    }
    if (m.id != null) fail(-32601, 'Method not found');
  } catch (e) { if (m.id != null) fail(-32000, e.message); }
}
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue; try { handle(JSON.parse(line)); } catch {} } });
process.stdin.on('end', () => process.exit(0));
