'use strict';
const A = window.atelier;
const $main = document.getElementById('main');
const state = { view: 'studio', settings: null, plugins: [], tools: [], tool: null, chat: [], busy: false };

const THEMES = [
  ['midnight', 'Midnight', ['#0e1118', '#6c8cff', '#a77bff']], ['daylight', 'Daylight', ['#f3f5fb', '#4a6cf7', '#8b5cf6']],
  ['aurora', 'Aurora', ['#08141a', '#2fe0c0', '#4aa8ff']], ['ember', 'Ember', ['#17100d', '#ff8a4c', '#ff5c7a']],
  ['graphite', 'Graphite', ['#121212', '#d4d4d8', '#a1a1aa']], ['sakura', 'Sakura', ['#fbf3f6', '#e0577f', '#b86bff']],
  ['forest', 'Forest', ['#0d1511', '#7bd88f', '#c2e66a']],
];

// Safe DOM builder: text is always set via textContent, never innerHTML.
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else if (v === true) el.setAttribute(k, ''); else el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(String(k)));
  return el;
}
function toast(msg, kind) { const t = h('div', { class: 'toast ' + (kind || '') }, msg); document.getElementById('toasts').append(t); setTimeout(() => t.remove(), 4500); }
async function api(p) { const r = await p; if (!r.ok) { toast(r.error, 'bad'); throw new Error(r.error); } return r.value; }
function applyTheme(t) { document.documentElement.dataset.theme = t; }

/* ───────── navigation ───────── */
document.getElementById('rail').addEventListener('click', (e) => {
  const b = e.target.closest('.nav'); if (!b) return;
  document.querySelectorAll('.nav').forEach((n) => n.classList.toggle('active', n === b));
  go(b.dataset.view);
});
function go(v) { state.view = v; ({ studio: viewStudio, assistant: viewAssistant, plugins: viewPlugins, settings: viewSettings })[v](); }

/* ───────── Studio: forms generated from each tool's schema ───────── */
async function loadTools() {
  state.plugins = await api(A.plugins.list());
  state.tools = [];
  for (const p of state.plugins.filter((x) => x.enabled)) {
    try { const ts = await api(A.plugins.tools(p.id)); ts.forEach((t) => state.tools.push({ plugin: p, ...t })); } catch { /* shown as toast */ }
  }
}

async function viewStudio() {
  $main.replaceChildren(h('div', { class: 'pad' }, h('span', { class: 'spinner' }), ' Starting plugins…'));
  await loadTools();
  const list = h('div', { class: 'scroll' });
  const search = h('input', { type: 'text', placeholder: 'Search tools…', oninput: () => renderList(search.value) });
  function renderList(q = '') {
    list.replaceChildren();
    const by = {};
    state.tools.filter((t) => (t.name + ' ' + (t.description || '')).toLowerCase().includes(q.toLowerCase())).forEach((t) => (by[t.plugin.name] ||= []).push(t));
    for (const [g, ts] of Object.entries(by)) {
      list.append(h('div', { class: 'group' }, g));
      ts.forEach((t) => list.append(h('button', { class: 'tool' + (state.tool === t ? ' active' : ''), onclick: () => { state.tool = t; renderList(q); renderForm(); } },
        h('b', {}, t.name), h('small', {}, firstSentence(t.description)))));
    }
    if (!state.tools.length) list.append(h('div', { class: 'pad muted' }, 'No tools yet. Enable a plugin in Plugins, or check Settings → Environment.'));
  }
  const body = h('div', { class: 'scroll pad', style: 'flex:1' });
  const renderForm = () => formFor(body);
  $main.replaceChildren(h('div', { class: 'split' },
    h('aside', { class: 'side' }, h('div', { class: 'side-head' }, h('h2', {}, 'Tools'), search), list),
    h('section', { class: 'content' }, body)));
  renderList(); renderForm();
}
const firstSentence = (s) => (s || '').split(/(?<=\.)\s/)[0];

