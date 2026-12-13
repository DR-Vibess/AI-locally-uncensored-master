'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const { PluginManager } = require('./plugins');
const { Settings } = require('./settings');
const { Agent } = require('./agent');
const runtime = require('./runtime');
const updates = require('./updates');
const { Caveman, sanitize: cavSanitize } = require('./caveman');

const packaged = app.isPackaged;
const resourcesPath = packaged ? process.resourcesPath : path.join(__dirname, '..', '..', 'build', 'dev-resources');
let win, plugins, settings, agent, caveman;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 980, minHeight: 640, show: false, backgroundColor: '#0e1118',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  const ud = app.getPath('userData');
  plugins = new PluginManager({
    bundledDir: packaged ? path.join(process.resourcesPath, 'plugins') : path.join(__dirname, '..', '..', 'plugins'),
    userDir: path.join(ud, 'plugins'), stateFile: path.join(ud, 'plugin-state.json'), resourcesPath,
  });
  settings = new Settings(path.join(ud, 'settings.json'));
  caveman = new Caveman({ dir: path.join(ud, 'caveman') });
  agent = new Agent({ plugins, settings, caveman });
  Menu.setApplicationMenu(null);

  const h = (ch, fn) => ipcMain.handle(ch, async (_e, ...a) => {
    try { return { ok: true, value: await fn(...a) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
  });
  h('settings:get', () => settings.get());
  h('settings:set', (p) => {
    const patch = { ...p };
    if ('replyStyle' in patch) patch.replyStyle = patch.replyStyle === 'brief' ? 'brief' : 'normal';
    if ('caveman' in patch) patch.caveman = cavSanitize({ ...settings.get().caveman, ...patch.caveman });
    return settings.set(patch);
  });
  h('settings:apiKey', (k) => settings.setApiKey(k));
  h('env:detect', () => { const { _py, _ff, ...r } = runtime.detect(resourcesPath); return r; });
  h('plugins:list', () => plugins.list());
  h('plugins:tools', (id) => plugins.tools(id));
  h('plugins:call', (id, tool, args) => plugins.call(id, tool, args));
  h('plugins:toggle', (id, on) => plugins.setEnabled(id, on));
  h('plugins:registry', (url) => plugins.fetchRegistry(url));
  h('plugins:install', (entry) => plugins.install(entry));
  h('plugins:uninstall', (id) => plugins.uninstall(id));
  h('agent:send', async (text) => { agent.send(text, (ev) => win && win.webContents.send('agent:event', ev)).catch((e) => win && win.webContents.send('agent:event', { type: 'error', text: e.message })); });
  h('agent:cancel', () => agent.cancel());
  h('agent:reset', () => agent.reset());
  h('dialog:open', async (opts) => (await dialog.showOpenDialog(win, { properties: opts?.dir ? ['openDirectory'] : ['openFile', 'multiSelections'] })).filePaths);
  h('dialog:save', async (def) => (await dialog.showSaveDialog(win, { defaultPath: def })).filePath || null);
  h('shell:reveal', (p) => shell.showItemInFolder(p));
  h('shell:open', (p) => shell.openPath(p));
  h('app:version', () => require('../../package.json').version);
  h('update:check', () => updates.checkForUpdate(require('../../package.json').version));
  h('shell:external', (u) => { if (!/^https:\/\/(github\.com|api\.github\.com)\//.test(String(u))) throw new Error('Blocked link'); return shell.openExternal(u); });
  h('shell:releases', () => shell.openExternal(updates.releasesUrl()));

  // Token saver (optional, off by default). Settings → Token saver drives these.
  const cav = () => cavSanitize(settings.get().caveman);
  const cavSave = (patch) => settings.set({ caveman: cavSanitize({ ...cav(), ...patch }) });
  const cavLog = (line) => win && win.webContents.send('caveman:event', { line });
  h('caveman:status', () => caveman.status(cav()));
  h('caveman:install', async () => { return caveman.install(cav(), cavLog); });
  h('caveman:start', async () => { const r = await caveman.start(cav(), cavLog); cavSave({ enabled: true }); plugins.setEnabled('caveman', true); return r; });
  h('caveman:stop', () => { caveman.stop(); cavSave({ enabled: false }); plugins.setEnabled('caveman', false); return true; });
  h('caveman:stats', () => caveman.stats(cav()));
  h('caveman:forget', async () => { await caveman.forget(); cavSave({ enabled: false, consented: false }); plugins.setEnabled('caveman', false); return true; });

  createWindow();
  if (cav().enabled && caveman.installed()) caveman.start(cav(), () => {}).catch(() => { plugins.setEnabled('caveman', false); /* fail-open: the Assistant goes direct */ });
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on('before-quit', () => { caveman && caveman.stop(); plugins && plugins.shutdown(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
