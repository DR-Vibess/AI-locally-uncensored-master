'use strict';
const $ = (id) => document.getElementById(id);
const THEMES = ['midnight', 'daylight', 'aurora', 'ember', 'graphite', 'sakura', 'forest'];
THEMES.forEach((t) => $('theme').append(new Option(t, t)));
$('theme').value = localStorage.getItem('atelier-theme') || 'midnight'; document.documentElement.dataset.theme = $('theme').value;
$('theme').onchange = () => { document.documentElement.dataset.theme = $('theme').value; localStorage.setItem('atelier-theme', $('theme').value); };

const OPTS = {
  trim: [['start', 'Start (seconds)', '0'], ['end', 'End (seconds)', '10']],
  resize: [['width', 'Width (px)', '1280']],
  gif: [['start', 'Start (seconds)', '0'], ['end', 'End (seconds)', '5'], ['width', 'Width (px)', '480']],
};
let file = null, ff = null;
$('ver').textContent = 'v' + (window.ATELIER_VERSION || '');
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
// install prompt: Chromium browsers give us an event; iOS Safari only has Share → Add to Home Screen
let deferred = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('installBtn').style.display = ''; });
$('installBtn').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').style.display = 'none'; };
window.addEventListener('appinstalled', () => { $('installCard').style.display = 'none'; });
if (standalone) $('installCard').querySelector('.row').style.display = 'none';
else if (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) $('installHint').textContent = 'On iPhone/iPad: tap Share, then “Add to Home Screen”.';
else if (/Macintosh/.test(navigator.userAgent) && !/Chrome|Edg/.test(navigator.userAgent)) $('installHint').textContent = 'In Safari on Mac: File → Add to Dock.';

function drawOpts() {
  $('opts').replaceChildren(...(OPTS[$('action').value] || []).map(([k, l, d]) => {
    const lab = document.createElement('label'); lab.className = 'field';
    const s = document.createElement('span'); s.className = 'l'; s.textContent = l;
    const i = document.createElement('input'); i.type = 'number'; i.id = 'o_' + k; i.value = d; i.min = 0; lab.append(s, i); return lab;
  }));
}
$('action').onchange = drawOpts; drawOpts();
const MB = 1048576;
function setFile(f) {
  if (f.size > 2000 * MB) { $('status').textContent = 'That file is over 2 GB, which a browser tab cannot process. Use the desktop app for large files.'; return; }
  file = f; $('status').textContent = f.size > 500 * MB ? 'Large file: this may be slow or run out of memory on phones. The desktop app handles big files better.' : ''; $('fname').textContent = f.name + ' (' + (f.size / 1048576).toFixed(1) + ' MB)'; $('run').disabled = false; }
$('pick').onclick = () => $('file').click(); $('file').onchange = (e) => e.target.files[0] && setFile(e.target.files[0]);
$('drop').ondragover = (e) => { e.preventDefault(); $('drop').classList.add('over'); }; $('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = (e) => { e.preventDefault(); $('drop').classList.remove('over'); e.dataTransfer.files[0] && setFile(e.dataTransfer.files[0]); };

async function engine() {
  if (ff) return ff;
  if (typeof FFmpegWASM === 'undefined' || typeof FFmpegUtil === 'undefined') throw new Error('The engine could not be loaded. Check your internet connection and reload (it works offline after the first successful run).');
  $('status').textContent = 'Loading engine (first time only, ~30 MB)…';
  const { FFmpeg } = FFmpegWASM, { toBlobURL } = FFmpegUtil;
  const core = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd', worker = 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/umd';
  ff = new FFmpeg();
  ff.on('progress', ({ progress }) => { $('prog').style.display = 'block'; $('prog').value = Math.min(1, Math.max(0, progress)); });
  await ff.load({ coreURL: await toBlobURL(`${core}/ffmpeg-core.js`, 'text/javascript'), wasmURL: await toBlobURL(`${core}/ffmpeg-core.wasm`, 'application/wasm'),
    classWorkerURL: await toBlobURL(`${worker}/814.ffmpeg.js`, 'text/javascript') });
  return ff;
}
const num = (id, d) => { const v = Number($('o_' + id)?.value); return Number.isFinite(v) && v >= 0 ? v : d; };

$('run').onclick = async () => {
  $('run').disabled = true; $('result').style.display = 'none';
  try {
    const f = await engine(), a = $('action').value;
    const inName = 'in' + (file.name.match(/\.[^.]+$/) || ['.mp4'])[0];
    await f.writeFile(inName, new Uint8Array(await file.arrayBuffer()));
    let out, args;
    if (a === 'trim') { out = 'out.mp4'; args = ['-ss', String(num('start', 0)), '-to', String(num('end', 10)), '-i', inName, '-c:v', 'libx264', '-c:a', 'aac', out]; }
    if (a === 'mp4') { out = 'out.mp4'; args = ['-i', inName, '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac', out]; }
    if (a === 'webm') { out = 'out.webm'; args = ['-i', inName, '-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis', out]; }
    if (a === 'gif') { out = 'out.gif'; args = ['-ss', String(num('start', 0)), '-to', String(num('end', 5)), '-i', inName, '-vf', `fps=12,scale=${num('width', 480)}:-1:flags=lanczos`, out]; }
    if (a === 'mp3') { out = 'out.mp3'; args = ['-i', inName, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', out]; }
    if (a === 'resize') { out = 'out.mp4'; args = ['-i', inName, '-vf', `scale=${num('width', 1280)}:-2`, '-c:v', 'libx264', '-c:a', 'copy', out]; }
    if (a === 'mute') { out = 'out.mp4'; args = ['-i', inName, '-c:v', 'copy', '-an', out]; }
    $('status').textContent = 'Working…'; await f.exec(args);
    const data = await f.readFile(out), mime = { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif', mp3: 'audio/mpeg' }[out.split('.').pop()];
    const url = URL.createObjectURL(new Blob([data.buffer], { type: mime }));
    $('vid').src = url; $('dl').href = url; $('dl').download = file.name.replace(/\.[^.]+$/, '') + '-atelier.' + out.split('.').pop();
    $('result').style.display = 'block'; $('status').textContent = 'Done.';
    await f.deleteFile(inName); await f.deleteFile(out);
  } catch (e) { $('status').textContent = 'Failed: ' + (e.message || e); }
  $('run').disabled = false; $('prog').style.display = 'none';
};