function formFor(body) {
  const t = state.tool;
  if (!t) { body.replaceChildren(h('h1', {}, 'Studio'), h('p', { class: 'sub' }, 'Pick a tool on the left. Every option is generated from the tool’s own definition, so new plugins appear here automatically.')); return; }
  const schema = t.inputSchema || {}, props = schema.properties || {};
  // MCP marks positional arguments as "(positional N)" in the description; contract-style schemas list them explicitly.
  const pos = schema.positional || Object.entries(props).map(([k, v]) => [k, /^\(positional (\d+)/.exec(v.description || '')]).filter((x) => x[1]).sort((a, b) => a[1][1] - b[1][1]).map((x) => x[0]);
  const PRIMARY = new Set(['start', 'end', 'duration', 'platform', 'template', 'text', 'language', 'transcribe', 'codec', 'preset', 'target', 'width', 'height', 'aspect', 'lufs', 'method', 'voice', 'denoise', 'fps', 'speed', 'factor', 'title', 'dry_run']);
  const values = {};
  const fields = h('div', { class: 'form' }), adv = h('div', { class: 'form' });
  const fileField = (key, spec, multi) => {
    const path = h('span', { class: 'path' }, multi ? 'Drop files or choose…' : 'Drop a file or choose…');
    const box = h('div', { class: 'drop' }, path,
      h('button', { class: 'btn ghost sm', onclick: async () => { const r = await api(A.dialog.open({})); if (r && r.length) set(r); } }, 'Choose'));
    const set = (arr) => { values[key] = multi || spec.type === 'array' ? arr : arr[0]; path.textContent = arr.join('  ·  '); };
    box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('over'); });
    box.addEventListener('dragleave', () => box.classList.remove('over'));
    box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('over'); const f = [...e.dataTransfer.files].map(A.pathForFile).filter(Boolean); if (f.length) set(f); });
    return h('label', { class: 'field full' }, h('span', { class: 'l' }, key.replace(/_/g, ' ')), box, spec.description && !/^\(positional/.test(spec.description) ? h('span', { class: 'help' }, spec.description) : null);
  };
  for (const key of pos) fields.append(fileField(key, props[key] || {}, (props[key] || {}).type === 'array'));
  const FILEISH = /^(output|music|effects|lut|subtitles|srt|ass|background|overlay|image|audio_file|watermark)$/;
  for (const [key, spec] of Object.entries(props)) {
    if (pos.includes(key) || key === 'json' || key === 'json_brief') continue;
    const target = spec.common || PRIMARY.has(key) || key === 'output' ? fields : adv;
    const lab = key.replace(/_/g, ' ');
    if (spec.type === 'boolean') {
      const cb = h('input', { type: 'checkbox', onchange: () => { values[key] = cb.checked; } });
      target.append(h('div', { class: 'toggle-field' }, h('label', { class: 'switch' }, cb, h('span', { class: 't' })),
        h('div', { class: 'tx' }, h('b', {}, lab), h('div', { class: 'help' }, spec.description || ''))));
    } else if (spec.enum) {
      const sel = h('select', { onchange: () => { sel.value ? values[key] = sel.value : delete values[key]; } }, h('option', { value: '' }, '(default)'), spec.enum.map((o) => h('option', { value: o }, o)));
      target.append(h('label', { class: 'field' }, h('span', { class: 'l' }, lab), sel, spec.description ? h('span', { class: 'help' }, spec.description) : null));
    } else if (FILEISH.test(key) && spec.type === 'string') {
      const inp = h('input', { type: 'text', placeholder: key === 'output' ? 'Leave empty for automatic name' : '', oninput: () => { inp.value ? values[key] = inp.value : delete values[key]; } });
      const pick = h('button', { class: 'btn ghost sm', onclick: async () => { const r = key === 'output' ? [await api(A.dialog.save(''))] : await api(A.dialog.open({})); if (r && r[0]) { inp.value = r[0]; values[key] = r[0]; } } }, key === 'output' ? 'Save as…' : 'Choose');
      target.append(h('label', { class: 'field' + (key === 'output' ? ' full' : '') }, h('span', { class: 'l' }, lab), h('div', { class: 'row' }, inp, pick), spec.description ? h('span', { class: 'help' }, spec.description) : null));
    } else {
      const num = spec.type === 'number' || spec.type === 'integer', arr = spec.type === 'array';
      const inp = h('input', { type: num ? 'number' : 'text', step: 'any', placeholder: spec.default != null ? 'default ' + spec.default : '',
        oninput: () => { const v = inp.value.trim(); if (!v) return void delete values[key]; values[key] = num ? Number(v) : arr ? v.split(/\s*,\s*/) : v; } });
      target.append(h('label', { class: 'field' }, h('span', { class: 'l' }, lab), inp, spec.description ? h('span', { class: 'help' }, spec.description) : null));
    }
  }
  const out = h('div', {}), run = h('button', { class: 'btn' }, 'Run'), dry = h('button', { class: 'btn ghost' }, 'Preview (dry run)');
  async function exec(dryRun) {
    const args = { ...values }; if (dryRun && 'dry_run' in props) args.dry_run = true;
    run.disabled = dry.disabled = true; out.replaceChildren(h('div', { class: 'row' }, h('span', { class: 'spinner' }), h('span', { class: 'muted' }, ' Working…')));
    try {
      const r = await api(A.plugins.call(t.plugin.id, t.name, args));
      const j = r.json, wrote = j && (j.wrote || j.output || j.summary);
      out.replaceChildren(h('div', { class: 'card stack' },
        h('div', { class: 'row wrap' }, h('span', { class: 'chip ' + (r.isError ? 'bad' : 'ok') }, r.isError ? 'Failed' : (dryRun ? 'Plan' : 'Done')), wrote ? h('span', {}, typeof wrote === 'string' ? wrote : '') : null,
          j && typeof j.output === 'string' ? h('button', { class: 'btn ghost sm', onclick: () => A.shell.reveal(j.output) }, 'Show in folder') : null),
        h('pre', { class: 'out' }, j ? JSON.stringify(j, null, 2) : r.text)));
    } catch (e) { out.replaceChildren(h('pre', { class: 'out' }, e.message)); }
    run.disabled = dry.disabled = false;
  }
  run.onclick = () => exec(false); dry.onclick = () => exec(true);
  body.replaceChildren(
    h('div', { class: 'row wrap' }, h('h1', {}, t.name), h('span', { class: 'chip' }, t.plugin.name)),
    h('p', { class: 'sub' }, t.description || ''),
    h('div', { class: 'stack' }, h('div', { class: 'card' }, fields,
      adv.children.length ? h('details', { class: 'adv' }, h('summary', {}, 'Advanced options'), adv) : null),
      h('div', { class: 'row' }, run, 'dry_run' in props ? dry : null), out));
}

