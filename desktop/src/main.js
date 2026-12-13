// Better Terminal for Windows and Linux: main process.
// Owns windows, shells (node-pty), the shell-event files, persistence, notifications, the quick terminal and updates.
const { app, BrowserWindow, ipcMain, dialog, Menu, Notification, shell, globalShortcut, screen, clipboard, nativeTheme, net } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pty = require('node-pty');
const Shell = require('./core/shell');
const State = require('./core/state');
const Git = require('./core/git');
const SettingsFile = require('./core/settingsfile');
const Ssh = require('./core/ssh');
const Plugins = require('./core/plugins');
const Version = require('./core/version');
const { parseJSONL } = require('./core/tracker');

const args = process.argv.slice(1);
const argValue = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const SMOKE_FILE = argValue('--smoke-test');
const PROFILE_DIR = argValue('--profile-dir'); // tests: isolated data folder

app.setName('Better Terminal');
app.setPath('userData', PROFILE_DIR || path.join(app.getPath('appData'), 'BetterTerminal'));
if (process.platform === 'win32') app.setAppUserModelId('com.better.terminal');
if (process.platform === 'linux' && SMOKE_FILE) app.commandLine.appendSwitch('no-sandbox');

const DATA = app.getPath('userData');
const P = {
  state: path.join(DATA, 'state.json'),
  history: path.join(DATA, 'history'),
  snapshots: path.join(DATA, 'snapshots'),
  events: path.join(DATA, 'events'),
  integration: path.join(DATA, 'shell-integration'),
  log: path.join(DATA, 'app.log')
};
for (const d of [P.history, P.snapshots, P.events]) fs.mkdirSync(d, { recursive: true });
try { Shell.install(P.integration); } catch (e) { log('shell integration install failed: ' + e.message); }

function log(msg) {
  try { fs.appendFileSync(P.log, `${new Date().toISOString()} ${msg}\n`); } catch { /* ignore */ }
}
const HOME = os.homedir();
const safeId = id => String(id).replace(/[^A-Za-z0-9-]/g, '');

// ---------------------------------------------------------------- state
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
function loadState() {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(P.state, 'utf8')); } catch { /* first run or broken file */ }
  return State.normalize(raw, HOME);
}
let lastState = null;
ipcMain.handle('state:load', () => (lastState = loadState()));
ipcMain.on('state:save', (_e, s) => {
  lastState = s;
  try { writeAtomic(P.state, JSON.stringify(s, null, 2)); } catch (e) { log('save failed: ' + e.message); }
  writeSettingsFile(s);
  applyQuickTerminalSettings();
  if (updater) updater.allowPrerelease = s.updateChannel === 'beta';
});

// ---------------------------------------------------------------- settings file (hand-editable, hot reloaded)
const SETTINGS_FILE = SettingsFile.filePath(process.platform, process.env, HOME, PROFILE_DIR ? DATA : null);
let settingsInvalid = false; // the file has a syntax error: leave it for the user to fix
let settingsText = null; // what we last wrote or read, so our own writes are not read back as edits
function writeSettingsFile(s) {
  const text = SettingsFile.serialize(s);
  if (text === settingsText || settingsInvalid) return;
  // Never overwrite edits made in the file that we have not read yet.
  try { if (fs.readFileSync(SETTINGS_FILE, 'utf8') !== settingsText && settingsText != null) return; } catch { /* missing: write it */ }
  try { SettingsFile.writeFile(SETTINGS_FILE, text); settingsText = text; } catch (e) { log('settings file: ' + e.message); }
}
/** Reads the file into `state`. Returns { changed, errors }; a missing file is created from the state. */
function readSettingsFile(state) {
  let text;
  try { text = fs.readFileSync(SETTINGS_FILE, 'utf8'); } catch { writeSettingsFile(state); return { changed: [], errors: [] }; }
  if (text === settingsText) return { changed: [], errors: [] };
  settingsText = text;
  const r = SettingsFile.parse(text);
  settingsInvalid = !r.values;
  if (!r.values) return { changed: [], errors: r.errors };
  return { changed: SettingsFile.apply(state, r.values), errors: r.errors };
}
function watchSettingsFile() {
  fs.watchFile(SETTINGS_FILE, { interval: 700, persistent: false }, () => {
    if (!lastState || !mainWin) return;
    const r = readSettingsFile(lastState);
    if (r.errors.length) mainWin.webContents.send('settings:file', { error: r.errors.join(' ') });
    if (r.changed.length) {
      try { writeAtomic(P.state, JSON.stringify(lastState, null, 2)); } catch { /* ignore */ }
      applyQuickTerminalSettings();
      if (updater) updater.allowPrerelease = lastState.updateChannel === 'beta';
      mainWin.webContents.send('settings:file', { state: lastState, changed: r.changed });
    }
  });
}
ipcMain.handle('settings:path', () => SETTINGS_FILE);
ipcMain.on('settings:reveal', () => { try { if (!fs.existsSync(SETTINGS_FILE)) writeSettingsFile(lastState || loadState()); } catch { /* ignore */ } shell.showItemInFolder(SETTINGS_FILE); });
ipcMain.handle('ssh:config', () => {
  try { return Ssh.parseConfig(fs.readFileSync(path.join(HOME, '.ssh', 'config'), 'utf8')); } catch { return []; }
});

