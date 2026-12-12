'use strict';
// Downloads the Python + FFmpeg that get bundled into the installer, so end users install nothing.
// Usage: node scripts/fetch-runtime.js [--platform win32|darwin|linux] [--arch x64|arm64]
// Sources: astral-sh/python-build-standalone (Python), BtbN/FFmpeg-Builds + evermeet/johnvansickle-style static builds (FFmpeg).
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const platform = arg('platform', process.platform), arch = arg('arch', process.arch);
const out = path.join(__dirname, '..', 'build', 'runtime');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-rt-'));
const H = { 'User-Agent': 'atelier-build', ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };

async function json(u) { const r = await fetch(u, { headers: H }); if (!r.ok) throw new Error(u + ' -> ' + r.status); return r.json(); }
async function download(u, dest) {
  console.log('  ↓', u); const r = await fetch(u, { headers: H, redirect: 'follow' }); if (!r.ok) throw new Error(u + ' -> ' + r.status);
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer())); return dest;
}
function extract(file, to) {
  fs.mkdirSync(to, { recursive: true });
  if (file.endsWith('.zip')) {
    if (process.platform === 'win32') execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -Force '${file}' '${to}'`]);
    else execFileSync('unzip', ['-q', '-o', file, '-d', to]);
  } else execFileSync('tar', ['-xf', file, '-C', to]);
}
const find = (dir, name) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { const r = find(p, name); if (r) return r; } else if (e.name === name) return p; } };

async function python() {
  console.log('Python…');
  const triple = { 'win32-x64': 'x86_64-pc-windows-msvc', 'darwin-arm64': 'aarch64-apple-darwin', 'darwin-x64': 'x86_64-apple-darwin', 'linux-x64': 'x86_64-unknown-linux-gnu', 'linux-arm64': 'aarch64-unknown-linux-gnu' }[`${platform}-${arch}`];
  if (!triple) throw new Error('Unsupported platform ' + platform + '-' + arch);
  const rel = await json('https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest');
  const pick = rel.assets.filter((a) => a.name.includes(triple) && a.name.endsWith('install_only_stripped.tar.gz') && /cpython-3\.1[23]\./.test(a.name))
    .sort((a, b) => b.name.localeCompare(a.name))[0];
  if (!pick) throw new Error('No matching Python build in release ' + rel.tag_name);
  const f = await download(pick.browser_download_url, path.join(tmp, pick.name));
  const x = path.join(tmp, 'py'); extract(f, x);
  fs.rmSync(path.join(out, 'python'), { recursive: true, force: true });
  fs.cpSync(path.join(x, 'python'), path.join(out, 'python'), { recursive: true });
}

async function ffmpeg() {
  console.log('FFmpeg…');
  const dest = path.join(out, 'ffmpeg'); fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(dest, { recursive: true });
  const exe = platform === 'win32' ? '.exe' : '';
  if (platform === 'win32' || platform === 'linux') {
    // BtbN publishes GPL builds (x264/x265) which the engine's encoders need. See THIRD_PARTY_NOTICES.md.
    const tag = platform === 'win32' ? 'win64' : (arch === 'arm64' ? 'linuxarm64' : 'linux64'), ext = platform === 'win32' ? 'zip' : 'tar.xz';
    const name = `ffmpeg-master-latest-${tag}-gpl.${ext}`;
    const f = await download(`https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/${name}`, path.join(tmp, name)), x = path.join(tmp, 'ff'); extract(f, x);
    for (const n of ['ffmpeg', 'ffprobe']) fs.copyFileSync(find(x, n + exe), path.join(dest, n + exe));
  } else {
    // macOS: static builds from evermeet.cx (x86_64; runs on Apple Silicon via Rosetta).
    for (const n of ['ffmpeg', 'ffprobe']) {
      const f = await download(`https://evermeet.cx/ffmpeg/getrelease/${n}/zip`, path.join(tmp, n + '.zip')), x = path.join(tmp, n); extract(f, x);
      fs.copyFileSync(find(x, n), path.join(dest, n));
    }
  }
  if (platform !== 'win32') for (const n of ['ffmpeg', 'ffprobe']) fs.chmodSync(path.join(dest, n), 0o755);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const dev = process.argv.includes('--dev');
  const only = arg('only', ''); if (!only || only === 'python') await python(); if (!only || only === 'ffmpeg') await ffmpeg();
  if (dev) { const d = path.join(__dirname, '..', 'build', 'dev-resources'); fs.mkdirSync(d, { recursive: true }); fs.rmSync(path.join(d, 'runtime'), { recursive: true, force: true }); fs.cpSync(out, path.join(d, 'runtime'), { recursive: true }); }
  console.log('Runtime ready in', out);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
