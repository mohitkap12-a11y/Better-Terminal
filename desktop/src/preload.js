// The only bridge between the window and the main process.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (channel, fn) => { const h = (_e, ...a) => fn(...a); ipcRenderer.on(channel, h); return () => ipcRenderer.removeListener(channel, h); };

contextBridge.exposeInMainWorld('bt', {
  info: () => ipcRenderer.invoke('app:info'),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: s => ipcRenderer.send('state:save', s),
  gitBranch: cwd => ipcRenderer.invoke('git:branch', cwd),
  shells: () => ipcRenderer.invoke('shells:list'),
  settingsPath: () => ipcRenderer.invoke('settings:path'),
  revealSettings: () => ipcRenderer.send('settings:reveal'),
  onSettingsFile: fn => on('settings:file', fn),
  sshConfig: () => ipcRenderer.invoke('ssh:config'),
  plugins: reload => ipcRenderer.invoke('plugins:list', reload),
  pluginItems: (folder, ids, values) => ipcRenderer.invoke('plugins:items', folder, ids, values),
  pluginFinished: (entry, ids, values) => ipcRenderer.send('plugins:finished', entry, ids, values),
  openPluginsFolder: () => ipcRenderer.send('plugins:folder'),

  spawn: o => ipcRenderer.invoke('pty:spawn', o),
  write: (id, d) => ipcRenderer.send('pty:write', id, d),
  resize: (id, c, r) => ipcRenderer.send('pty:resize', id, c, r),
  kill: id => ipcRenderer.send('pty:kill', id),
  onData: fn => on('pty:data', fn),
  onExit: fn => on('pty:exit', fn),
  onShellEvent: fn => on('shell:event', fn),

  historyRead: id => ipcRenderer.invoke('history:read', id),
  historyAppend: (id, e) => ipcRenderer.send('history:append', id, e),
  historyDelete: (id, eid) => ipcRenderer.invoke('history:delete', id, eid),
  historyClear: id => ipcRenderer.invoke('history:clear', id),
  historyAll: () => ipcRenderer.invoke('history:all'),
  historyReplace: (id, entries) => ipcRenderer.invoke('history:replace', id, entries),
  snapSave: (id, t) => ipcRenderer.send('snap:save', id, t),
  snapLoad: id => ipcRenderer.invoke('snap:load', id),
  snapDelete: id => ipcRenderer.invoke('snap:delete', id),
  prune: ids => ipcRenderer.send('data:prune', ids),
  exportData: () => ipcRenderer.invoke('data:export'),
  importData: () => ipcRenderer.invoke('data:import'),
  openThemes: () => ipcRenderer.invoke('theme:open'),
  pickFolder: start => ipcRenderer.invoke('dialog:pickFolder', start),
  confirm: o => ipcRenderer.invoke('dialog:confirm', o),
  menu: items => ipcRenderer.invoke('menu:popup', items),

  openExternal: url => ipcRenderer.send('open:external', url),
  openPath: p => ipcRenderer.send('open:path', p),
  copy: t => ipcRenderer.send('clipboard:write', t),
  paste: () => ipcRenderer.invoke('clipboard:read'),
  notify: o => ipcRenderer.send('notify', o),
  flash: () => ipcRenderer.send('window:flash'),
  setTitle: t => ipcRenderer.send('window:title', t),
  onSystemTheme: fn => on('system:theme', fn),
  onBeforeClose: fn => on('app:before-close', fn),
  closeOk: cancel => ipcRenderer.send('app:close-ok', cancel),
  pathForFile: f => (webUtils && webUtils.getPathForFile ? webUtils.getPathForFile(f) : f.path),

  quickCwd: cwd => (cwd === undefined ? ipcRenderer.invoke('quick:cwd') : ipcRenderer.send('quick:cwd', cwd)),
  quickHide: () => ipcRenderer.send('quick:hide'),
  onQuickShown: fn => on('quick:shown', fn),
  quickKeyStatus: () => ipcRenderer.invoke('quick:keyStatus'),

  updateState: () => ipcRenderer.invoke('update:state'),
  onUpdate: fn => on('update:state', fn),
  checkUpdates: () => ipcRenderer.send('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),

  smokeResult: t => ipcRenderer.send('smoke:result', t)
});