/* ───────── Assistant ───────── */
let offAgent = null;
function viewAssistant() {
  const msgs = h('div', { class: 'msgs' });
  const add = (cls, text) => { const b = h('div', { class: 'bub ' + cls }, text); msgs.append(b); msgs.scrollTop = msgs.scrollHeight; return b; };
  state.chat.forEach(([c, t]) => msgs.append(h('div', { class: 'bub ' + c }, t)));
  if (!state.chat.length) add('ai', 'Hi! Tell me what to make. For example: “Cut 00:10–00:40 from my interview, remove the background hiss and export it for YouTube.” Drag files into the Studio tab to get their paths, or paste a path here.');
  const ta = h('textarea', { rows: 1, placeholder: 'Describe what you want done…' });
  const send = h('button', { class: 'btn' }, 'Send');
  const log = (c, t) => { state.chat.push([c, t]); return add(c, t); };
  if (offAgent) offAgent();
  offAgent = A.agent.onEvent((ev) => {
    if (ev.type === 'text') log('ai', ev.text);
    if (ev.type === 'tool') log('tool', '▸ ' + ev.name.split('__')[1] + ' ' + JSON.stringify(ev.input).slice(0, 300));
    if (ev.type === 'result') log('tool', (ev.ok ? '✓ ' : '✗ ') + ev.text.slice(0, 300));
    if (ev.type === 'error') { log('err', ev.text); state.busy = false; send.disabled = false; }
    if (ev.type === 'done') { state.busy = false; send.disabled = false; ta.focus(); }
  });
  async function go1() {
    const t = ta.value.trim(); if (!t || state.busy) return;
    ta.value = ''; log('user', t); state.busy = true; send.disabled = true;
    try { await api(A.agent.send(t)); } catch { state.busy = false; send.disabled = false; }
  }
  send.onclick = go1;
  const isBrief = () => state.settings && state.settings.replyStyle === 'brief';
  const briefBtn = h('button', { class: 'btn ghost sm', title: 'Brief mode: shorter replies, fewer output tokens' }, '');
  const paintBrief = () => { briefBtn.textContent = isBrief() ? 'Brief: on' : 'Brief: off'; briefBtn.classList.toggle('ok', isBrief()); };
  briefBtn.onclick = async () => { state.settings = await api(A.settings.set({ replyStyle: isBrief() ? 'normal' : 'brief' })); paintBrief(); toast(isBrief() ? 'Brief mode on: replies will be shorter.' : 'Brief mode off.', 'ok'); };
  paintBrief();
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go1(); } });
  $main.replaceChildren(h('div', { class: 'chat' },
    h('div', { class: 'pad', style: 'padding-bottom:0' }, h('div', { class: 'row' }, h('h1', { style: 'flex:1' }, 'Assistant'),
      briefBtn,
      h('button', { class: 'btn ghost sm', onclick: async () => { await api(A.agent.reset()); state.chat = []; viewAssistant(); } }, 'New chat')),
      h('p', { class: 'sub' }, 'Uses your own API key and the tools from your enabled plugins.')),
    msgs, h('div', { class: 'composer' }, h('div', { class: 'box' }, ta, send))));
  ta.focus();
}

