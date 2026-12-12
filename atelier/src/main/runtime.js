'use strict';
// Locates the Python and FFmpeg that plugins use: bundled copies first, system copies as fallback.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const isWin = process.platform === 'win32';

function runtimeRoot(resourcesPath) {
  return path.join(resourcesPath, 'runtime');
}

function firstExisting(list) { return list.find((p) => p && fs.existsSync(p)); }

function works(cmd, args) {
  try { const r = spawnSync(cmd, args, { timeout: 8000, windowsHide: true }); return r.status === 0; } catch { return false; }
}

function findPython(resourcesPath) {
  const root = runtimeRoot(resourcesPath);
  const bundled = firstExisting(isWin
    ? [path.join(root, 'python', 'python.exe')]
    : [path.join(root, 'python', 'bin', 'python3'), path.join(root, 'python', 'bin', 'python')]);
  if (bundled) return { path: bundled, source: 'bundled' };
  for (const c of (isWin ? ['python', 'py'] : ['python3', 'python'])) {
    if (works(c, ['--version'])) return { path: c, source: 'system' };
  }
  return null;
}

function findFfmpegDir(resourcesPath) {
  const dir = path.join(runtimeRoot(resourcesPath), 'ffmpeg');
  const exe = path.join(dir, isWin ? 'ffmpeg.exe' : 'ffmpeg');
  if (fs.existsSync(exe)) return { dir, source: 'bundled' };
  if (works('ffmpeg', ['-version']) && works('ffprobe', ['-version'])) return { dir: null, source: 'system' };
  return null;
}

function detect(resourcesPath) {
  const py = findPython(resourcesPath), ff = findFfmpegDir(resourcesPath);
  return {
    python: py ? { ok: true, source: py.source } : { ok: false },
    ffmpeg: ff ? { ok: true, source: ff.source } : { ok: false },
    _py: py, _ff: ff,
  };
}

module.exports = { detect, isWin };