// ---------------------------------------------------------------- plugins
const BUNDLED_PLUGINS = app.isPackaged ? path.join(process.resourcesPath, 'plugins') : path.join(__dirname, '..', '..', 'plugins');
const USER_PLUGINS = path.join(DATA, 'plugins');
fs.mkdirSync(USER_PLUGINS, { recursive: true });
let plugins = null;
const allPlugins = () => plugins || (plugins = Plugins.discover(BUNDLED_PLUGINS, USER_PLUGINS));
const pluginsOn = ids => allPlugins().filter(p => Array.isArray(ids) && ids.includes(p.id));
ipcMain.handle('plugins:list', (_e, reload) => {
  if (reload) plugins = null;
  return allPlugins().map(p => ({ id: p.id, name: p.name, description: p.description, settings: p.settings, bundled: p.bundled, lists: !!p.list }));
});
ipcMain.handle('plugins:items', async (_e, folder, ids, values) => {
  const results = await Promise.all(pluginsOn(ids).filter(p => p.list).map(async p =>
    Plugins.parse(await Plugins.run(p.list, folder, Plugins.settingsEnv(p, (values || {})[p.id]))).map(i => Object.assign({ plugin: p.name }, i))));
  return results.flat();
});
ipcMain.on('plugins:finished', (_e, entry, ids, values) => {
  for (const p of pluginsOn(ids)) {
    if (p.finished) Plugins.run(p.finished, entry.cwd, Object.assign(Plugins.settingsEnv(p, (values || {})[p.id]), Plugins.commandEnv(entry)), 15000);
  }
});
ipcMain.on('plugins:folder', () => shell.openPath(USER_PLUGINS));