/* ───────── Plugins ───────── */
async function viewPlugins() {
  state.plugins = await api(A.plugins.list());
  const installed = h('div', { class: 'stack' }), store = h('div', { class: 'stack' });
  function draw() {
    installed.replaceChildren(...state.plugins.map((p) => h('div', { class: 'card' }, h('div', { class: 'row' },
      h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'row wrap' }, h('h2', { style: 'margin:0' }, p.name), h('span', { class: 'chip' }, 'v' + p.version), h('span', { class: 'chip' }, p.origin)),
        h('div', { class: 'muted', style: 'margin:6px 0' }, p.description),
        p.permissions?.length ? h('div', { class: 'help' }, 'Can: ' + p.permissions.join(' · ')) : null,
        p.attribution ? h('div', { class: 'help' }, p.attribution) : null),
      p.origin === 'installed' ? h('button', { class: 'btn danger sm', onclick: async () => { if (confirm('Remove ' + p.name + '?')) { await api(A.plugins.uninstall(p.id)); viewPlugins(); } } }, 'Remove') : null,
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: p.enabled, onchange: async (e) => { await api(A.plugins.toggle(p.id, e.target.checked)); state.tool = null; toast(p.name + (e.target.checked ? ' enabled' : ' disabled')); } }), h('span', { class: 't' }))))));
  }
  draw();
  const url = h('input', { type: 'text', placeholder: 'https://…/registry.json', value: state.settings?.registryUrl || '' });
  const browse = async () => {
    store.replaceChildren(h('span', { class: 'spinner' }));
    try {
      await api(A.settings.set({ registryUrl: url.value.trim() }));
      const list = await api(A.plugins.registry(url.value.trim())); const have = new Set(state.plugins.map((p) => p.id));
      store.replaceChildren(...(list.length ? list : [h('div', { class: 'muted' }, 'Registry is empty.')]).map((e) => e.id ? h('div', { class: 'card' }, h('div', { class: 'row' },
        h('div', { style: 'flex:1' }, h('div', { class: 'row wrap' }, h('h2', { style: 'margin:0' }, e.name || e.id), h('span', { class: 'chip' }, 'v' + (e.version || '?')), e.category ? h('span', { class: 'chip' }, e.category) : null), h('div', { class: 'muted' }, e.description || '')),
        h('button', { class: 'btn sm', onclick: async (ev) => {
          if (!confirm(`Install "${e.name || e.id}"?\n\nPlugins run code on your computer. Only install plugins from sources you trust.`)) return;
          ev.target.disabled = true; try { await api(A.plugins.install(e)); toast('Installed ' + (e.name || e.id), 'ok'); viewPlugins(); } catch { ev.target.disabled = false; } } }, have.has(e.id) ? 'Update' : 'Install'))) : null));
    } catch { store.replaceChildren(); }
  };
  $main.replaceChildren(h('div', { class: 'scroll pad' }, h('div', { class: 'stack', style: 'max-width:900px' },
    h('h1', {}, 'Plugins'), h('p', { class: 'sub' }, 'Skills and connectors that add tools to Studio and the Assistant.'),
    installed, h('h2', { style: 'margin-top:14px' }, 'Browse & install'),
    h('div', { class: 'row' }, url, h('button', { class: 'btn', onclick: browse }, 'Load')),
    h('div', { class: 'help' }, 'Paste the address of a plugin registry. Every download is verified against a SHA-256 checksum before it is installed.'), store)));
  if (url.value) browse();
}

