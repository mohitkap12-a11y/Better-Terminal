// App state model (mirrors the macOS AppState field names, so data moves between the apps). UMD.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./layout'));
  else root.BTState = factory(root.BTLayout);
})(typeof self !== 'undefined' ? self : this, function (L) {
  const uuid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })).toUpperCase();

  const COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#FF375F', '#BF5AF2', '#64D2FF', '#FFD60A', '#AC8E68'];

  function newTab(cwd, title, extra) {
    return Object.assign({ id: uuid(), title: title || 'Terminal', cwd: cwd || '', shell: '', hasCustomTitle: false, shellTitle: title || 'Terminal', startupCommand: null }, extra || {});
  }
  function newWorkspace(name, cwd, index = 0) {
    const t = newTab(cwd, 'Terminal 1');
    return { id: uuid(), name: name || 'Main', symbol: 'terminal', colorHex: COLORS[index % COLORS.length], layout: L.make(1, 1), tabs: [t], activeTabID: t.id, broadcast: false, collapsed: false };
  }

  const DEFAULTS = {
    version: 2, themeMode: 'system', themeID: 'default', terminalFontSize: 13, terminalFontFamily: '',
    restoreTerminalText: true, confirmCloseRunning: true, notifyLongCommands: true, notifyAfterSeconds: 10,
    templates: [], customThemes: [], savedCommands: [], shortcuts: [], quickTerminalEnabled: false, quickTerminalHotkey: 'Control+`',
    rightClickCopies: false, shellPath: '', sidebarCollapsed: false, sidebarWidth: 232, updateChannel: 'stable',
    seenWalkthrough: false, fontLigatures: false, inlineImages: true, sshProfiles: [], sshReconnect: true, enabledPlugins: [], pluginSettings: {}
  };

  /** Tolerant load: fills defaults, drops broken pieces, guarantees one workspace with one tab. */
  function normalize(raw, home) {
    const s = Object.assign({}, DEFAULTS, raw && typeof raw === 'object' ? raw : {});
    s.workspaces = Array.isArray(s.workspaces) ? s.workspaces.filter(w => w && Array.isArray(w.tabs)) : [];
    s.workspaces = s.workspaces.map((w, i) => {
      const tabs = w.tabs.filter(t => t && t.id).map(t => Object.assign(newTab(home), t, { cwd: t.cwd || home }));
      const ws = Object.assign(newWorkspace(w.name, home, i), w, { tabs, layout: L.make((w.layout || {}).rows, (w.layout || {}).columns) });
      if (!ws.tabs.length) ws.tabs = [newTab(home, 'Terminal 1')];
      if (!ws.tabs.some(t => t.id === ws.activeTabID)) ws.activeTabID = ws.tabs[0].id;
      return ws;
    });
    if (!s.workspaces.length) s.workspaces = [newWorkspace('Main', home)];
    if (!s.workspaces.some(w => w.id === s.activeWorkspaceID)) s.activeWorkspaceID = s.workspaces[0].id;
    for (const k of ['templates', 'customThemes', 'savedCommands', 'shortcuts', 'sshProfiles', 'enabledPlugins']) if (!Array.isArray(s[k])) s[k] = [];
    s.terminalFontSize = Math.min(32, Math.max(8, Number(s.terminalFontSize) || 13));
    if (!['system', 'light', 'dark'].includes(s.themeMode)) s.themeMode = 'system';
    if (!s.pluginSettings || typeof s.pluginSettings !== 'object' || Array.isArray(s.pluginSettings)) s.pluginSettings = {};
    s.quickTerminalHotkey = quickTerminalAccelerator(s.quickTerminalHotkey);
    return s;
  }

  /** The macOS app stores its quick-terminal key as a name; Electron needs an accelerator. */
  const MAC_HOTKEYS = { ctrlGrave: 'Control+`', optionSpace: 'Alt+Space', ctrlOptionSpace: 'Control+Alt+Space', f12: 'F12' };
  const quickTerminalAccelerator = v => MAC_HOTKEYS[v] || (v && String(v).trim()) || DEFAULTS.quickTerminalHotkey;

  const findTab = (s, tabID) => {
    for (const w of s.workspaces) { const t = w.tabs.find(x => x.id === tabID); if (t) return { ws: w, tab: t }; }
    return null;
  };
  const activeWorkspace = s => s.workspaces.find(w => w.id === s.activeWorkspaceID) || s.workspaces[0];

  function addTab(ws, cwd) {
    const t = newTab(cwd || (ws.tabs.length ? ws.tabs[ws.tabs.length - 1].cwd : ''), 'Terminal ' + (ws.tabs.length + 1));
    ws.tabs.push(t); ws.activeTabID = t.id;
    return t;
  }
  function split(ws, axis) {
    let at = ws.tabs.findIndex(t => t.id === ws.activeTabID);
    if (at < 0) at = ws.tabs.length - 1;
    const t = newTab(ws.tabs[at] ? ws.tabs[at].cwd : '', 'Terminal ' + (ws.tabs.length + 1));
    ws.tabs.splice(Math.min(at + 1, ws.tabs.length), 0, t);
    ws.activeTabID = t.id;
    ws.layout = L.growing(ws.layout, ws.tabs.length, axis);
    return t;
  }
  function closeTab(ws, id) {
    const i = ws.tabs.findIndex(t => t.id === id);
    if (i < 0) return;
    ws.tabs.splice(i, 1);
    if (ws.activeTabID === id) ws.activeTabID = (ws.tabs[i] || ws.tabs[ws.tabs.length - 1] || {}).id || null;
  }
  /** Moves a workspace before `targetID` (or to the end when null). */
  function moveWorkspace(s, id, targetID) {
    if (id === targetID) return false;
    const from = s.workspaces.findIndex(w => w.id === id);
    if (from < 0) return false;
    const [w] = s.workspaces.splice(from, 1);
    const to = targetID ? s.workspaces.findIndex(x => x.id === targetID) : -1;
    if (to >= 0) s.workspaces.splice(to, 0, w); else s.workspaces.push(w);
    return true;
  }
  /** Moves a tab into a workspace, before `targetTab` (or to the end). A source left empty is removed. */
  function moveTab(s, tabID, wsID, targetTab, home) {
    const src = s.workspaces.find(w => w.tabs.some(t => t.id === tabID));
    const dst = s.workspaces.find(w => w.id === wsID);
    if (!src || !dst || tabID === targetTab) return false;
    const i = src.tabs.findIndex(t => t.id === tabID);
    const [tab] = src.tabs.splice(i, 1);
    if (src.activeTabID === tabID) src.activeTabID = (src.tabs[i] || src.tabs[src.tabs.length - 1] || {}).id || null;
    const j = targetTab ? dst.tabs.findIndex(t => t.id === targetTab) : -1;
    if (j >= 0) dst.tabs.splice(j, 0, tab); else dst.tabs.push(tab);
    dst.activeTabID = tab.id;
    // A workspace emptied by the move goes away (no leftover placeholder tab); the last workspace keeps a fresh tab.
    if (!src.tabs.length) {
      if (s.workspaces.length > 1) s.workspaces = s.workspaces.filter(w => w !== src);
      else { const t = newTab(home, 'Terminal 1'); src.tabs.push(t); src.activeTabID = t.id; }
    }
    return true;
  }
  function swapTabs(ws, a, b) {
    const i = ws.tabs.findIndex(t => t.id === a), j = ws.tabs.findIndex(t => t.id === b);
    if (i < 0 || j < 0 || i === j) return false;
    [ws.tabs[i], ws.tabs[j]] = [ws.tabs[j], ws.tabs[i]];
    return true;
  }

  function templateFrom(ws, name) {
    return { id: uuid(), name: name || ws.name, layout: L.make(ws.layout.rows, ws.layout.columns), colorHex: ws.colorHex,
      tabs: ws.tabs.map(t => ({ id: uuid(), title: t.hasCustomTitle ? t.title : '', cwd: t.cwd, command: '' })) };
  }
  function workspaceFrom(tpl, home, index) {
    const ws = newWorkspace(tpl.name, home, index);
    ws.layout = L.make(tpl.layout.rows, tpl.layout.columns);
    if (tpl.colorHex) ws.colorHex = tpl.colorHex;
    ws.tabs = (tpl.tabs.length ? tpl.tabs : [{ title: '', cwd: home, command: '' }]).map((t, i) =>
      newTab(t.cwd || home, t.title || 'Terminal ' + (i + 1), { hasCustomTitle: !!t.title, startupCommand: t.command && t.command.trim() ? t.command : null }));
    ws.activeTabID = ws.tabs[0].id;
    return ws;
  }

  const normalizedCommand = c => String(c || '').trim();
  function toggleSaved(s, command, name) {
    const c = normalizedCommand(command);
    if (!c) return false;
    const i = s.savedCommands.findIndex(x => x.command === c);
    if (i >= 0) { s.savedCommands.splice(i, 1); return false; }
    s.savedCommands.push({ id: uuid(), command: c, name: name || '', createdAt: new Date().toISOString() });
    return true;
  }

  return { uuid, DEFAULTS, quickTerminalAccelerator, COLORS, newTab, newWorkspace, normalize, findTab, activeWorkspace, addTab, split, closeTab,
    moveWorkspace, moveTab, swapTabs, templateFrom, workspaceFrom, toggleSaved };
});