// ---------------------------------------------------------------- shells
function onPath(exe) {
  const dirs = (process.env.PATH || '').split(path.delimiter);
  for (const d of dirs) { const f = path.join(d, exe); try { if (fs.statSync(f).isFile()) return f; } catch { /* next */ } }
  return null;
}
function detectShells() {
  const list = [];
  const add = (name, file) => { if (file && !list.some(s => s.path.toLowerCase() === file.toLowerCase())) list.push({ name, path: file }); };
  if (process.platform === 'win32') {
    add('PowerShell 7', onPath('pwsh.exe'));
    add('Windows PowerShell', onPath('powershell.exe') || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'));
    add('Command Prompt', process.env.ComSpec || 'cmd.exe');
    for (const p of [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Git\\bin\\bash.exe'), path.join(process.env['ProgramFiles(x86)'] || '', 'Git\\bin\\bash.exe')]) {
      if (fs.existsSync(p)) { add('Git Bash', p); break; }
    }
    add('WSL', onPath('wsl.exe'));
  } else {
    if (process.env.SHELL) add(path.basename(process.env.SHELL), process.env.SHELL);
    let etc = [];
    try { etc = fs.readFileSync('/etc/shells', 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')); } catch { /* none */ }
    for (const s of etc) if (fs.existsSync(s) && /(bash|zsh|fish|sh|nu|pwsh)$/.test(s)) add(path.basename(s), s);
    add('bash', fs.existsSync('/bin/bash') ? '/bin/bash' : null);
    add('sh', '/bin/sh');
  }
  return list;
}
function defaultShell() {
  if (lastState && lastState.shellPath) return lastState.shellPath;
  return detectShells()[0].path;
}
ipcMain.handle('git:branch', (_e, cwd) => (typeof cwd === 'string' && cwd ? Git.branchFor(cwd) : null));
ipcMain.handle('shells:list', () => detectShells());

const ptys = new Map(); // id -> { proc, owner, eventFile, offset, buffer }

ipcMain.handle('pty:spawn', (e, { id, cwd, cols, rows }) => {
  id = safeId(id);
  killPty(id);
  const shellPath = defaultShell();
  let dir = cwd && fs.existsSync(cwd) ? cwd : HOME;
  const eventFile = path.join(P.events, id + '.events');
  try { fs.writeFileSync(eventFile, ''); } catch { /* ignore */ }
  const baseEnv = Object.assign({}, process.env);
  try {
    const k = Shell.kind(shellPath);
    const f = Shell.writeShortcuts(P.integration, k, (lastState || {}).shortcuts);
    if (f) baseEnv.BT_SHORTCUTS = process.platform === 'win32' && k !== 'pwsh' ? f.replace(/\\/g, '/') : f;
  } catch (err) { log('shortcuts: ' + err.message); }
  const spec = Shell.launchSpec({ shell: shellPath, cwd: dir, baseEnv, integrationDir: P.integration, eventFile });
  let file = spec.file, argv = spec.args;
  // A shell path with arguments ("wsl.exe -d Ubuntu"): split it for 'other' shells only.
  if (Shell.kind(file) === 'other' && !fs.existsSync(file) && / /.test(file)) { const parts = file.split(/\s+/); file = parts[0]; argv = parts.slice(1); }
  let proc;
  try {
    proc = pty.spawn(file, argv, {
      name: 'xterm-256color', cols: Math.max(2, cols | 0) || 80, rows: Math.max(2, rows | 0) || 24, cwd: dir, env: spec.env,
      useConpty: process.platform === 'win32' ? true : undefined
    });
  } catch (err) {
    log(`spawn ${file} failed: ${err.message}`);
    return { ok: false, error: `Could not start ${file}: ${err.message}` };
  }
  const owner = e.sender;
  const entry = { proc, owner, eventFile, offset: 0, partial: '', kind: Shell.kind(file) };
  ptys.set(id, entry);
  proc.onData(d => { if (!owner.isDestroyed()) owner.send('pty:data', id, d); });
  proc.onExit(({ exitCode }) => {
    pollEvents(id);
    ptys.delete(id);
    try { fs.unlinkSync(eventFile); } catch { /* ignore */ }
    if (!owner.isDestroyed()) owner.send('pty:exit', id, exitCode);
  });
  return { ok: true, shell: file, kind: entry.kind, pid: proc.pid };
});
ipcMain.on('pty:write', (_e, id, data) => { const p = ptys.get(safeId(id)); if (p) p.proc.write(data); });
ipcMain.on('pty:resize', (_e, id, cols, rows) => {
  const p = ptys.get(safeId(id));
  if (p && cols > 1 && rows > 1) { try { p.proc.resize(cols | 0, rows | 0); } catch { /* exited */ } }
});
ipcMain.on('pty:kill', (_e, id) => killPty(safeId(id)));
function killPty(id) {
  const p = ptys.get(id);
  if (!p) return;
  ptys.delete(id);
  try { p.proc.kill(); } catch { /* gone */ }
  try { fs.unlinkSync(p.eventFile); } catch { /* ignore */ }
}

// Tail every event file (cheap: a stat per shell). fs.watch is unreliable across platforms and network drives.
function pollEvents(id) {
  const p = ptys.get(id);
  if (!p) return;
  let size;
  try { size = fs.statSync(p.eventFile).size; } catch { return; }
  if (size < p.offset) p.offset = 0;
  if (size === p.offset) return;
  const fd = fs.openSync(p.eventFile, 'r');
  try {
    const buf = Buffer.alloc(size - p.offset);
    fs.readSync(fd, buf, 0, buf.length, p.offset);
    p.offset = size;
    const text = p.partial + buf.toString('utf8');
    const lines = text.split('\n');
    p.partial = lines.pop();
    for (const line of lines) {
      const ev = Shell.parseEvent(line);
      if (ev && !p.owner.isDestroyed()) p.owner.send('shell:event', id, ev);
    }
  } finally { fs.closeSync(fd); }
}
setInterval(() => { for (const id of ptys.keys()) pollEvents(id); }, 120);

// ---------------------------------------------------------------- history & snapshots
const histFile = id => path.join(P.history, safeId(id) + '.jsonl');
ipcMain.handle('history:read', (_e, id) => { try { return parseJSONL(fs.readFileSync(histFile(id), 'utf8')); } catch { return []; } });
ipcMain.on('history:append', (_e, id, entry) => { try { fs.appendFileSync(histFile(id), JSON.stringify(entry) + '\n'); } catch (e) { log('history: ' + e.message); } });
ipcMain.handle('history:delete', (_e, id, entryId) => {
  try {
    const kept = parseJSONL(fs.readFileSync(histFile(id), 'utf8')).filter(x => x.id !== entryId);
    writeAtomic(histFile(id), kept.map(x => JSON.stringify(x)).join('\n') + (kept.length ? '\n' : ''));
  } catch { /* none */ }
});
ipcMain.handle('history:clear', (_e, id) => {
  const files = id ? [histFile(id)] : fs.readdirSync(P.history).map(f => path.join(P.history, f));
  for (const f of files) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
});
/** Recent commands of every tab, newest last, tagged with their tab. */
ipcMain.handle('history:all', () => {
  const out = [];
  for (const f of fs.readdirSync(P.history)) {
    if (!f.endsWith('.jsonl')) continue;
    try { for (const e of parseJSONL(fs.readFileSync(path.join(P.history, f), 'utf8')).slice(-500)) out.push(Object.assign(e, { tabID: f.slice(0, -6) })); } catch { /* skip */ }
  }
  return out.sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
});
const snapFile = id => path.join(P.snapshots, safeId(id) + '.txt');
ipcMain.on('snap:save', (_e, id, text) => { try { writeAtomic(snapFile(id), text); } catch { /* ignore */ } });
ipcMain.handle('snap:load', (_e, id) => { try { return fs.readFileSync(snapFile(id), 'utf8'); } catch { return null; } });
ipcMain.handle('snap:delete', (_e, id) => {
  const files = id ? [snapFile(id)] : fs.readdirSync(P.snapshots).map(f => path.join(P.snapshots, f));
  for (const f of files) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
});
/** Drops history/snapshot files of tabs that no longer exist. */
ipcMain.on('data:prune', (_e, liveIds) => {
  const live = new Set(liveIds.map(safeId));
  for (const [dir, ext] of [[P.history, '.jsonl'], [P.snapshots, '.txt']]) {
    for (const f of fs.readdirSync(dir)) if (f.endsWith(ext) && !live.has(f.slice(0, -ext.length))) { try { fs.unlinkSync(path.join(dir, f)); } catch { /* ignore */ } }
  }
});

// ---------------------------------------------------------------- export / import (Settings ▸ Data)
ipcMain.handle('data:export', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { title: 'Export Better Terminal data', defaultPath: path.join(app.getPath('documents'), `BetterTerminal-${new Date().toISOString().slice(0, 10)}.btdata.json`), filters: [{ name: 'Better Terminal data', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  const history = {};
  for (const f of fs.readdirSync(P.history)) if (f.endsWith('.jsonl')) history[f.slice(0, -6)] = parseJSONL(fs.readFileSync(path.join(P.history, f), 'utf8'));
  const state = Object.assign({}, lastState || loadState());
  delete state.enabledPlugins; delete state.pluginSettings; // turning plugins on stays a choice made on each computer
  fs.writeFileSync(r.filePath, JSON.stringify({ format: 'better-terminal-data', version: 1, exportedAt: new Date().toISOString(), state, history }, null, 2));
  return { ok: true, path: r.filePath };
});
ipcMain.handle('data:import', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: 'Import Better Terminal data', properties: ['openFile'], filters: [{ name: 'Better Terminal data', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths.length) return { ok: false };
  try {
    const d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (d.format !== 'better-terminal-data' || !d.state) throw new Error('This is not a Better Terminal export.');
    return { ok: true, state: d.state, history: d.history || {} };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('history:replace', (_e, id, entries) => {
  writeAtomic(histFile(id), entries.map(x => JSON.stringify(x)).join('\n') + (entries.length ? '\n' : ''));
});

ipcMain.handle('theme:open', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, { title: 'Import a colour theme', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Themes', extensions: ['itermcolors', 'conf', 'toml', 'txt', '*'] }] });
  if (r.canceled) return [];
  return r.filePaths.map(f => ({ name: path.basename(f).replace(/\.[^.]+$/, ''), text: fs.readFileSync(f, 'utf8') }));
});
ipcMain.handle('dialog:pickFolder', async (e, start) => {
  const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), { defaultPath: start || HOME, properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('dialog:confirm', async (e, { message, detail, ok }) => {
  const r = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type: 'question', message, detail, buttons: [ok || 'OK', 'Cancel'], defaultId: 0, cancelId: 1 });
  return r.response === 0;
});

// ---------------------------------------------------------------- misc
ipcMain.handle('app:info', () => ({
  platform: process.platform, version: app.getVersion(), home: HOME, dataDir: DATA, smoke: !!SMOKE_FILE,
  dark: nativeTheme.shouldUseDarkColors, packaged: app.isPackaged
}));
nativeTheme.on('updated', () => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('system:theme', nativeTheme.shouldUseDarkColors); });
ipcMain.on('open:external', (_e, url) => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); });
ipcMain.on('open:path', (_e, p) => { if (p) shell.openPath(p); });
ipcMain.on('clipboard:write', (_e, t) => clipboard.writeText(String(t)));
ipcMain.handle('clipboard:read', () => clipboard.readText());
ipcMain.on('notify', (_e, { title, body }) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: false });
  n.on('click', () => { if (mainWin) { mainWin.show(); mainWin.focus(); } });
  n.show();
});
ipcMain.on('window:flash', (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w && !w.isFocused()) w.flashFrame(true); });
ipcMain.on('window:title', (e, t) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.setTitle(t); });

/** Native context menu. `items`: [{id,label,accelerator?,enabled?,type?,submenu?}] -> resolves with the chosen id or null. */
ipcMain.handle('menu:popup', (e, items) => new Promise(resolve => {
  let chosen = null;
  const build = list => list.map(it => it.type === 'separator' ? { type: 'separator' } : {
    label: it.label, enabled: it.enabled !== false, accelerator: it.accelerator, registerAccelerator: false,
    type: it.checked != null ? 'checkbox' : 'normal', checked: !!it.checked,
    submenu: it.submenu ? build(it.submenu) : undefined, click: it.submenu ? undefined : () => { chosen = it.id; }
  });
  const menu = Menu.buildFromTemplate(build(items));
  menu.popup({ window: BrowserWindow.fromWebContents(e.sender), callback: () => setImmediate(() => resolve(chosen)) });
}));

// ---------------------------------------------------------------- smoke test (CI)
ipcMain.on('smoke:result', (_e, text) => {
  if (!SMOKE_FILE) return;
  fs.writeFileSync(SMOKE_FILE, text + '\n');
  setTimeout(() => app.exit(0), 200);
});

// ---------------------------------------------------------------- windows
let mainWin = null, quickWin = null, closingForReal = false, forceCloseTimer = null;
const ICON = path.join(__dirname, '..', 'build', 'icon.png');

function createMain() {
  const bounds = (lastState && lastState.windowBounds) || {};
  mainWin = new BrowserWindow({
    width: bounds.width || 1200, height: bounds.height || 780, x: bounds.x, y: bounds.y, minWidth: 640, minHeight: 400,
    title: 'Better Terminal', icon: fs.existsSync(ICON) ? ICON : undefined, show: false, autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#161618' : '#FBFBFC',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false }
  });
  mainWin.setMenuBarVisibility(false);
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin.once('ready-to-show', () => { if (bounds.maximized) mainWin.maximize(); mainWin.show(); });
  mainWin.on('focus', () => mainWin.flashFrame(false));
  // Ask the window to save terminal text and state before closing.
  mainWin.on('close', ev => {
    if (closingForReal) return;
    ev.preventDefault();
    const b = mainWin.getNormalBounds();
    mainWin.webContents.send('app:before-close', { x: b.x, y: b.y, width: b.width, height: b.height, maximized: mainWin.isMaximized() });
    // A renderer that never answers (hung) still lets the window close. Cleared when the window asks the user
    // to confirm ('wait') or the user cancels.
    clearTimeout(forceCloseTimer);
    forceCloseTimer = setTimeout(() => { if (!closingForReal) { closingForReal = true; mainWin && mainWin.destroy(); } }, 4000);
  });
  mainWin.on('closed', () => { mainWin = null; for (const id of [...ptys.keys()]) killPty(id); if (quickWin) quickWin.destroy(); app.quit(); });
  mainWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  mainWin.webContents.on('will-navigate', ev => ev.preventDefault());
  // A reload (data import) starts every shell again: stop the old ones.
  mainWin.webContents.on('did-start-loading', () => { for (const [id, p] of ptys) if (p.owner === mainWin.webContents) killPty(id); });
}
/** answer: false = close now, 'wait' = asking the user (stop the forced close), true = the user cancelled. */
ipcMain.on('app:close-ok', (_e, answer) => {
  clearTimeout(forceCloseTimer);
  forceCloseTimer = null;
  if (answer) return;
  closingForReal = true;
  if (mainWin) mainWin.destroy();
});

// Quick terminal: a small window in the bottom-right corner, toggled by a global key from any app.
let quickKey = null, quickCwd = HOME;
ipcMain.on('quick:cwd', (_e, cwd) => { if (cwd) quickCwd = cwd; });
ipcMain.handle('quick:cwd', () => quickCwd);
ipcMain.on('quick:hide', () => { if (quickWin) quickWin.hide(); });
function toggleQuick() {
  if (quickWin && quickWin.isVisible() && quickWin.isFocused()) { quickWin.hide(); return; }
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const wa = display.workArea, w = Math.round(Math.min(760, wa.width * 0.5)), h = Math.round(Math.min(440, wa.height * 0.45));
  if (!quickWin) {
    quickWin = new BrowserWindow({
      width: w, height: h, frame: false, show: false, skipTaskbar: true, alwaysOnTop: true, resizable: true,
      title: 'Quick Terminal', backgroundColor: '#131315', icon: fs.existsSync(ICON) ? ICON : undefined,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false }
    });
    quickWin.loadFile(path.join(__dirname, 'renderer', 'index.html'), { hash: 'quick' });
    quickWin.on('closed', () => { quickWin = null; });
    quickWin.once('ready-to-show', () => showQuick(wa, w, h));
    return;
  }
  showQuick(wa, w, h);
}
function showQuick(wa, w, h) {
  const margin = 16;
  quickWin.setBounds({ x: wa.x + wa.width - w - margin, y: wa.y + wa.height - h - margin, width: w, height: h });
  quickWin.show(); quickWin.focus();
  quickWin.webContents.send('quick:shown', quickCwd);
}
function applyQuickTerminalSettings() {
  const s = lastState || {};
  const want = s.quickTerminalEnabled ? State.quickTerminalAccelerator(s.quickTerminalHotkey) : null;
  if (want === quickKey) return;
  if (quickKey) { try { globalShortcut.unregister(quickKey); } catch { /* ignore */ } }
  quickKey = null;
  if (want) {
    try { if (globalShortcut.register(want, toggleQuick)) quickKey = want; else log('quick terminal key in use: ' + want); }
    catch (e) { log('bad quick terminal key: ' + e.message); }
  }
  if (!want && quickWin) quickWin.hide();
}
ipcMain.handle('quick:keyStatus', () => ({ registered: quickKey }));