/* ───────── Settings ───────── */
async function checkUpdates() {
  const el = document.getElementById('upd-status'); if (el) el.textContent = 'Checking…';
  try {
    const r = await api(A.app.checkUpdate());
    const msg = r.note || (r.updateAvailable ? 'Update available: v' + r.latest : 'You are up to date');
    if (el) el.textContent = msg;
    if (r.updateAvailable) toast('Version ' + r.latest + ' is available. Use “Open releases page” to download it.', 'ok');
  } catch (e) { if (el) el.textContent = 'Could not check for updates'; }
}
async function viewSettings() {
  state.settings = await api(A.settings.get());
  const env = await api(A.env.detect()), s = state.settings, ver = await api(A.app.version());
  const key = h('input', { type: 'password', placeholder: s.hasApiKey ? '•••••••• (saved)' : 'sk-ant-…' });
  const replyStyle = h('select', {}, h('option', { value: 'normal', selected: s.replyStyle !== 'brief' }, 'Normal'), h('option', { value: 'brief', selected: s.replyStyle === 'brief' }, 'Brief (fewer tokens)'));
  const model = h('input', { type: 'text', value: s.model }), outDir = h('input', { type: 'text', value: s.outputDir, placeholder: 'Same folder as the source file' });
  const chip = (ok, label, src) => h('span', { class: 'chip ' + (ok ? 'ok' : 'bad') }, (ok ? '● ' : '○ ') + label + (ok ? ' (' + src + ')' : ' missing'));
  $main.replaceChildren(h('div', { class: 'scroll pad' }, h('div', { class: 'stack', style: 'max-width:820px' },
    h('h1', {}, 'Settings'),
    h('div', { class: 'card stack' }, h('h2', {}, 'Appearance'), h('div', { class: 'themes' }, THEMES.map(([id, name, c]) =>
      h('button', { class: 'theme' + (s.theme === id ? ' sel' : ''), onclick: async () => { applyTheme(id); await api(A.settings.set({ theme: id })); viewSettings(); } },
        h('div', { class: 'swatch', style: `background:${c[0]}` }, c.slice(1).map((x) => h('i', { style: `background:${x}` }))), h('span', {}, name))))),
    h('div', { class: 'card stack' }, h('h2', {}, 'Assistant'),
      h('label', { class: 'field' }, h('span', { class: 'l' }, 'API key'), key, h('span', { class: 'help' }, 'Stored encrypted on this computer and sent only to the API address below.')),
      h('label', { class: 'field' }, h('span', { class: 'l' }, 'Model'), model),
      h('label', { class: 'field' }, h('span', { class: 'l' }, 'Reply style'), replyStyle, h('span', { class: 'help' }, 'Brief makes the Assistant write short, plain replies (fewer output tokens). It still checks its work and keeps warnings and file paths complete.')),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { if (key.value) await api(A.settings.setApiKey(key.value)); await api(A.settings.set({ model: model.value.trim(), replyStyle: replyStyle.value })); toast('Saved', 'ok'); viewSettings(); } }, 'Save'),
        s.hasApiKey ? h('button', { class: 'btn ghost', onclick: async () => { await api(A.settings.setApiKey('')); viewSettings(); } }, 'Remove key') : null)),
    tokenSaverCard(s),
    h('div', { class: 'card stack' }, h('h2', {}, 'Output'),
      h('label', { class: 'field' }, h('span', { class: 'l' }, 'Default output folder'), h('div', { class: 'row' }, outDir,
        h('button', { class: 'btn ghost sm', onclick: async () => { const r = await api(A.dialog.open({ dir: true })); if (r[0]) { outDir.value = r[0]; await api(A.settings.set({ outputDir: r[0] })); } } }, 'Choose'))),
      h('button', { class: 'btn', style: 'align-self:flex-start', onclick: async () => { await api(A.settings.set({ outputDir: outDir.value.trim() })); toast('Saved', 'ok'); } }, 'Save')),
    h('div', { class: 'card stack' }, h('h2', {}, 'Environment'), h('div', { class: 'row wrap' }, chip(env.python.ok, 'Python', env.python.source), chip(env.ffmpeg.ok, 'FFmpeg', env.ffmpeg.source)),
      h('div', { class: 'help' }, 'Installed builds include both. If either shows missing, reinstall Atelier.')),
    h('div', { class: 'card stack' }, h('h2', {}, 'About'), h('div', { class: 'row wrap' }, h('span', { class: 'chip' }, 'Version ' + ver), h('span', { class: 'chip', id: 'upd-status' }, '')),
      h('div', { class: 'row wrap' }, h('button', { class: 'btn ghost sm', onclick: checkUpdates }, 'Check for updates'), h('button', { class: 'btn ghost sm', onclick: () => api(A.shell.releases()) }, 'Open releases page')),
      h('div', { class: 'muted' }, 'Everything runs on your computer. No telemetry, no accounts. The only network traffic is what you start: Assistant requests to your API address, plugin downloads from a registry you enter, and, only if you turn it on, the optional Token saver.'),
      h('div', { class: 'help' }, 'Open-source notices are in the “licenses” folder next to the app, and in THIRD_PARTY_NOTICES.md.')))));
}

