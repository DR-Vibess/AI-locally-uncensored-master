'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const inv = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('atelier', {
  settings: { get: inv('settings:get'), set: inv('settings:set'), setApiKey: inv('settings:apiKey') },
  env: { detect: inv('env:detect') },
  plugins: { list: inv('plugins:list'), tools: inv('plugins:tools'), call: inv('plugins:call'), toggle: inv('plugins:toggle'),
    registry: inv('plugins:registry'), install: inv('plugins:install'), uninstall: inv('plugins:uninstall') },
  agent: { send: inv('agent:send'), cancel: inv('agent:cancel'), reset: inv('agent:reset'),
    onEvent: (cb) => { const f = (_e, ev) => cb(ev); ipcRenderer.on('agent:event', f); return () => ipcRenderer.removeListener('agent:event', f); } },
  dialog: { open: inv('dialog:open'), save: inv('dialog:save') },
  shell: { reveal: inv('shell:reveal'), open: inv('shell:open'), external: inv('shell:external'), releases: inv('shell:releases') },
  caveman: { status: inv('caveman:status'), install: inv('caveman:install'), start: inv('caveman:start'), stop: inv('caveman:stop'), stats: inv('caveman:stats'), forget: inv('caveman:forget'),
    onLog: (cb) => { const f = (_e, ev) => cb(ev); ipcRenderer.on('caveman:event', f); return () => ipcRenderer.removeListener('caveman:event', f); } },
  app: { version: inv('app:version'), checkUpdate: inv('update:check') },
  pathForFile: (f) => webUtils.getPathForFile(f),
});