// ---------------------------------------------------------------- updates (electron-updater, GitHub releases)
let updater = null, manualUpdateCheck = null, updateState = { status: 'idle' };
// .deb and .rpm are installed by the package manager, which asks for the user's password.
const PACKAGED_LINUX = process.platform === 'linux' && !process.env.APPIMAGE;
function sendUpdate(s) { updateState = Object.assign({ needsPassword: PACKAGED_LINUX }, s); if (mainWin) mainWin.webContents.send('update:state', updateState); }
function setupUpdater() {
  if (!app.isPackaged || SMOKE_FILE) { updateState = { status: 'disabled', message: 'Updates are off in development builds.' }; return; }
  // A Linux install that is neither an AppImage nor marked as deb/rpm cannot replace itself: point to the download.
  if (PACKAGED_LINUX && !fs.existsSync(path.join(process.resourcesPath, 'package-type'))) {
    manualUpdateCheck = async () => {
      sendUpdate({ status: 'checking' });
      try {
        const r = await net.fetch('https://api.github.com/repos/mohitkap12-a11y/Better-Terminal/releases/latest', { headers: { 'User-Agent': 'BetterTerminal', Accept: 'application/vnd.github+json' } });
        if (!r.ok) throw new Error('GitHub answered ' + r.status);
        const j = await r.json(), latest = String(j.tag_name || '').replace(/^v/, '');
        sendUpdate(Version.isNewer(latest, app.getVersion()) ? { status: 'available', version: latest, url: j.html_url } : { status: 'current', checkedAt: Date.now() });
      } catch (e) { sendUpdate({ status: 'error', message: String(e.message || e).split('\n')[0] }); }
    };
    setTimeout(manualUpdateCheck, 8000);
    setInterval(manualUpdateCheck, 6 * 3600 * 1000);
    return;
  }
  try {
    const eu = require('electron-updater');
    // Named explicitly for AppImage, so a stray package-type file can never send it to the package manager.
    updater = process.env.APPIMAGE ? new eu.AppImageUpdater() : eu.autoUpdater;
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = !PACKAGED_LINUX; // never a password prompt just because the app was closed
    updater.allowPrerelease = !!(lastState && lastState.updateChannel === 'beta');
    updater.on('checking-for-update', () => sendUpdate({ status: 'checking' }));
    updater.on('update-available', i => sendUpdate({ status: 'downloading', version: i.version }));
    updater.on('update-not-available', () => sendUpdate({ status: 'current', checkedAt: Date.now() }));
    updater.on('download-progress', p => sendUpdate({ status: 'downloading', version: updateState.version, percent: Math.round(p.percent) }));
    updater.on('update-downloaded', i => sendUpdate({ status: 'ready', version: i.version }));
    updater.on('error', err => { closingForReal = false; showAfterFailedInstall(); sendUpdate({ status: 'error', message: String(err && err.message || err).split('\n')[0] }); });
    setTimeout(() => updater.checkForUpdates().catch(() => {}), 8000);
    setInterval(() => updater.checkForUpdates().catch(() => {}), 6 * 3600 * 1000);
  } catch (e) { updateState = { status: 'error', message: e.message }; }
}
ipcMain.handle('update:state', () => updateState);
ipcMain.on('update:check', () => { if (manualUpdateCheck) manualUpdateCheck(); else if (updater) updater.checkForUpdates().catch(() => {}); });
// The install runs silently, so say what is happening before the app goes away. Starting the installer can block this
// process for a while (the virus scanner reads it first), so hide the windows rather than leave them frozen.
let installing = false;
function showAfterFailedInstall() {
  if (!installing) return;
  installing = false;
  if (mainWin) mainWin.show();
}
ipcMain.on('update:install', () => {
  if (!updater || installing || updateState.status !== 'ready') return;
  installing = true;
  const version = updateState.version;
  sendUpdate({ status: 'installing', version });
  if (Notification.isSupported()) new Notification({ title: 'Installing Better Terminal ' + (version || 'update'), body: 'This can take a minute. The app reopens by itself.' }).show();
  setTimeout(() => {
    for (const w of BrowserWindow.getAllWindows()) w.hide();
    closingForReal = true;
    updater.quitAndInstall(true, true); // no installer window, then reopen
  }, 1500);
});

// ---------------------------------------------------------------- lifecycle
const single = SMOKE_FILE || PROFILE_DIR ? true : app.requestSingleInstanceLock();
if (!single) app.quit();
else {
  app.on('second-instance', () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.show(); mainWin.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    lastState = loadState();
    const fromFile = readSettingsFile(lastState);
    if (fromFile.changed.length) { try { writeAtomic(P.state, JSON.stringify(lastState, null, 2)); } catch { /* ignore */ } }
    createMain();
    watchSettingsFile();
    if (fromFile.errors.length) mainWin.webContents.once('did-finish-load', () => mainWin.webContents.send('settings:file', { error: fromFile.errors.join(' ') }));
    applyQuickTerminalSettings();
    setupUpdater();
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());
}
process.on('uncaughtException', e => log('uncaught: ' + (e && e.stack || e)));