/* ───────── Token saver (optional, off by default) ───────── */
const CAVEMAN_NOTICE = 'Set up the Token saver?\n\nThis will:\n• download Caveman, a free third-party tool, from npm, using the Node.js already on this computer\n• download its signed program files (about 210 MB) from GitHub\n• run a small local proxy on this computer (127.0.0.1) that your Assistant requests pass through. It can see your prompts and API key, but only on this computer.\n\nNothing is sent to Caveman unless you tick the usage-stats box. Caveman is separate software with its own licences (its program files are BSL-1.1).\n\nContinue?';
function tokenSaverCard(s) {
  const c = s.caveman || {};
  const spec = h('input', { type: 'text', value: c.spec || 'latest', placeholder: 'latest' });
  const mode = h('select', {}, h('option', { value: 'compress', selected: c.mode !== 'record' }, 'Compress (saves tokens)'), h('option', { value: 'record', selected: c.mode === 'record' }, 'Measure only (changes nothing)'));
  const port = h('input', { type: 'number', value: c.port || 18787, min: 1024, max: 65535 });
  const tele = h('input', { type: 'checkbox', checked: !!c.telemetry });
  const chips = h('div', { class: 'row wrap' }), log = h('pre', { class: 'out', style: 'display:none;max-height:160px' }), acts = h('div', { class: 'row wrap' });
  const fields = () => ({ spec: spec.value.trim() || 'latest', mode: mode.value, port: Number(port.value) || 18787, telemetry: tele.checked });
  const chip = (ok, label) => h('span', { class: 'chip ' + (ok ? 'ok' : 'bad') }, (ok ? '● ' : '○ ') + label);
  const showLog = (t) => { log.style.display = ''; log.textContent = t; };
  const stopLog = A.caveman.onLog((ev) => { if (!log.isConnected) return; log.style.display = ''; log.textContent = (log.textContent + '\n' + ev.line).trim().split('\n').slice(-12).join('\n'); });
  async function run(fn) { acts.querySelectorAll('button').forEach((b) => { b.disabled = true; }); try { await fn(); } catch { /* api() already showed the error */ } await refresh(); }
  async function setup() {
    if (!c.consented && !confirm(CAVEMAN_NOTICE)) return;
    showLog('Working… the first set-up downloads about 210 MB and can take a few minutes.');
    await api(A.settings.set({ caveman: { ...fields(), consented: true } }));
    await api(A.caveman.install()); await api(A.caveman.start()); toast('Token saver is on.', 'ok');
  }
  async function refresh() {
    if (!chips.isConnected) return;
    const st = await api(A.caveman.status()); const cur = (await api(A.settings.get())).caveman || {};
    chips.replaceChildren(
      chip(st.node.ok, st.node.found ? `Node.js ${st.node.version}${st.node.ok ? '' : ` (needs ${st.node.needs}+)`}` : `Node.js ${st.node.needs}+ not found`),
      chip(st.installed, st.installed ? 'Set up' + (st.resolvedVersion ? ' · Caveman ' + st.resolvedVersion : '') : 'Not set up'),
      chip(st.running, st.running ? `Running on 127.0.0.1:${st.port} · ${st.mode === 'compress' ? 'compressing' : 'measuring'}` : 'Off'));
    acts.replaceChildren(...[
      st.running ? h('button', { class: 'btn', onclick: () => run(async () => { await api(A.caveman.stop()); toast('Token saver is off.', 'ok'); }) }, 'Turn off')
        : h('button', { class: 'btn', disabled: !st.node.ok, onclick: () => run(setup) }, st.installed ? 'Turn on' : 'Set up and turn on'),
      st.installed ? h('button', { class: 'btn ghost', onclick: () => run(async () => showLog(await api(A.caveman.stats()))) }, 'Show savings') : null,
      st.installed ? h('button', { class: 'btn ghost', onclick: () => run(async () => { if (confirm('Remove Caveman and its downloaded files from Atelier?')) { await api(A.caveman.forget()); showLog('Removed.'); } }) }, 'Remove') : null].filter(Boolean));
    if (st.lastError && !st.running) showLog(st.lastError);
    Object.assign(c, cur);
  }
  const card = h('div', { class: 'card stack' }, h('h2', {}, 'Token saver ', h('span', { class: 'chip' }, 'optional · off by default')),
    h('div', { class: 'muted' }, 'Routes your Assistant’s requests through Caveman, a free third-party tool that compresses what is sent to Claude so it uses fewer input tokens. Savings depend on your chats: short ones save little, long ones with big tool results save more. “Show savings” gives real numbers (estimates, not a bill).'),
    chips,
    h('div', { class: 'row' }, h('label', { class: 'field', style: 'flex:1' }, h('span', { class: 'l' }, 'Caveman version'), spec, h('span', { class: 'help' }, '“latest” always runs the newest release. For stability, type an exact version such as 5.1.0.')),
      h('label', { class: 'field', style: 'flex:1' }, h('span', { class: 'l' }, 'Mode'), mode), h('label', { class: 'field', style: 'width:110px' }, h('span', { class: 'l' }, 'Port'), port)),
    h('label', { class: 'row', style: 'gap:8px;align-items:center' }, tele, h('span', {}, 'Share anonymous usage stats with Caveman (off by default)')),
    acts, log,
    h('div', { class: 'help' }, 'Needs Node.js 22.13 or newer on this computer (nodejs.org). Only used while you have it on; if it ever fails, the Assistant quietly goes direct. Only the standard Anthropic API address is routed through it. Linked to your Assistant API key and model above.'));
  setTimeout(refresh, 0);
  return card;
}

(async function init() {
  const r = await A.settings.get(); if (r.ok) { state.settings = r.value; applyTheme(r.value.theme); }
  viewStudio();
})();
