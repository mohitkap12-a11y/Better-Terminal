/* Better Terminal (Windows / Linux): window UI. Plain DOM, no framework.
   State lives in `S` (same shape as the macOS app's state.json); every change goes through commit(). */
'use strict';
const { Terminal } = window;
const FitAddon = window.FitAddon.FitAddon, SearchAddon = window.SearchAddon.SearchAddon;
const WebLinksAddon = window.WebLinksAddon.WebLinksAddon, SerializeAddon = window.SerializeAddon.SerializeAddon;
const L = window.BTLayout, TH = window.BTThemes, PR = window.BTPrompt, ST = window.BTState, TR = window.BTTracker, SSH = window.BTSsh;
const ImageAddon = window.ImageAddon && window.ImageAddon.ImageAddon;
let LigaturesAddon = null; // loaded on first use (ES module)
const icon = window.ICONS;
const QUICK = location.hash === '#quick';

let S = null;            // app state
let INFO = null;         // platform, version, home...
let systemDark = true;
let route = 'terminal';  // 'terminal' | 'settings'
let settingsSection = 'general';
let historyOpen = false;
let sidebarAnimating = false, sidebarAnimTimer = null; // see toggleSidebar()
let updateInfo = { status: 'idle' };
const terms = new Map(); // tabID -> Pane

const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const isWin = () => INFO && INFO.platform === 'win32';
const tilde = p => (p && INFO && p.startsWith(INFO.home) ? '~' + p.slice(INFO.home.length) : p || '');
const baseName = p => (p || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p;

// ==================================================================== state helpers
let saveTimer = null;
function save() {
  if (QUICK) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => window.bt.saveState(S), 250);
}
function saveNow() { if (!QUICK) { clearTimeout(saveTimer); window.bt.saveState(S); } }
function commit(opts = {}) {
  save();
  render(opts);
}
const ws = () => ST.activeWorkspace(S);
const activeTab = () => { const w = ws(); return w.tabs.find(t => t.id === w.activeTabID) || w.tabs[0]; };
const activePane = () => (QUICK ? quickPane : terms.get(activeTab().id));

function currentTheme() {
  const custom = S.customThemes.map(TH.fromCustom);
  return TH.all.concat(custom).find(t => t.id === S.themeID) || TH.all[0];
}
function mode() {
  const t = currentTheme();
  if (t.custom) return t.isDark ? 'dark' : 'light';
  return S.themeMode === 'system' ? (systemDark ? 'dark' : 'light') : S.themeMode;
}
function fontFamily() {
  const fallback = isWin() ? '"Cascadia Mono", "Cascadia Code", Consolas, "Courier New", monospace'
    : '"JetBrains Mono", "DejaVu Sans Mono", "Ubuntu Mono", "Liberation Mono", "Noto Sans Mono", monospace';
  const f = (S.terminalFontFamily || '').trim();
  return f ? `"${f.replace(/"/g, '')}", ${fallback}` : fallback;
}
function applyTheme() {
  const t = currentTheme(), m = mode(), r = document.documentElement.style;
  r.setProperty('--ground', t.ground[m]); r.setProperty('--sidebar', t.sidebar[m]); r.setProperty('--accent', t.accent[m]);
  r.setProperty('--term-bg', t.termBg[m]); r.setProperty('--text', m === 'dark' ? '#ECECEE' : '#1D1D1F');
  r.setProperty('--mono', fontFamily());
  r.setProperty('--sidebar-w', (S.sidebarWidth || 232) + 'px');
  document.body.classList.toggle('light', m === 'light');
  const xt = TH.xtermTheme(t, m);
  for (const p of allPanes()) {
    p.term.options.theme = xt;
    p.term.options.fontFamily = fontFamily();
    p.term.options.fontSize = S.terminalFontSize;
    p.applyFeatures();
    p.fitSoon();
  }
}
function allPanes() { return QUICK ? (quickPane ? [quickPane] : []) : [...terms.values()]; }

// ==================================================================== terminal panes
class Pane {
  constructor(tab, opts = {}) {
    this.tab = tab;
    this.id = tab.id;
    this.tracker = new TR.CommandTracker(tab.cwd);
    this.history = [];
    this.running = false;
    this.failed = false;
    this.exited = false;
    this.spawned = false;
    this.opened = false;
    this.kind = 'other';
    this.blocks = [];        // finished and running commands: { start, end, command, exit, deco }
    this.lastOutput = null;
    this.quick = !!opts.quick;
    this.term = new Terminal({
      fontFamily: fontFamily(), fontSize: S.terminalFontSize, lineHeight: 1.12, cursorBlink: true, allowProposedApi: true,
      scrollback: 10000, theme: TH.xtermTheme(currentTheme(), mode()), macOptionIsMeta: true, rightClickSelectsWord: false,
      windowsPty: isWin() ? { backend: 'conpty' } : undefined, drawBoldTextInBrightColors: false
    });
    this.fit = new FitAddon(); this.search = new SearchAddon(); this.serialize = new SerializeAddon();
    this.term.loadAddon(this.fit); this.term.loadAddon(this.search); this.term.loadAddon(this.serialize);
    this.hoverLink = null;
    this.term.loadAddon(new WebLinksAddon((ev, uri) => window.bt.openExternal(uri), {
      hover: (_e, uri) => { this.hoverLink = uri; }, leave: () => { this.hoverLink = null; }
    }));
    this.term.onData(d => this.input(d));
    this.term.onTitleChange(t => this.shellTitle(t));
    this.term.attachCustomKeyEventHandler(e => keyFromTerminal(e, this));
    this.search.onDidChangeResults && this.search.onDidChangeResults(r => this.findCount && (this.findCount.textContent = r.resultCount ? `${r.resultIndex + 1} of ${r.resultCount}` : 'No results'));
    this.imageAddon = null; this.ligAddon = null;
    this.buildDom();
  }

  /** Inline images and font ligatures follow the settings; loaded or removed without a restart. */
  async applyFeatures() {
    const t = this.term;
    if (S.inlineImages && ImageAddon && !this.imageAddon && this.opened) {
      try { this.imageAddon = new ImageAddon({ sixelSupport: true, iipSupport: true, pixelLimit: 16777216, storageLimit: 64 }); t.loadAddon(this.imageAddon); } catch (e) { this.imageAddon = null; }
    } else if (!S.inlineImages && this.imageAddon) { try { this.imageAddon.dispose(); } catch { /* ignore */ } this.imageAddon = null; }
    if (S.fontLigatures && !this.ligAddon && this.opened) {
      try {
        if (!LigaturesAddon) LigaturesAddon = (await import('../../node_modules/@xterm/addon-ligatures/lib/addon-ligatures.mjs')).LigaturesAddon;
        if (S.fontLigatures && !this.ligAddon) { this.ligAddon = new LigaturesAddon(); t.loadAddon(this.ligAddon); }
      } catch (e) { this.ligAddon = null; if (!this.ligWarned) { this.ligWarned = true; toast('Ligatures need a font with ligatures installed (Fira Code, JetBrains Mono…)'); } }
    } else if (!S.fontLigatures && this.ligAddon) { try { this.ligAddon.dispose(); } catch { /* ignore */ } this.ligAddon = null; }
  }

  buildDom() {
    this.el = h('div', { class: 'pane', 'data-id': this.id });
    this.cwdEl = h('span', { class: 'cwd' });
    this.statusEl = h('span');
    const grip = h('span', { class: 'grip', title: 'Drag onto another pane to swap', html: icon('grip', 13) });
    const histBtn = h('button', { class: 'icon-btn', title: 'Command history (Ctrl+Shift+H)', html: icon('clock', 13), onclick: e => { e.stopPropagation(); focusTab(this.id); toggleHistory(); } });
    const kids = [grip, this.statusEl, this.cwdEl];
    if (this.quick) kids.push(h('button', { class: 'icon-btn', title: 'Hide (Esc)', html: icon('x', 13), onclick: () => window.bt.quickHide() }));
    else kids.push(histBtn);
    this.header = h('div', { class: 'pane-h', draggable: this.quick ? null : 'true' }, ...kids);
    this.body = h('div', { class: 'pane-body' });
    this.el.append(this.header, this.body);
    this.el.addEventListener('mousedown', () => { if (!this.quick) focusTab(this.id, { keepTerminalFocus: true }); });
    this.el.addEventListener('contextmenu', e => { e.preventDefault(); this.contextMenu(); });
    this.el.addEventListener('auxclick', e => { if (e.button === 1 && !isWin() && !this.quick) { /* Linux: middle-click pastes primary selection; xterm handles it */ } });
    if (!this.quick) {
      this.header.addEventListener('dragstart', e => { e.dataTransfer.setData('bt/pane', this.id); e.dataTransfer.effectAllowed = 'move'; });
      this.el.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('bt/pane')) { e.preventDefault(); this.el.classList.add('drop-target'); } });
      this.el.addEventListener('dragleave', () => this.el.classList.remove('drop-target'));
      this.el.addEventListener('drop', e => {
        this.el.classList.remove('drop-target');
        const from = e.dataTransfer.getData('bt/pane');
        if (from && from !== this.id) { e.preventDefault(); if (ST.swapTabs(ws(), from, this.id)) commit(); }
      });
      // Drop files: type their paths, quoted.
      this.body.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
      this.body.addEventListener('drop', e => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        const paths = [...e.dataTransfer.files].map(f => window.bt.pathForFile(f)).filter(Boolean).map(quotePath);
        this.write(paths.join(' ') + ' ');
      });
    }
    new ResizeObserver(() => this.fitSoon()).observe(this.body);
    this.updateHeader();
  }

  /** Called once the pane is in the document: xterm needs a measurable element. */
  open() {
    if (this.opened) return;
    this.opened = true;
    this.term.open(this.body);
    this.applyFeatures();
    this.fitSoon();
  }
  fitSoon() {
    // While the sidebar animates, #main changes width every frame. Refitting xterm and resizing
    // the pty per frame is cheap on macOS but makes ConPTY on Windows repaint constantly and the
    // animation stutter; endSidebarAnim() fits every pane once when the transition ends.
    if (!this.opened || sidebarAnimating) return;
    cancelAnimationFrame(this.fitRaf);
    this.fitRaf = requestAnimationFrame(() => {
      if (!this.body.isConnected || this.el.parentNode === document.getElementById('park') || this.body.clientWidth < 20 || this.body.clientHeight < 20) return;
      try { this.fit.fit(); } catch { return; }
      if (!this.spawned || (this.term.cols === this.ptyCols && this.term.rows === this.ptyRows)) return;
      // Coalesce pty resizes (window drags fire many): each one makes ConPTY redraw the screen.
      clearTimeout(this.ptyResizeTimer);
      this.ptyResizeTimer = setTimeout(() => {
        if (!this.spawned) return;
        this.ptyCols = this.term.cols; this.ptyRows = this.term.rows;
        window.bt.resize(this.id, this.term.cols, this.term.rows);
      }, 50);
    });
  }

  async start({ restore = true } = {}) {
    if (restore && S.restoreTerminalText && !this.quick) {
      const snap = await window.bt.snapLoad(this.id);
      if (snap) this.term.write(snap.replace(/\n/g, '\r\n').replace(/\r\r\n/g, '\r\n') + '\r\n\x1b[2m── restored ──\x1b[0m\r\n');
    }
    this.history = this.quick ? [] : await window.bt.historyRead(this.id);
    const cols = this.term.cols || 80, rows = this.term.rows || 24;
    const r = await window.bt.spawn({ id: this.id, cwd: this.tab.cwd, cols, rows });
    this.ptyCols = cols; this.ptyRows = rows;
    if (!r.ok) { this.term.write(`\r\n\x1b[31m${r.error}\x1b[0m\r\n`); this.exited = true; this.showExited(); return; }
    this.spawned = true; this.exited = false; this.kind = r.kind;
    this.fitSoon();
    let startup = this.tab.startupCommand;
    if (startup) { this.tab.startupCommand = null; save(); }
    else if (restore && S.sshReconnect && this.tab.sshProfileID) startup = sshCommandFor(this.tab.sshProfileID); // back to the same host after a relaunch
    if (startup) setTimeout(() => this.run(startup), 700);
  }
  restart() {
    if (this.exitedEl) { this.exitedEl.remove(); this.exitedEl = null; }
    this.term.write('\r\n');
    this.start({ restore: false });
  }
  showExited(code) {
    if (this.exitedEl) return;
    this.exitedEl = h('div', { class: 'exited' }, h('span', { class: 'muted' }, code != null ? `Shell exited (${code})` : 'Shell stopped'),
      h('button', { class: 'btn small primary', onclick: () => this.restart() }, 'Restart'),
      !this.quick && h('button', { class: 'btn small', onclick: () => closeTab(this.id, true) }, 'Close'));
    this.body.append(this.exitedEl);
  }

  input(data) {
    if (!this.spawned) return;
    const w = !this.quick && wsOf(this.id);
    if (w && w.broadcast) { for (const t of w.tabs) { const p = terms.get(t.id); if (p && p.spawned) window.bt.write(p.id, data); } }
    else window.bt.write(this.id, data);
  }
  write(text) { if (this.spawned) window.bt.write(this.id, text); }
  get clearsLine() { return this.kind !== 'other' || !isWin(); }
  insert(text) { this.write(PR.insertPayload(text, this.term.modes.bracketedPasteMode, this.clearsLine)); this.term.focus(); }
  run(text) { this.write(PR.runPayload(text, this.term.modes.bracketedPasteMode, this.clearsLine)); this.term.focus(); }
  paste(text) { if (text) this.term.paste(text); }

  shellTitle(t) {
    if (this.quick) return;
    this.tab.shellTitle = t;
    if (!this.tab.hasCustomTitle && t && t !== this.tab.title) { this.tab.title = t.length > 60 ? t.slice(0, 60) + '…' : t; renderSoon(); save(); }
  }
  onShellEvent(ev) {
    if (ev.type === 'start') {
      this.tracker.started(ev.command);
      this.running = this.tracker.isRunning;
      this.cmdStartLine = this.lineNow();
      this.beginBlock(ev.command);
      renderSoon();
    } else if (ev.type === 'finish') {
      const entry = this.tracker.finished(ev.exit);
      this.running = false;
      this.finishBlock(ev.exit);
      if (entry) {
        this.failed = entry.exitCode != null && entry.exitCode !== 0;
        this.history.push(entry);
        if (!this.quick) window.bt.historyAppend(this.id, entry);
        this.pendingOutput = { start: this.cmdStartLine };
        this.maybeNotify(entry);
        if (historyOpen && activePane() === this) renderHistory();
        if (window.__smoke) window.__smoke.onEntry(entry);
      }
      renderSoon();
    } else if (ev.type === 'cwd') {
      this.closeBlock();
      const now = this.lineNow();
      if (this.pendingOutput && this.pendingOutput.start != null) {
        this.lastOutput = this.textBetween(this.pendingOutput.start + 1, now - 1);
        this.pendingOutput = null;
      }
      this.tracker.cwd = ev.cwd;
      if (this.tab.cwd !== ev.cwd) {
        this.tab.cwd = ev.cwd; save(); this.updateHeader(); renderSoon(); refreshBranches();
        if (!this.quick && activePane() === this) window.bt.quickCwd(ev.cwd);
      }
    }
  }
  // ---- command blocks: a marker on each command's line, a coloured bar in the margin, jump and select helpers.
  beginBlock(command) {
    if (this.quick || this.term.buffer.active.type === 'alternate') return;
    // The shell reports the command once Enter was pressed, so the cursor is already on the line below the command.
    const buf = this.term.buffer.active, cur = buf.getLine(buf.baseY + buf.cursorY);
    const below = cur && !cur.translateToString(true).trim() && buf.baseY + buf.cursorY > 0;
    const start = this.term.registerMarker(below ? -1 : 0);
    if (!start) return;
    this.blocks.push({ start, end: null, command, exit: null, deco: null });
    if (this.blocks.length > 300) { const b = this.blocks.shift(); this.disposeBlock(b); }
  }
  finishBlock(exit) {
    const b = this.blocks[this.blocks.length - 1];
    if (!b || b.exit !== null || b.end) return;
    b.exit = exit == null ? 0 : exit;
    b.pendingEnd = true;
  }
  /** Called when the next prompt is about to show: the output ends on the line above the cursor. */
  closeBlock() {
    const b = this.blocks[this.blocks.length - 1];
    if (!b || !b.pendingEnd) return;
    b.pendingEnd = false;
    b.end = this.term.registerMarker(-1);
    try {
      b.deco = this.term.registerDecoration({ marker: b.start, x: 0, width: 1, height: Math.max(1, (b.end ? b.end.line : b.start.line) - b.start.line + 1) });
      if (b.deco) b.deco.onRender(el => {
        el.classList.add('block-bar', b.exit ? 'bad' : 'ok');
        el.title = (b.exit ? `Failed (exit ${b.exit}) · ` : '') + 'click for actions';
        el.onclick = ev => { ev.stopPropagation(); this.blockMenu(b); };
      });
    } catch { /* decorations unavailable */ }
  }
  disposeBlock(b) { try { if (b.deco) b.deco.dispose(); if (b.start) b.start.dispose(); if (b.end) b.end.dispose(); } catch { /* ignore */ } }
  liveBlocks() { return this.blocks.filter(b => b.start && !b.start.isDisposed && b.start.line >= 0); }
  outputOf(b) {
    const end = b.end && !b.end.isDisposed ? b.end.line : this.lineNow();
    return this.textBetween(b.start.line + 1, end);
  }
  /** Scrolls to the previous (-1) or next (+1) command. */
  jumpBlock(dir) {
    const top = this.term.buffer.active.viewportY, bs = this.liveBlocks();
    const target = dir < 0 ? [...bs].reverse().find(b => b.start.line < top) : bs.find(b => b.start.line > top);
    if (!target) { toast(dir < 0 ? 'No earlier command' : 'No later command'); return; }
    this.term.scrollToLine(Math.max(0, target.start.line - 1));
    this.flashBlock(target);
  }
  flashBlock(b) { if (b.deco && b.deco.element) { b.deco.element.classList.remove('flash'); void b.deco.element.offsetWidth; b.deco.element.classList.add('flash'); } }
  /** The command whose output is on screen at the top of the viewport (or the last one). */
  currentBlock() {
    const top = this.term.buffer.active.viewportY, bs = this.liveBlocks();
    return [...bs].reverse().find(b => b.start.line <= top + 1) || bs[bs.length - 1] || null;
  }
  selectOutput(b) {
    b = b || this.liveBlocks().filter(x => x.end).pop();
    if (!b || !b.end) { toast(this.kind === 'other' ? 'Needs shell integration (PowerShell, bash, zsh or fish)' : 'No finished command yet'); return; }
    const a = b.start.line + 1, z = b.end.line;
    if (z < a) { toast('That command printed nothing'); return; }
    this.term.selectLines(a, z);
  }
  async blockMenu(b) {
    const out = this.outputOf(b);
    const c = await window.bt.menu([
      { id: 'out', label: 'Copy output', enabled: !!out }, { id: 'cmd', label: 'Copy command' }, { id: 'sel', label: 'Select output', enabled: !!out },
      { type: 'separator' }, { id: 'again', label: 'Run again' }, { id: 'save', label: 'Save command' }]);
    if (c === 'out') { window.bt.copy(out); toast('Copied the output'); }
    else if (c === 'cmd') window.bt.copy(b.command);
    else if (c === 'sel') this.selectOutput(b);
    else if (c === 'again') this.run(b.command);
    else if (c === 'save') { toast(ST.toggleSaved(S, b.command) ? 'Saved' : 'Removed'); save(); }
    this.term.focus();
  }

  lineNow() { const b = this.term.buffer.active; return b.baseY + b.cursorY; }
  textBetween(a, b) {
    const buf = this.term.buffer.active, out = [];
    for (let i = Math.max(0, a); i <= b; i++) { const l = buf.getLine(i); if (l) out.push(l.translateToString(true)); }
    const text = out.join('\n').replace(/\s+$/, '');
    return text || null;
  }
  maybeNotify(e) {
    if (!S.notifyLongCommands || e.duration < (S.notifyAfterSeconds || 10)) return;
    const visible = document.hasFocus() && (QUICK || ws().tabs.some(t => t.id === this.id));
    if (visible && route === 'terminal') return;
    const ok = !(e.exitCode != null && e.exitCode !== 0);
    window.bt.notify({ title: ok ? 'Command finished' : `Command failed (${e.exitCode})`, body: `${e.command}\n${this.tab.title} · ${formatDuration(e.duration)}` });
    window.bt.flash();
  }
  updateHeader() {
    this.cwdEl.textContent = tilde(this.tab.cwd) || 'Terminal';
    this.cwdEl.title = this.tab.cwd || '';
    this.statusEl.innerHTML = this.running ? '<span class="spin"></span>' : (this.failed ? '<span class="fail" title="Last command failed"></span>' : '');
  }
  copyLastOutput() {
    if (this.lastOutput) { window.bt.copy(this.lastOutput); toast('Copied the last command’s output'); }
    else toast(this.kind === 'other' ? 'Needs shell integration (PowerShell, bash, zsh or fish)' : 'No output from the last command');
  }
  async contextMenu() {
    if (S.rightClickCopies && this.term.hasSelection()) { window.bt.copy(this.term.getSelection()); this.term.clearSelection(); toast('Copied'); return; }
    const link = this.hoverLink;
    const items = [
      { id: 'copy', label: 'Copy', accelerator: 'Ctrl+Shift+C', enabled: this.term.hasSelection() },
      { id: 'paste', label: 'Paste', accelerator: 'Ctrl+Shift+V' },
      link && { id: 'link', label: 'Open link' },
      link && { id: 'copylink', label: 'Copy link' },
      { type: 'separator' },
      { id: 'output', label: 'Copy last command output', accelerator: 'Ctrl+Shift+O', enabled: !!this.lastOutput },
      { id: 'find', label: 'Find…', accelerator: 'Ctrl+Shift+F' },
      { id: 'select', label: 'Select all' },
      { id: 'clear', label: 'Clear' },
      !this.quick && { type: 'separator' },
      !this.quick && { id: 'right', label: 'Split right', accelerator: 'Ctrl+Shift+D' },
      !this.quick && { id: 'down', label: 'Split down', accelerator: 'Ctrl+Shift+E' },
      !this.quick && { id: 'history', label: 'Command history', accelerator: 'Ctrl+Shift+H' },
      !this.quick && { type: 'separator' },
      !this.quick && { id: 'close', label: 'Close', accelerator: 'Ctrl+Shift+W' }
    ].filter(Boolean);
    const c = await window.bt.menu(items);
    if (c === 'copy') copySelection(this);
    else if (c === 'paste') this.paste(await window.bt.paste());
    else if (c === 'link') window.bt.openExternal(link);
    else if (c === 'copylink') window.bt.copy(link);
    else if (c === 'output') this.copyLastOutput();
    else if (c === 'find') openFind(this);
    else if (c === 'select') this.term.selectAll();
    else if (c === 'clear') this.term.clear();
    else if (c === 'right' || c === 'down') { focusTab(this.id); split(c); }
    else if (c === 'history') { focusTab(this.id); toggleHistory(); }
    else if (c === 'close') closeTab(this.id);
    if (c !== 'find') this.term.focus();
  }
  snapshot() {
    try { return this.serialize.serialize({ scrollback: 2000, excludeAltBuffer: true, excludeModes: true }); } catch { return null; }
  }
  dispose() {
    window.bt.kill(this.id);
    try { this.term.dispose(); } catch { /* ignore */ }
    this.el.remove();
  }
}

function quotePath(p) {
  if (isWin()) return /[\s&()^;,]/.test(p) ? `"${p}"` : p;
  return /^[\w@%+=:,./-]+$/.test(p) ? p : `'${p.replace(/'/g, `'\\''`)}'`;
}
// ---- SSH profiles
const sshProfile = id => (S.sshProfiles || []).find(p => p.id === id);
function sshCommandFor(id) { const p = sshProfile(id); return p ? SSH.command(p, isWin()) : null; }
/** Opens a profile in a new tab of the current workspace. */
function openSsh(profile) {
  const cmd = SSH.command(profile, isWin());
  if (!cmd) { toast('That profile has an invalid host, user or port'); return; }
  const w = ws();
  const t = ST.addTab(w, profile.cwd || (activeTab() && activeTab().cwd) || INFO.home);
  t.title = profile.name || profile.host; t.hasCustomTitle = true; t.startupCommand = cmd; t.sshProfileID = profile.id || null;
  route = 'terminal';
  commit(); focusTab(t.id);
}
function wsOf(tabID) { const f = ST.findTab(S, tabID); return f && f.ws; }
function paneFor(tab) {
  let p = terms.get(tab.id);
  if (!p) { p = new Pane(tab); terms.set(tab.id, p); $('#park').append(p.el); p.open(); p.start(); }
  p.tab = tab;
  return p;
}
function formatDuration(s) {
  if (s == null) return '';
  if (s < 1) return Math.round(s * 1000) + ' ms';
  if (s < 60) return s.toFixed(s < 10 ? 1 : 0) + ' s';
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${Math.round(s % 60)} s` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function ago(iso) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return new Date(iso).toLocaleDateString();
}

// ==================================================================== rendering
let renderQueued = false;
setInterval(refreshBranches, 2000);
window.addEventListener('focus', refreshBranches);
function renderSoon() { if (!renderQueued) { renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render({ light: true }); }); } }
function render(opts = {}) {
  if (QUICK) { if (quickPane) quickPane.updateHeader(); return; }
  renderSidebar();
  renderTabbar();
  if (!opts.light) renderGrid(); else for (const p of terms.values()) p.updateHeader();
  $('#settings').hidden = route !== 'settings';
  $('#content').style.display = route === 'settings' ? 'none' : '';
  $('#history').hidden = !historyOpen || route !== 'terminal';
  if (!opts.light && route === 'settings') renderSettings();
  if (!opts.light && historyOpen) renderHistory();
  const t = activeTab();
  window.bt.setTitle(`${t ? t.title : ''} — ${ws().name} — Better Terminal`);
}

let sidebarPeek = false, peekTimer = null;
function setPeek(on) {
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => { if (sidebarPeek !== on && (on ? S.sidebarCollapsed : true)) { sidebarPeek = on; renderSidebar(); } }, on ? 150 : 250);
}
{
  const sbEl = document.getElementById('sidebar');
  sbEl.addEventListener('mouseenter', () => setPeek(true));
  sbEl.addEventListener('mouseleave', () => setPeek(false));
  sbEl.addEventListener('dragenter', () => setPeek(true));
  sbEl.addEventListener('dragleave', e => { if (!sbEl.contains(e.relatedTarget)) setPeek(false); });
  sbEl.addEventListener('drop', () => setPeek(false));
}
function renderSidebar() {
  const sb = $('#sidebar');
  const rail = !!S.sidebarCollapsed && !sidebarPeek;
  $('#sidebar-slot').classList.toggle('slot-rail', !!S.sidebarCollapsed);
  sb.classList.toggle('rail', rail);
  sb.classList.toggle('peek', !!S.sidebarCollapsed && sidebarPeek);
  sb.innerHTML = '';
  sb.append(
    h('div', { class: 'brand' }, h('img', { src: '../../build/icon.png', alt: '' }),
      h('div', { class: 'brand-text' }, h('b', null, 'Better Terminal'), h('small', null, 'Workspaces & terminals'))),
    h('button', { class: 'collapse-btn', title: 'Toggle sidebar (Ctrl+Shift+S)', html: icon('chevronLeft', 13), onclick: toggleSidebar }),
    h('div', { class: 'section-h' }, h('span', null, 'Workspaces')));
  const list = h('div', { class: 'ws-scroll' });
  S.workspaces.forEach((w, i) => list.append(workspaceRow(w, i)));
  const newBtn = h('button', { class: 'new-ws', title: 'New workspace (Ctrl+Shift+N)', html: icon('plus', 15) + '<span>New Workspace</span>', onclick: () => addWorkspace() });
  newBtn.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('bt/tab')) { e.preventDefault(); newBtn.classList.add('drop-target'); } });
  newBtn.addEventListener('dragleave', () => newBtn.classList.remove('drop-target'));
  newBtn.addEventListener('drop', e => {
    const id = e.dataTransfer.getData('bt/tab'); if (!id) return;
    e.preventDefault();
    const w = addWorkspace(null, { empty: true });
    ST.moveTab(S, id, w.id, null, INFO.home);
    S.activeWorkspaceID = w.id;
    commit(); focusTab(id);
  });
  list.append(newBtn);
  sb.append(list);
  const running = [...terms.values()].filter(p => p.running).length;
  sb.append(h('div', { class: 'side-foot' },
    h('button', { class: 'side-btn', title: 'Search (Ctrl+Shift+K)', html: icon('search', 15) + '<span>Search</span><kbd>Ctrl+Shift+K</kbd>', onclick: () => openPalette() }),
    h('button', { class: 'side-btn', title: 'Keyboard shortcuts (F1)', html: icon('keyboard', 15) + '<span>Shortcuts</span><kbd>F1</kbd>', onclick: openShortcuts }),
    h('button', { class: 'side-btn' + (route === 'settings' ? ' on' : ''), title: 'Settings (Ctrl+,)', html: icon('gear', 15) + '<span>Settings</span><kbd>Ctrl+,</kbd>', onclick: () => { route = route === 'settings' ? 'terminal' : 'settings'; commit(); } }),
    h('div', { class: 'foot-line' }, h('span', { class: 'dot' + (running ? ' busy' : '') }),
      h('span', { class: 'foot-text' }, h('span', null, 'v' + INFO.version), h('span', null, running ? `${running} running` : 'idle')))));
}

function workspaceRow(w, i) {
  const active = w.id === S.activeWorkspaceID;
  const el = h('div', { class: 'ws' + (active ? ' active' : '') + (w.collapsed ? ' folded' : '') });
  const row = h('div', { class: 'ws-row', draggable: 'true', title: S.sidebarCollapsed && !sidebarPeek ? w.name : null },
    h('span', { class: 'ws-badge', style: `background:${w.colorHex}` }, (w.name.trim()[0] || 'W').toUpperCase()),
    h('span', { class: 'ws-name' }, w.name),
    w.broadcast && h('span', { class: 'ws-bc', title: 'Broadcasting input', html: icon('broadcast', 13) }),
    i < 9 && h('span', { class: 'ws-key' }, `Ctrl+Shift+${i + 1}`),
    h('button', { class: 'ws-chev', title: w.collapsed ? 'Show tabs' : 'Hide tabs', html: icon('chevronDown', 13), onclick: e => { e.stopPropagation(); w.collapsed = !w.collapsed; commit({ light: true }); } }));
  row.addEventListener('click', () => switchWorkspace(w.id));
  row.addEventListener('dblclick', () => renameWorkspace(w));
  row.addEventListener('contextmenu', e => { e.preventDefault(); workspaceMenu(w); });
  row.addEventListener('dragstart', e => { e.dataTransfer.setData('bt/ws', w.id); e.dataTransfer.effectAllowed = 'move'; });
  row.addEventListener('dragover', e => {
    const t = e.dataTransfer.types;
    if (t.includes('bt/ws')) { e.preventDefault(); el.classList.add('drop-before'); }
    else if (t.includes('bt/tab')) { e.preventDefault(); el.classList.add('drop-target'); }
  });
  row.addEventListener('dragleave', () => el.classList.remove('drop-before', 'drop-target'));
  row.addEventListener('drop', e => {
    el.classList.remove('drop-before', 'drop-target');
    const wid = e.dataTransfer.getData('bt/ws'), tid = e.dataTransfer.getData('bt/tab');
    if (wid) { e.preventDefault(); if (ST.moveWorkspace(S, wid, w.id)) commit(); }
    else if (tid) { e.preventDefault(); if (ST.moveTab(S, tid, w.id, null, INFO.home)) { S.activeWorkspaceID = w.id; commit(); } }
  });
  el.append(row);
  if (!w.collapsed && (!S.sidebarCollapsed || sidebarPeek)) {
    const tl = h('div', { class: 'tabs-list' });
    for (const t of w.tabs) tl.append(tabRow(w, t));
    el.append(tl);
  }
  return el;
}
function statusMark(id) {
  const p = terms.get(id);
  if (p && p.running) return h('span', { class: 'spin' });
  if (p && p.failed) return h('span', { class: 'fail', title: 'Last command failed' });
  return h('span', { html: icon('terminal', 13) });
}
function tabRow(w, t) {
  const active = w.id === S.activeWorkspaceID && t.id === w.activeTabID;
  const r = h('div', { class: 'tab-row' + (active ? ' active' : ''), draggable: 'true', title: t.cwd }, statusMark(t.id), h('span', { class: 't' }, t.title));
  r.addEventListener('click', () => { S.activeWorkspaceID = w.id; focusTab(t.id); });
  r.addEventListener('auxclick', e => { if (e.button === 1) closeTab(t.id); });
  r.addEventListener('dblclick', () => { S.activeWorkspaceID = w.id; commit(); renameTab(t); });
  r.addEventListener('contextmenu', e => { e.preventDefault(); tabMenu(t); });
  dragTab(r, w, t);
  return r;
}
function dragTab(el, w, t) {
  el.addEventListener('dragstart', e => { e.dataTransfer.setData('bt/tab', t.id); e.dataTransfer.effectAllowed = 'move'; });
  el.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('bt/tab')) { e.preventDefault(); e.stopPropagation(); el.classList.add('drop-before'); } });
  el.addEventListener('dragleave', () => el.classList.remove('drop-before'));
  el.addEventListener('drop', e => {
    el.classList.remove('drop-before');
    const id = e.dataTransfer.getData('bt/tab');
    if (!id || id === t.id) return;
    e.preventDefault(); e.stopPropagation();
    if (ST.moveTab(S, id, w.id, t.id, INFO.home)) { S.activeWorkspaceID = w.id; commit(); }
  });
}

// Git branch per tab (null = not a repo). Re-read on a timer so `git checkout` shows up without touching the tab.
const branches = new Map();
let branchBusy = false;
async function refreshBranches() {
  if (branchBusy) return;
  branchBusy = true;
  try {
    let changed = false;
    const live = new Set();
    for (const w of S.workspaces) for (const t of w.tabs) {
      live.add(t.id);
      // Shells without integration (cmd, WSL...) never report `cd`, so t.cwd may be stale: show nothing rather than a wrong branch.
      const pane = terms.get(t.id);
      const b = pane && pane.spawned && pane.kind === 'other' ? null : ((await window.bt.gitBranch(t.cwd)) || null);
      if (branches.get(t.id) !== b) { branches.set(t.id, b); changed = true; }
    }
    for (const id of [...branches.keys()]) if (!live.has(id)) { branches.delete(id); changed = true; }
    if (changed) renderTabbar();
  } catch { /* ignore */ } finally { branchBusy = false; }
}

function renderTabbar() {
  const bar = $('#tabbar'), w = ws();
  bar.innerHTML = '';
  const tabs = h('div', { class: 'tabs' });
  for (const t of w.tabs) {
    const el = h('div', { class: 'tab' + (t.id === w.activeTabID ? ' active' : ''), draggable: 'true', title: t.cwd },
      statusMark(t.id), h('span', { class: 't' }, t.title),
      branches.get(t.id) && h('span', { class: 'branch', title: 'Git branch: ' + branches.get(t.id) }, h('i', { html: icon('branch', 11) }), h('span', {}, branches.get(t.id))),
      h('button', { class: 'close', title: 'Close tab (Ctrl+Shift+W)', html: icon('x', 12), onclick: e => { e.stopPropagation(); closeTab(t.id); } }));
    el.addEventListener('click', () => focusTab(t.id));
    el.addEventListener('auxclick', e => { if (e.button === 1) closeTab(t.id); });
    el.addEventListener('dblclick', () => renameTab(t));
    el.addEventListener('contextmenu', e => { e.preventDefault(); tabMenu(t); });
    dragTab(el, w, t);
    tabs.append(el);
  }
  bar.append(tabs,
    h('button', { class: 'icon-btn', title: 'New tab (Ctrl+Shift+T)', html: icon('plus', 15), onclick: () => newTab() }),
    h('button', { class: 'icon-btn' + (w.broadcast ? ' on' : ''), title: 'Broadcast typing to every pane (Ctrl+Shift+B)', html: icon('broadcast', 15), onclick: toggleBroadcast }),
    h('button', { class: 'icon-btn' + (historyOpen ? ' on' : ''), title: 'Command history (Ctrl+Shift+H)', html: icon('clock', 15), onclick: toggleHistory }),
    h('button', { class: 'icon-btn', id: 'layout-btn', title: 'Pane layout (Ctrl+Shift+L)', html: icon('grid', 14) + `<span>${L.label(w.layout)}</span>`, onclick: e => openLayoutPicker(e.currentTarget) }));
}

let gridKey = '';
function renderGrid() {
  const grid = $('#grid'), w = ws();
  const n = w.tabs.length;
  const lay = L.effective(w.layout, n), rows = L.rowsNeeded(lay, n);
  const key = `${w.id}|${lay.rows}x${lay.columns}|${w.tabs.map(t => t.id).join(',')}`;
  if (key !== gridKey) {
    gridKey = key;
    grid.style.gridTemplateColumns = `repeat(${lay.columns}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    // Park panes of other workspaces (their shells keep running).
    const keep = new Set(w.tabs.map(t => t.id));
    for (const [id, p] of terms) if (!keep.has(id) && p.el.parentNode === grid) $('#park').append(p.el);
    [...grid.querySelectorAll('.empty-pane')].forEach(e => e.remove());
    w.tabs.forEach(t => grid.append(paneFor(t).el)); // append re-orders existing nodes
    for (let i = n; i < rows * lay.columns; i++) {
      grid.append(h('div', { class: 'empty-pane' }, h('div', null, h('span', { class: 'faint', html: icon('plus', 22) }), h('span', null, 'Empty pane'),
        h('button', { class: 'btn small', onclick: () => newTab() }, 'New Tab'))));
    }
  }
  for (const t of w.tabs) {
    const p = paneFor(t);
    p.el.classList.toggle('focused', t.id === w.activeTabID && n > 1);
    p.updateHeader();
    p.fitSoon();
  }
}

// ==================================================================== actions
function focusTab(id, { keepTerminalFocus = false, pulse = false } = {}) {
  const w = wsOf(id);
  if (!w) return;
  const changed = w.activeTabID !== id || S.activeWorkspaceID !== w.id;
  S.activeWorkspaceID = w.id; w.activeTabID = id;
  const p = terms.get(id);
  if (p && p.failed) p.failed = false;
  if (route !== 'terminal') route = 'terminal';
  commit({ light: !changed });
  if (p) {
    if (!keepTerminalFocus) setTimeout(() => p.term.focus(), 0);
    if (pulse) { p.el.classList.remove('pulse'); void p.el.offsetWidth; p.el.classList.add('pulse'); }
    if (p.tab.cwd) window.bt.quickCwd(p.tab.cwd);
  }
}
function switchWorkspace(id) {
  const w = S.workspaces.find(x => x.id === id);
  if (!w) return;
  S.activeWorkspaceID = id; route = 'terminal';
  commit();
  focusTab(w.activeTabID || w.tabs[0].id);
}
function newTab(cwd) {
  const w = ws(), cur = activeTab();
  const t = ST.addTab(w, cwd || (cur && cur.cwd) || INFO.home);
  route = 'terminal';
  commit(); focusTab(t.id);
}
function split(axis) {
  const t = ST.split(ws(), axis);
  route = 'terminal';
  commit(); focusTab(t.id);
}
async function closeTab(id, force) {
  const w = wsOf(id); if (!w) return;
  const p = terms.get(id);
  if (!force && p && p.running && S.confirmCloseRunning) {
    const ok = await window.bt.confirm({ message: 'Close this tab?', detail: `“${p.tracker.pending ? p.tracker.pending.command : 'A command'}” is still running. Closing the tab stops it.`, ok: 'Close' });
    if (!ok) return;
  }
  ST.closeTab(w, id);
  if (p) { p.dispose(); terms.delete(id); }
  window.bt.snapDelete(id);
  window.bt.historyClear(id);
  if (!w.tabs.length) {
    if (S.workspaces.length > 1) { S.workspaces = S.workspaces.filter(x => x !== w); if (S.activeWorkspaceID === w.id) S.activeWorkspaceID = S.workspaces[0].id; }
    else ST.addTab(w, INFO.home);
  }
  commit();
  const next = activeTab(); if (next) focusTab(next.id);
}
function addWorkspace(name, { empty = false } = {}) {
  const w = ST.newWorkspace(name || `Workspace ${S.workspaces.length + 1}`, (activeTab() || {}).cwd || INFO.home, S.workspaces.length);
  if (empty) w.tabs = [];
  S.workspaces.push(w);
  if (!empty) { S.activeWorkspaceID = w.id; route = 'terminal'; commit(); focusTab(w.tabs[0].id); }
  return w;
}
async function closeWorkspace(w) {
  const running = w.tabs.some(t => (terms.get(t.id) || {}).running);
  const ok = await window.bt.confirm({ message: `Close “${w.name}”?`, detail: `Its ${w.tabs.length} tab${w.tabs.length === 1 ? '' : 's'} and their history will be closed.${running ? ' A command is still running.' : ''}`, ok: 'Close Workspace' });
  if (!ok) return;
  for (const t of w.tabs) { const p = terms.get(t.id); if (p) { p.dispose(); terms.delete(t.id); } window.bt.snapDelete(t.id); window.bt.historyClear(t.id); }
  S.workspaces = S.workspaces.filter(x => x !== w);
  if (!S.workspaces.length) S.workspaces.push(ST.newWorkspace('Main', INFO.home));
  if (!S.workspaces.some(x => x.id === S.activeWorkspaceID)) S.activeWorkspaceID = S.workspaces[0].id;
  commit(); focusTab(activeTab().id);
}
function toggleBroadcast() { const w = ws(); w.broadcast = !w.broadcast; commit({ light: true }); toast(w.broadcast ? 'Broadcast on: typing goes to every pane in this workspace' : 'Broadcast off'); }
function endSidebarAnim() {
  if (!sidebarAnimating) return;
  clearTimeout(sidebarAnimTimer);
  sidebarAnimating = false;
  document.body.classList.remove('sb-anim');
  allPanes().forEach(p => p.fitSoon());
}
document.getElementById('sidebar').addEventListener('transitionend', e => { if (e.target.id === 'sidebar' && e.propertyName === 'width') endSidebarAnim(); });
function toggleSidebar() {
  sidebarPeek = false; S.sidebarCollapsed = !S.sidebarCollapsed;
  sidebarAnimating = true;
  document.body.classList.add('sb-anim');
  clearTimeout(sidebarAnimTimer);
  sidebarAnimTimer = setTimeout(endSidebarAnim, 400); // fallback if transitionend never fires
  commit({ light: true });
}
function setLayout(l) { ws().layout = L.make(l.rows, l.columns); commit(); }
function movePane(dir) {
  const w = ws(), i = w.tabs.findIndex(t => t.id === w.activeTabID);
  const lay = L.effective(w.layout, w.tabs.length);
  const j = L.neighbor(lay, i, dir, w.tabs.length);
  if (j != null) focusTab(w.tabs[j].id, { pulse: true });
}
function cycleTab(delta) {
  const w = ws(), i = w.tabs.findIndex(t => t.id === w.activeTabID);
  focusTab(w.tabs[(i + delta + w.tabs.length) % w.tabs.length].id);
}
function setFontSize(n) { S.terminalFontSize = Math.min(32, Math.max(8, n)); applyTheme(); save(); }

async function renameTab(t) {
  const name = await prompt('Rename tab', 'Leave empty to use the title the shell sets.', t.hasCustomTitle ? t.title : '', t.shellTitle || t.title);
  if (name == null) return;
  if (name.trim()) { t.title = name.trim(); t.hasCustomTitle = true; }
  else { t.hasCustomTitle = false; t.title = t.shellTitle || baseName(t.cwd) || 'Terminal'; }
  commit({ light: true });
}
async function renameWorkspace(w) {
  const name = await prompt('Rename workspace', null, w.name);
  if (name && name.trim()) { w.name = name.trim(); commit({ light: true }); }
}
async function tabMenu(t) {
  const others = S.workspaces.filter(w => !w.tabs.includes(t));
  const c = await window.bt.menu([
    { id: 'rename', label: 'Rename…' },
    { id: 'move', label: 'Move to workspace', enabled: others.length > 0, submenu: others.map(w => ({ id: 'mv:' + w.id, label: w.name })).concat([{ type: 'separator' }, { id: 'mvnew', label: 'New workspace' }]) },
    { id: 'dup', label: 'Open in a new tab' },
    { type: 'separator' },
    { id: 'close', label: 'Close tab' },
    { id: 'others', label: 'Close other tabs', enabled: wsOf(t.id).tabs.length > 1 }
  ]);
  if (!c) return;
  if (c === 'rename') renameTab(t);
  else if (c.startsWith('mv:')) { const id = c.slice(3); ST.moveTab(S, t.id, id, null, INFO.home); S.activeWorkspaceID = id; commit(); focusTab(t.id); }
  else if (c === 'mvnew') { const w = addWorkspace(null, { empty: true }); ST.moveTab(S, t.id, w.id, null, INFO.home); S.activeWorkspaceID = w.id; commit(); focusTab(t.id); }
  else if (c === 'dup') { S.activeWorkspaceID = wsOf(t.id).id; newTab(t.cwd); }
  else if (c === 'close') closeTab(t.id);
  else if (c === 'others') { for (const o of wsOf(t.id).tabs.filter(x => x !== t)) await closeTab(o.id); }
}
async function workspaceMenu(w) {
  const c = await window.bt.menu([
    { id: 'rename', label: 'Rename…' },
    { id: 'color', label: 'Colour', submenu: ST.COLORS.map(col => ({ id: 'c:' + col, label: col, checked: w.colorHex === col })) },
    { id: 'bc', label: 'Broadcast input to all panes', checked: !!w.broadcast },
    { id: 'tpl', label: 'Save as template…' },
    { type: 'separator' },
    { id: 'close', label: 'Close workspace…' }
  ]);
  if (!c) return;
  if (c === 'rename') renameWorkspace(w);
  else if (c.startsWith('c:')) { w.colorHex = c.slice(2); commit({ light: true }); }
  else if (c === 'bc') { w.broadcast = !w.broadcast; commit({ light: true }); }
  else if (c === 'tpl') saveTemplate(w);
  else if (c === 'close') closeWorkspace(w);
}
async function saveTemplate(w) {
  w = w || ws();
  const name = await prompt('Save as template', 'Saves the layout and each tab’s folder. Add startup commands in Settings ▸ Templates.', w.name);
  if (name == null) return;
  S.templates.push(ST.templateFrom(w, name.trim() || w.name));
  commit({ light: true }); toast('Template saved');
}
function openTemplate(tpl) {
  const w = ST.workspaceFrom(tpl, INFO.home, S.workspaces.length);
  S.workspaces.push(w); S.activeWorkspaceID = w.id; route = 'terminal';
  commit(); focusTab(w.tabs[0].id);
}
function copySelection(p) {
  if (p && p.term.hasSelection()) { window.bt.copy(p.term.getSelection()); return true; }
  return false;
}

// ==================================================================== keyboard
// Windows/Linux keys: the macOS ⌘ shortcuts become Ctrl+Shift, so Ctrl+C, Ctrl+D... still reach the shell.
function shortcut(e) {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const cs = e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey;
  const c = e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey;
  if (cs) {
    const code = e.key.startsWith('Arrow') ? e.key : e.code;
    if (/^Digit[1-9]$/.test(code)) return () => { const w = S.workspaces[+code.slice(5) - 1]; if (w) switchWorkspace(w.id); };
    switch (code) {
      case 'KeyT': return () => newTab();
      case 'KeyW': return () => closeTab(activeTab().id);
      case 'KeyN': return () => addWorkspace();
      case 'KeyD': return () => split('right');
      case 'KeyE': return () => split('down');
      case 'KeyK': case 'KeyP': return () => openPalette();
      case 'KeyH': return () => toggleHistory();
      case 'KeyF': return () => openFind(activePane());
      case 'KeyL': return () => openLayoutPicker($('#layout-btn'));
      case 'KeyB': return () => toggleBroadcast();
      case 'KeyS': return () => toggleSidebar();
      case 'KeyO': return () => activePane() && activePane().copyLastOutput();
      case 'BracketLeft': return () => activePane() && activePane().jumpBlock(-1);
      case 'BracketRight': return () => activePane() && activePane().jumpBlock(1);
      case 'KeyC': return () => copySelection(activePane());
      case 'KeyV': return async () => activePane() && activePane().paste(await window.bt.paste());
      case 'KeyA': return () => activePane() && activePane().term.selectAll();
      case 'ArrowLeft': return () => movePane('left');
      case 'ArrowRight': return () => movePane('right');
      case 'ArrowUp': return () => movePane('up');
      case 'ArrowDown': return () => movePane('down');
      case 'Slash': return () => openShortcuts();
    }
  }
  if (c) {
    if (k === ',') return () => { route = route === 'settings' ? 'terminal' : 'settings'; commit(); };
    if (k === '=' || k === '+') return () => setFontSize(S.terminalFontSize + 1);
    if (k === '-') return () => setFontSize(S.terminalFontSize - 1);
    if (k === '0') return () => setFontSize(13);
    if (k === 'Tab') return () => cycleTab(1);
  }
  if (e.ctrlKey && e.shiftKey && e.key === 'Tab') return () => cycleTab(-1);
  if (!e.ctrlKey && !e.altKey && !e.metaKey) {
    if (e.key === 'F1') return () => openShortcuts();
    if (e.key === 'F2') return () => renameTab(activeTab());
    if (e.key === 'F3') return () => findStep(activePane(), !e.shiftKey);
  }
  return null;
}
function keyFromTerminal(e, pane) {
  if (e.type !== 'keydown') return true;
  if (pane.quick) {
    if (e.key === 'Escape' && !pane.running && !pane.term.modes.applicationCursorKeysMode) { window.bt.quickHide(); return false; }
    const cs = e.ctrlKey && e.shiftKey;
    if (cs && e.code === 'KeyC') { copySelection(pane); return false; }
    if (cs && e.code === 'KeyV') { window.bt.paste().then(t => pane.paste(t)); return false; }
    if (cs && e.code === 'KeyF') { openFind(pane); return false; }
    return true;
  }
  // Windows convention: Ctrl+C copies when text is selected, Ctrl+V pastes.
  if (isWin() && e.ctrlKey && !e.shiftKey && !e.altKey) {
    if (e.code === 'KeyC' && pane.term.hasSelection()) { copySelection(pane); pane.term.clearSelection(); return false; }
    if (e.code === 'KeyV') { window.bt.paste().then(t => pane.paste(t)); return false; }
  }
  const run = shortcut(e);
  if (run) { e.preventDefault(); run(); return false; }
  return true;
}
document.addEventListener('keydown', e => {
  if (QUICK) return;
  if (e.target.closest && e.target.closest('.xterm')) return; // handled by keyFromTerminal
  if (e.key === 'Escape' && route === 'settings' && !document.querySelector('.scrim')) { route = 'terminal'; commit(); focusTab(activeTab().id); return; }
  const top = [...document.querySelectorAll('.scrim')].pop();
  if (top) { if (e.key === 'Escape' && !top.contains(e.target)) { e.preventDefault(); top.closeOverlay(); } return; }
  const run = shortcut(e);
  if (run) { e.preventDefault(); run(); }
}, true);

// ==================================================================== find
function openFind(p) {
  if (!p) return;
  if (p.findbar) { p.findInput.select(); p.findInput.focus(); return; }
  p.findInput = h('input', { placeholder: 'Find', spellcheck: 'false' });
  p.findCount = h('span', { class: 'count' });
  const close = () => { p.search.clearDecorations(); p.findbar.remove(); p.findbar = null; p.term.focus(); };
  p.findbar = h('div', { class: 'findbar' }, h('span', { class: 'faint', html: icon('search', 13) }), p.findInput, p.findCount,
    h('button', { class: 'icon-btn', title: 'Previous (Shift+F3)', html: icon('up', 14), onclick: () => findStep(p, false) }),
    h('button', { class: 'icon-btn', title: 'Next (F3)', html: icon('down', 14), onclick: () => findStep(p, true) }),
    h('button', { class: 'icon-btn', title: 'Close (Esc)', html: icon('x', 14), onclick: close }));
  p.findInput.addEventListener('input', () => findStep(p, true, true));
  p.findInput.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Enter' || e.key === 'F3') { e.preventDefault(); findStep(p, !e.shiftKey); }
    e.stopPropagation();
  });
  p.el.append(p.findbar);
  p.findInput.focus();
}
function findStep(p, forward, incremental) {
  if (!p || !p.findbar) { if (p) openFind(p); return; }
  const q = p.findInput.value;
  if (!q) { p.search.clearDecorations(); p.findCount.textContent = ''; return; }
  const t = TH.xtermTheme(currentTheme(), mode());
  const opts = { incremental: !!incremental, decorations: { matchBackground: t.selectionBackground, activeMatchBackground: currentTheme().accent[mode()], matchOverviewRuler: '#888', activeMatchColorOverviewRuler: '#fff' } };
  const found = forward ? p.search.findNext(q, opts) : p.search.findPrevious(q, opts);
  if (!found) p.findCount.textContent = 'No results';
}

// ==================================================================== history drawer
let histSel = 0, histQuery = '';
function toggleHistory() { historyOpen = !historyOpen; route = 'terminal'; histQuery = ''; histSel = 0; render(); if (historyOpen) setTimeout(() => { const i = $('#history input'); if (i) i.focus(); }, 0); else { const p = activePane(); if (p) p.term.focus(); } }
function renderHistory() {
  const box = $('#history'), p = activePane();
  if (!p) return;
  const items = TR.search(p.history, histQuery);
  histSel = Math.min(histSel, Math.max(0, items.length - 1));
  const hadFocus = document.activeElement && document.activeElement.closest('#history');
  box.innerHTML = '';
  const input = h('input', { placeholder: 'Search this tab’s history', value: histQuery, spellcheck: 'false' });
  input.addEventListener('input', () => { histQuery = input.value; histSel = 0; renderHistory(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { histSel = Math.min(histSel + 1, items.length - 1); renderHistory(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { histSel = Math.max(histSel - 1, 0); renderHistory(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[histSel]) { e.preventDefault(); (e.ctrlKey ? p.run : p.insert).call(p, items[histSel].command); }
    else if (e.key === 'Escape') { toggleHistory(); }
  });
  const list = h('div', { class: 'hist-list' });
  if (!items.length) list.append(h('div', { class: 'empty' }, p.history.length ? 'No matches.' : (p.kind === 'other' ? 'History needs PowerShell, bash, zsh or fish.' : 'Commands you run in this tab appear here.')));
  items.forEach((e, i) => {
    const bad = e.exitCode != null && e.exitCode !== 0;
    const it = h('div', { class: 'hist-item' + (i === histSel ? ' sel' : ''), title: 'Click to insert · Double-click to run' },
      h('code', null, e.command),
      h('div', { class: 'hist-meta' }, h('span', null, ago(e.startedAt)), e.duration != null && h('span', null, formatDuration(e.duration)),
        bad && h('span', { class: 'bad' }, `exit ${e.exitCode}`), h('span', { class: 'l', title: e.cwd }, tilde(e.cwd))));
    it.addEventListener('click', () => { histSel = i; p.insert(e.command); renderHistory(); });
    it.addEventListener('dblclick', () => p.run(e.command));
    it.addEventListener('contextmenu', async ev => {
      ev.preventDefault();
      const saved = S.savedCommands.some(s => s.command === e.command.trim());
      const c = await window.bt.menu([{ id: 'insert', label: 'Insert' }, { id: 'run', label: 'Run' }, { id: 'copy', label: 'Copy' },
        { id: 'save', label: saved ? 'Remove from saved commands' : 'Save command' }, { type: 'separator' }, { id: 'del', label: 'Delete from history' }]);
      if (c === 'insert') p.insert(e.command);
      else if (c === 'run') p.run(e.command);
      else if (c === 'copy') window.bt.copy(e.command);
      else if (c === 'save') { toast(ST.toggleSaved(S, e.command) ? 'Saved' : 'Removed'); save(); }
      else if (c === 'del') { p.history = p.history.filter(x => x.id !== e.id); await window.bt.historyDelete(p.id, e.id); renderHistory(); }
    });
    list.append(it);
  });
  box.append(
    h('div', { class: 'hist-h' }, h('b', null, 'History'), h('span', { class: 'faint' }, p.tab.title),
      h('button', { class: 'icon-btn', title: 'Clear this tab’s history', html: icon('trash', 14), onclick: async () => {
        if (await window.bt.confirm({ message: 'Clear this tab’s history?', ok: 'Clear' })) { p.history = []; await window.bt.historyClear(p.id); renderHistory(); }
      } }),
      h('button', { class: 'icon-btn', title: 'Close', html: icon('x', 14), onclick: toggleHistory })),
    h('div', { class: 'hist-search', html: icon('search', 13) }), list,
    h('div', { class: 'hist-hint' }, '↑↓ move · Enter insert · Ctrl+Enter run · right-click for more'));
  box.querySelector('.hist-search').append(input);
  if (hadFocus) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  const sel = list.querySelector('.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
}

// ==================================================================== overlays
function overlay(content, { onClose, top = true } = {}) {
  const scrim = h('div', { class: 'scrim', style: top ? null : 'align-items:center;padding-top:0' }, content);
  const close = () => { scrim.remove(); if (onClose) onClose(); const p = activePane(); if (p && !document.querySelector('.scrim')) p.term.focus(); };
  scrim.addEventListener('mousedown', e => { if (e.target === scrim) close(); });
  scrim.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
  scrim.closeOverlay = close;
  if (content.tabIndex < 0) content.tabIndex = -1;
  $('#overlay-root').append(scrim);
  setTimeout(() => { if (!scrim.contains(document.activeElement)) content.focus(); }, 0);
  return close;
}
function prompt(title, detail, value = '', placeholder = '') {
  return new Promise(resolve => {
    let done = false;
    const input = h('input', { type: 'text', value: value || '', placeholder: placeholder || '', spellcheck: 'false' });
    const finish = v => { if (done) return; done = true; close(); resolve(v); };
    const sheet = h('div', { class: 'sheet dialog' }, h('h3', null, title), detail && h('p', null, detail), input,
      h('div', { class: 'row-end' }, h('button', { class: 'btn', onclick: () => finish(null) }, 'Cancel'), h('button', { class: 'btn primary', onclick: () => finish(input.value) }, 'OK')));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); finish(input.value); } });
    const close = overlay(sheet, { top: false, onClose: () => { if (!done) { done = true; resolve(null); } } });
    setTimeout(() => { input.focus(); input.select(); }, 0);
  });
}
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

// Layout picker
function openLayoutPicker(anchor) {
  if (!anchor) return;
  const w = ws(), r = anchor.getBoundingClientRect();
  const pop = h('div', { class: 'popover', style: `top:${r.bottom + 6}px; right:${Math.max(8, innerWidth - r.right)}px` });
  const close = () => { pop.remove(); document.removeEventListener('mousedown', outside, true); const p = activePane(); if (p) p.term.focus(); };
  const outside = e => { if (!pop.contains(e.target)) close(); };
  const grid = h('div', { class: 'layouts' });
  for (const l of L.presets) {
    const mini = h('div', { class: 'mini', style: `grid-template-columns:repeat(${l.columns},1fr);grid-template-rows:repeat(${l.rows},1fr)` });
    for (let i = 0; i < l.rows * l.columns; i++) mini.append(h('i'));
    grid.append(h('button', { class: 'lay' + (l.rows === w.layout.rows && l.columns === w.layout.columns ? ' on' : ''), onclick: () => { setLayout(l); close(); } }, mini, L.label(l)));
  }
  const rIn = h('input', { type: 'number', min: 1, max: L.MAX, value: w.layout.rows }), cIn = h('input', { type: 'number', min: 1, max: L.MAX, value: w.layout.columns });
  pop.append(h('div', { class: 'pal-group', style: 'padding:0 0 8px' }, 'Pane layout'), grid,
    h('div', { class: 'custom-lay' }, 'Custom', rIn, '×', cIn, h('button', { class: 'btn small', onclick: () => { setLayout({ rows: +rIn.value, columns: +cIn.value }); close(); } }, 'Apply')));
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.body.append(pop);
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
}

// Command palette: Actions → Recent commands → Saved commands (← → to switch)
const PAL_MODES = ['Actions', 'Recent', 'Saved'];
async function openPalette(startMode = 0) {
  let modeI = startMode, sel = 0, allHist = await window.bt.historyAll();
  const input = h('input', { placeholder: 'Type a command or search…', spellcheck: 'false' });
  const seg = h('div', { class: 'seg' });
  const list = h('div', { class: 'pal-list' });
  const target = activePane();
  let items = [];
  const sheet = h('div', { class: 'sheet' }, h('div', { class: 'palette-in', html: icon('search', 16) }), list,
    h('div', { class: 'pal-foot' }, h('span', null, '← → switch lists'), h('span', null, '↑↓ move'), h('span', null, 'Enter choose'), h('span', null, 'Ctrl+Enter run command'), h('span', null, 'Esc close')));
  sheet.querySelector('.palette-in').append(input, seg);
  const close = overlay(sheet);
  function actions() {
    const a = [];
    const add = (group, label, run, keys) => a.push({ group, label, run, keys });
    add('Tabs', 'New tab', () => newTab(), 'Ctrl+Shift+T');
    add('Tabs', 'Close tab', () => closeTab(activeTab().id), 'Ctrl+Shift+W');
    add('Tabs', 'Rename tab…', () => renameTab(activeTab()), 'F2');
    add('Panes', 'Split right', () => split('right'), 'Ctrl+Shift+D');
    add('Panes', 'Split down', () => split('down'), 'Ctrl+Shift+E');
    add('Panes', ws().broadcast ? 'Stop broadcasting input' : 'Broadcast input to all panes', toggleBroadcast, 'Ctrl+Shift+B');
    for (const l of L.presets) add('Layouts', `Layout ${L.label(l)}`, () => setLayout(l));
    add('Workspaces', 'New workspace', () => addWorkspace(), 'Ctrl+Shift+N');
    add('Workspaces', 'Save workspace as template…', () => saveTemplate());
    S.workspaces.forEach((w, i) => add('Workspaces', `Go to ${w.name}`, () => switchWorkspace(w.id), i < 9 ? `Ctrl+Shift+${i + 1}` : null));
    for (const t of S.templates) add('Templates', `Open template: ${t.name}`, () => openTemplate(t));
    add('Terminal', 'Command history', toggleHistory, 'Ctrl+Shift+H');
    add('Terminal', 'Find in terminal', () => openFind(activePane()), 'Ctrl+Shift+F');
    add('Terminal', 'Copy last command output', () => activePane().copyLastOutput(), 'Ctrl+Shift+O');
    add('Terminal', 'Select last command output', () => activePane().selectOutput());
    add('Terminal', 'Jump to previous command', () => activePane().jumpBlock(-1), 'Ctrl+Shift+[');
    add('Terminal', 'Jump to next command', () => activePane().jumpBlock(1), 'Ctrl+Shift+]');
    for (const sp of S.sshProfiles || []) add('SSH', `SSH: ${sp.name || sp.host}`, () => openSsh(sp));
    add('SSH', 'SSH profiles…', () => { route = 'settings'; settingsSection = 'ssh'; commit(); });
    add('Terminal', 'Clear terminal', () => activePane().term.clear());
    add('Terminal', 'Bigger text', () => setFontSize(S.terminalFontSize + 1), 'Ctrl+=');
    add('Terminal', 'Smaller text', () => setFontSize(S.terminalFontSize - 1), 'Ctrl+-');
    const themes = TH.all.concat(S.customThemes.map(TH.fromCustom));
    for (const t of themes) add('Themes', `Theme: ${t.name}`, () => { S.themeID = t.id; applyTheme(); commit({ light: true }); });
    for (const m of ['system', 'light', 'dark']) add('Themes', `Appearance: ${m[0].toUpperCase() + m.slice(1)}`, () => { S.themeMode = m; applyTheme(); commit({ light: true }); });
    add('App', 'Settings', () => { route = 'settings'; commit(); }, 'Ctrl+,');
    add('App', 'Keyboard shortcuts', openShortcuts, 'F1');
    add('App', 'Toggle sidebar', toggleSidebar, 'Ctrl+Shift+S');
    add('App', 'Quick terminal settings', () => { route = 'settings'; settingsSection = 'quick'; commit(); });
    return a;
  }
  function refresh() {
    seg.innerHTML = '';
    PAL_MODES.forEach((m, i) => seg.append(h('button', { class: i === modeI ? 'on' : '', onmousedown: e => { e.preventDefault(); modeI = i; sel = 0; refresh(); } }, m)));
    const q = input.value.trim().toLowerCase();
    if (modeI === 0) items = actions().filter(a => !q || (a.group + ' ' + a.label).toLowerCase().includes(q));
    else if (modeI === 1) items = TR.search(allHist, q, q ? 200 : 30).map(e => ({ group: q ? 'All history' : 'Last 30 commands', label: e.command, cmd: true, sub: tilde(e.cwd), bad: e.exitCode != null && e.exitCode !== 0 }));
    else items = S.savedCommands.filter(s => !q || (s.command + ' ' + (s.name || '')).toLowerCase().includes(q)).map(s => ({ group: 'Saved commands', label: s.command, cmd: true, sub: s.name, saved: s }));
    sel = Math.min(sel, Math.max(0, items.length - 1));
    list.innerHTML = '';
    let g = null;
    if (!items.length) list.append(h('div', { class: 'empty' }, modeI === 2 ? 'No saved commands yet. Right-click a command in History to save it.' : modeI === 1 ? 'No commands yet.' : 'Nothing matches.'));
    items.forEach((it, i) => {
      if (it.group !== g) { g = it.group; list.append(h('div', { class: 'pal-group' }, g)); }
      const row = h('div', { class: 'pal-item' + (i === sel ? ' sel' : '') },
        it.cmd ? h('code', { class: 'l' }, it.label) : h('span', { class: 'l' }, it.label),
        it.bad && h('span', { class: 'fail' }), it.sub && h('span', { class: 'sub' }, it.sub), it.keys && h('kbd', null, it.keys));
      row.addEventListener('mousemove', () => { if (sel !== i) { sel = i; [...list.querySelectorAll('.pal-item')].forEach((r, j) => r.classList.toggle('sel', j === i)); } });
      row.addEventListener('click', () => choose(it, false));
      list.append(row);
    });
    const s = list.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  function choose(it, runIt) {
    if (!it) return;
    close();
    if (it.cmd) { const p = target && terms.has(target.id) ? target : activePane(); if (p) (runIt ? p.run : p.insert).call(p, it.label); }
    else it.run();
  }
  input.addEventListener('input', () => { sel = 0; refresh(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); refresh(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); refresh(); e.preventDefault(); }
    else if (e.key === 'ArrowRight' && input.selectionStart === input.value.length) { modeI = Math.min(modeI + 1, 2); sel = 0; refresh(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' && input.selectionStart === 0) { modeI = Math.max(modeI - 1, 0); sel = 0; refresh(); e.preventDefault(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(items[sel], e.ctrlKey); }
  });
  refresh();
  input.focus();
}

// Shortcuts sheet
const SHORTCUTS = [
  ['Tabs and workspaces', [['New tab', 'Ctrl+Shift+T', () => newTab()], ['Close tab', 'Ctrl+Shift+W', () => closeTab(activeTab().id)], ['Next / previous tab', 'Ctrl+Tab / Ctrl+Shift+Tab'],
    ['New workspace', 'Ctrl+Shift+N', () => addWorkspace()], ['Switch workspace', 'Ctrl+Shift+1–9'], ['Toggle sidebar', 'Ctrl+Shift+S', toggleSidebar],
    ['Close tab', 'middle-click'], ['Rename tab', 'double-click or F2', () => renameTab(activeTab())]]],
  ['Panes', [['Split right', 'Ctrl+Shift+D', () => split('right')], ['Split down', 'Ctrl+Shift+E', () => split('down')], ['Move between panes', 'Ctrl+Shift+← ↑ ↓ →'],
    ['Pane layout', 'Ctrl+Shift+L', () => openLayoutPicker($('#layout-btn'))], ['Broadcast typing to all panes', 'Ctrl+Shift+B', toggleBroadcast], ['Swap two panes', 'drag header']]],
  ['Search and history', [['Command palette', 'Ctrl+Shift+K', () => openPalette()], ['Palette: Actions ⇄ Commands', '← →'], ['Command history (this tab)', 'Ctrl+Shift+H', toggleHistory],
    ['Find in terminal', 'Ctrl+Shift+F', () => openFind(activePane())], ['Find next / previous', 'F3 / Shift+F3']]],
  ['Terminal', [['Copy / paste', 'Ctrl+Shift+C / V'], ['Copy last command output', 'Ctrl+Shift+O', () => activePane().copyLastOutput()], ['Previous / next command', 'Ctrl+Shift+[ / ]'], ['Bigger / smaller text', 'Ctrl+= / Ctrl+-'],
    ['Quick terminal', 'Ctrl+` (changeable)'], ['Open a link', 'click'], ['Keyboard shortcuts', 'F1'], ['Settings', 'Ctrl+,', () => { route = 'settings'; commit(); }]]]
];
function openShortcuts() {
  const cols = h('div', { class: 'sc-cols' });
  let close;
  for (const [title, items] of SHORTCUTS) {
    const g = h('div', { class: 'sc-group' }, h('h4', null, title));
    for (const [name, keys, run] of items) {
      const it = h('div', { class: 'sc-item' + (run ? ' run' : '') }, h('span', null, name), h('kbd', null, keys));
      if (run) it.addEventListener('click', () => { close(); run(); });
      g.append(it);
    }
    cols.append(g);
  }
  if (isWin()) cols.append(h('p', { class: 'faint', style: 'grid-column:1/-1;margin:8px' }, 'On Windows, Ctrl+C copies when text is selected and Ctrl+V pastes.'));
  close = overlay(h('div', { class: 'sheet shortcuts' }, h('h3', null, 'Keyboard shortcuts'), cols), { top: false });
}

// First-run walkthrough
function walkthrough() {
  const steps = [
    ['terminal', 'Welcome to Better Terminal', 'Workspaces hold your tabs. Every tab is a pane in the grid, and each remembers its folder, history and text.'],
    ['grid', 'Layouts and splits', 'Pick a layout with Ctrl+Shift+L, or split with Ctrl+Shift+D (right) and Ctrl+Shift+E (down). Move between panes with Ctrl+Shift+arrows.'],
    ['clock', 'History for every tab', 'Ctrl+Shift+H opens this tab’s history. Ctrl+Shift+K searches every command and action.'],
    ['download', 'Quick terminal', 'Turn on the quick terminal in Settings: a global key pops up a small terminal from any app.']
  ];
  let i = 0, close;
  const sheet = h('div', { class: 'sheet walk' });
  const draw = () => {
    const [ic, t, p] = steps[i];
    sheet.innerHTML = '';
    const dots = h('div', { class: 'dots' }); steps.forEach((_, j) => dots.append(h('i', { class: j === i ? 'on' : '' })));
    sheet.append(h('div', { class: 'big', html: icon(ic, 26) }), h('h2', null, t), h('p', null, p), dots,
      h('div', { class: 'row-end' }, h('button', { class: 'btn', onclick: () => close() }, 'Skip'),
        h('button', { class: 'btn primary', onclick: () => { if (++i >= steps.length) close(); else draw(); } }, i === steps.length - 1 ? 'Start' : 'Next')));
  };
  draw();
  close = overlay(sheet, { top: false, onClose: () => { S.seenWalkthrough = true; save(); } });
}

// ==================================================================== settings
const SECTIONS = [['general', 'General'], ['appearance', 'Appearance'], ['terminal', 'Terminal'], ['ssh', 'SSH'], ['quick', 'Quick terminal'], ['notifications', 'Notifications'],
  ['templates', 'Templates'], ['commands', 'Saved commands'], ['aliases', 'Command shortcuts'], ['data', 'Data'], ['updates', 'Updates'], ['shortcuts', 'Shortcuts'], ['about', 'About']];
function sw(checked, onchange) { const i = h('input', { type: 'checkbox', class: 'switch' }); i.checked = !!checked; i.addEventListener('change', () => onchange(i.checked)); return i; }
function row(label, sub, control) { return h('div', { class: 'set-row' }, h('div', { class: 'lbl' }, label, sub && h('small', null, sub)), control); }
function select(options, value, onchange) {
  const s = h('select');
  for (const [v, l] of options) { const o = h('option', { value: v }, l); if (v === value) o.selected = true; s.append(o); }
  s.addEventListener('change', () => onchange(s.value));
  return s;
}
async function renderSettings() {
  const box = $('#settings');
  const scroll = box.querySelector('.set-body') ? box.querySelector('.set-body').scrollTop : 0;
  box.innerHTML = '';
  const nav = h('nav', { class: 'set-nav' });
  for (const [id, label] of SECTIONS) nav.append(h('button', { class: id === settingsSection ? 'on' : '', onclick: () => { settingsSection = id; renderSettings(); } }, label));
  nav.append(h('div', { style: 'flex:1' }), h('button', { onclick: () => { route = 'terminal'; commit(); focusTab(activeTab().id); } }, '← Back to terminals'));
  const body = h('div', { class: 'set-body' });
  box.append(nav, body);
  const set = (k, v, fn) => { S[k] = v; if (fn) fn(); save(); };
  const S_ = settingsSection;
  if (S_ === 'general') {
    body.append(h('h2', null, 'General'), h('p', { class: 'lead' }, 'How Better Terminal starts and closes.'),
      h('div', { class: 'card' },
        row('Resume where you left off', 'Keep the text on screen when you quit, and show it again next time. Turn off if you handle secrets.', sw(S.restoreTerminalText, v => set('restoreTerminalText', v, () => { if (!v) window.bt.snapDelete(null); }))),
        row('Ask before closing a running command', null, sw(S.confirmCloseRunning, v => set('confirmCloseRunning', v))),
        row('Right-click copies the selection', 'Like the Windows console. Right-click without a selection still opens the menu.', sw(S.rightClickCopies, v => set('rightClickCopies', v))),
        row('Show the welcome tour again', null, h('button', { class: 'btn small', onclick: walkthrough }, 'Show'))));
  } else if (S_ === 'appearance') {
    const themes = h('div', { class: 'themes' });
    const m = mode();
    for (const t of TH.all.concat(S.customThemes.map(TH.fromCustom))) {
      const mm = t.custom ? (t.isDark ? 'dark' : 'light') : m;
      const ansi = t.ansi[mm] || ['#C91B00', '#00A600', '#A68A0D', '#0225C7', '#B200B2', '#00A6B2'];
      const swatch = h('div', { class: 'sw' }); [1, 2, 3, 4, 5, 6].forEach(i => swatch.append(h('i', { style: `background:${ansi[i] || ansi[0]}` })));
      const card = h('button', { class: 'theme-card' + (t.id === S.themeID ? ' on' : ''), onclick: () => { S.themeID = t.id; applyTheme(); commit({ light: true }); renderSettings(); } },
        h('div', { class: 'prev', style: `background:${t.termBg[mm]};color:${t.termFg[mm]}` }, h('span', null, '$ ls -la'), swatch),
        h('div', { class: 'nm' }, h('span', null, t.name), t.custom && h('span', { class: 'del', title: 'Remove', html: icon('trash', 12), onclick: e => {
          e.stopPropagation(); S.customThemes = S.customThemes.filter(c => 'custom-' + c.id !== t.id); if (S.themeID === t.id) S.themeID = 'default'; applyTheme(); commit({ light: true }); renderSettings();
        } })));
      themes.append(card);
    }
    const fontIn = h('input', { type: 'text', value: S.terminalFontFamily, placeholder: isWin() ? 'Cascadia Mono' : 'DejaVu Sans Mono', list: 'fonts', spellcheck: 'false', style: 'width:220px' });
    const dl = h('datalist', { id: 'fonts' });
    for (const f of ['Cascadia Mono', 'Cascadia Code', 'Consolas', 'JetBrains Mono', 'Fira Code', 'Source Code Pro', 'Hack', 'DejaVu Sans Mono', 'Ubuntu Mono', 'Liberation Mono', 'Noto Sans Mono', 'IBM Plex Mono', 'Iosevka', 'Menlo'])
      if (document.fonts.check(`12px "${f}"`)) dl.append(h('option', { value: f }));
    fontIn.addEventListener('change', () => set('terminalFontFamily', fontIn.value.trim(), applyTheme));
    const sizeIn = h('input', { type: 'number', min: 8, max: 32, value: S.terminalFontSize, style: 'width:70px' });
    sizeIn.addEventListener('change', () => setFontSize(+sizeIn.value || 13));
    body.append(h('h2', null, 'Appearance'), h('p', { class: 'lead' }, 'Colours, light and dark, and the terminal font.'),
      h('div', { class: 'card' },
        row('Appearance', 'System follows your desktop’s light or dark setting. Imported themes pick their own.', select([['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], S.themeMode, v => { set('themeMode', v, applyTheme); renderSettings(); })),
        row('Font', 'Any monospaced font installed on this computer.', h('span', null, fontIn, dl)),
        row('Font size', 'Ctrl+= and Ctrl+- change it from the keyboard.', sizeIn),
        row('Font ligatures', 'Draw -> => != as single symbols. Needs a font with ligatures, such as Fira Code or JetBrains Mono.', sw(S.fontLigatures, v => set('fontLigatures', v, applyTheme)))),
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, 'Theme'), themes,
        row('Import a theme', 'iTerm2 .itermcolors, Ghostty or kitty theme files.', h('button', { class: 'btn small', onclick: importThemes }, 'Import…'))));
  } else if (S_ === 'terminal') {
    const shells = await window.bt.shells();
    const opts = [['', `Default (${shells[0] ? shells[0].name : 'system'})`]].concat(shells.map(s => [s.path, `${s.name} — ${s.path}`]));
    if (S.shellPath && !shells.some(s => s.path === S.shellPath)) opts.push([S.shellPath, S.shellPath]);
    const custom = h('input', { type: 'text', placeholder: isWin() ? 'C:\\path\\to\\shell.exe' : '/usr/bin/fish', spellcheck: 'false', style: 'width:240px' });
    custom.addEventListener('change', () => { if (custom.value.trim()) { set('shellPath', custom.value.trim()); renderSettings(); } });
    body.append(h('h2', null, 'Terminal'), h('p', { class: 'lead' }, 'The shell new tabs start. Existing tabs keep theirs until restarted.'),
      h('div', { class: 'card' },
        row('Shell', 'History, the running spinner and “copy last output” work with PowerShell, bash, zsh and fish.', select(opts, S.shellPath || '', v => set('shellPath', v))),
        row('Other shell', 'Path to any program, with arguments if needed (for example wsl.exe -d Ubuntu).', custom),
        row('Inline images', 'Show pictures sent by tools such as imgcat, chafa --format=sixels or yazi (iTerm2 and Sixel formats).', sw(S.inlineImages, v => set('inlineImages', v, applyTheme))),
        row('Restart the shell in this tab', null, h('button', { class: 'btn small', onclick: () => { const p = activePane(); window.bt.kill(p.id); setTimeout(() => p.restart(), 150); route = 'terminal'; commit(); } }, 'Restart'))));
  } else if (S_ === 'ssh') {
    const card = h('div', { class: 'card' });
    S.sshProfiles = S.sshProfiles || [];
    if (!S.sshProfiles.length) card.append(h('div', { class: 'empty' }, 'No profiles yet. Add one below, or import your ~/.ssh/config hosts.'));
    for (const pr of S.sshProfiles) {
      const bad = !SSH.command(pr, isWin());
      const f = (key, ph, w) => { const i = h('input', { type: 'text', value: pr[key] == null ? '' : pr[key], placeholder: ph, spellcheck: 'false', style: `width:${w}px` }); i.addEventListener('change', () => { pr[key] = i.value.trim(); save(); renderSettings(); }); return i; };
      card.append(h('div', { class: 'list-row', style: 'gap:6px;flex-wrap:wrap' },
        f('name', 'Name', 120), f('user', 'user', 90), h('span', { class: 'faint' }, '@'), f('host', 'host or alias', 160), h('span', { class: 'faint' }, ':'), f('port', '22', 54),
        f('identityFile', 'key file (optional)', 150), f('extraArgs', 'extra options, e.g. -J jump', 150),
        bad && h('span', { class: 'bad', title: 'Host, user or port is not valid' }, 'invalid'),
        h('button', { class: 'btn small primary', disabled: bad ? '' : null, onclick: () => openSsh(pr) }, 'Connect'),
        h('button', { class: 'icon-btn', title: 'Delete', html: icon('trash', 14), onclick: () => { S.sshProfiles = S.sshProfiles.filter(x => x !== pr); save(); renderSettings(); } })));
    }
    const actions = h('div', { class: 'list-row', style: 'gap:8px' },
      h('button', { class: 'btn small', onclick: () => { S.sshProfiles.push({ id: ST.uuid(), name: '', host: '', user: '', port: '', identityFile: '', extraArgs: '' }); save(); renderSettings(); } }, 'Add profile'),
      h('button', { class: 'btn small', onclick: async () => {
        const hosts = await window.bt.sshConfig(), have = new Set(S.sshProfiles.map(x => x.host));
        const fresh = hosts.filter(x => !have.has(x.alias));
        for (const x of fresh) S.sshProfiles.push(Object.assign({ id: ST.uuid() }, SSH.fromConfigHost(x)));
        save(); renderSettings(); toast(hosts.length ? `Imported ${fresh.length} host${fresh.length === 1 ? '' : 's'} from ~/.ssh/config` : 'No hosts found in ~/.ssh/config');
      } }, 'Import from ~/.ssh/config'));
    card.append(actions);
    body.append(h('h2', null, 'SSH'), h('p', { class: 'lead' }, 'Saved hosts open in a new tab with ssh. Find them in Ctrl+Shift+K (type “ssh”). Passwords and keys stay with your ssh setup; nothing is stored here but the host details.'),
      card, h('div', { class: 'card' }, row('Reconnect after relaunch', 'A tab opened from a profile connects to the same host again when you reopen the app.', sw(S.sshReconnect, v => set('sshReconnect', v)))));
  } else if (S_ === 'quick') {
    const keyIn = h('input', { type: 'text', value: S.quickTerminalHotkey, spellcheck: 'false', style: 'width:180px', title: 'Click, then press the keys' });
    keyIn.addEventListener('keydown', e => {
      e.preventDefault();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const parts = []; if (e.ctrlKey) parts.push('Control'); if (e.altKey) parts.push('Alt'); if (e.shiftKey) parts.push('Shift'); if (e.metaKey) parts.push('Super');
      let k = e.key === ' ' ? 'Space' : e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code === 'Backquote' ? '`' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (!parts.length && !/^F\d+$/.test(k)) { toast('Use a key with Ctrl, Alt or Shift, or a function key'); return; }
      keyIn.value = parts.concat(k).join('+');
      set('quickTerminalHotkey', keyIn.value);
      setTimeout(checkKey, 400);
    });
    const status = h('small', { class: 'faint' });
    const checkKey = async () => { const r = await window.bt.quickKeyStatus(); status.textContent = S.quickTerminalEnabled ? (r.registered ? `Active: ${r.registered}` : 'That key is taken by another app. Pick another.') : ''; };
    body.append(h('h2', null, 'Quick terminal'), h('p', { class: 'lead' }, 'A small terminal in the bottom-right corner of your screen, from any app, in the folder you were in. Esc hides it when nothing is running.'),
      h('div', { class: 'card' },
        row('Enable quick terminal', null, sw(S.quickTerminalEnabled, v => { set('quickTerminalEnabled', v); setTimeout(checkKey, 400); })),
        row('Global key', status, keyIn)));
    checkKey();
  } else if (S_ === 'notifications') {
    const secs = h('input', { type: 'number', min: 1, max: 3600, value: S.notifyAfterSeconds || 10, style: 'width:80px' });
    secs.addEventListener('change', () => set('notifyAfterSeconds', Math.max(1, +secs.value || 10)));
    body.append(h('h2', null, 'Notifications'), h('p', { class: 'lead' }, 'Know when a long command finishes in a tab you are not looking at.'),
      h('div', { class: 'card' },
        row('Notify when a long command finishes', 'Only when the tab is not on screen, or Better Terminal is in the background.', sw(S.notifyLongCommands, v => set('notifyLongCommands', v))),
        row('Long means at least (seconds)', null, secs)));
  } else if (S_ === 'templates') {
    const card = h('div', { class: 'card' });
    if (!S.templates.length) card.append(h('div', { class: 'empty' }, 'No templates yet. Right-click a workspace ▸ Save as template.'));
    for (const t of S.templates) {
      card.append(h('div', { class: 'list-row' }, h('span', { class: 'ws-badge', style: `background:${t.colorHex || '#0A84FF'}` }, (t.name[0] || 'T').toUpperCase()),
        h('span', { class: 'l' }, h('b', null, t.name), h('span', { class: 'faint' }, `  ${L.label(t.layout)} · ${t.tabs.length} tab${t.tabs.length === 1 ? '' : 's'}`)),
        h('button', { class: 'btn small primary', onclick: () => openTemplate(t) }, 'Open'),
        h('button', { class: 'icon-btn', title: 'Delete', html: icon('trash', 14), onclick: () => { S.templates = S.templates.filter(x => x !== t); commit({ light: true }); renderSettings(); } })));
      t.tabs.forEach((tb, i) => {
        const cwdIn = h('input', { type: 'text', value: tb.cwd, style: 'flex:1;min-width:0', spellcheck: 'false' });
        const cmdIn = h('input', { type: 'text', value: tb.command || '', placeholder: 'Startup command (optional)', style: 'flex:1;min-width:0', spellcheck: 'false' });
        cwdIn.addEventListener('change', () => { tb.cwd = cwdIn.value.trim(); save(); });
        cmdIn.addEventListener('change', () => { tb.command = cmdIn.value; save(); });
        card.append(h('div', { class: 'list-row', style: 'padding-left:48px;gap:8px' }, h('span', { class: 'faint' }, `${i + 1}`), cwdIn,
          h('button', { class: 'icon-btn', title: 'Choose folder', html: icon('folder', 14), onclick: async () => { const f = await window.bt.pickFolder(tb.cwd); if (f) { tb.cwd = f; cwdIn.value = f; save(); } } }), cmdIn));
      });
    }
    body.append(h('h2', null, 'Workspace templates'), h('p', { class: 'lead' }, 'A layout, folders and startup commands you can open in one click (also from Ctrl+Shift+K).'), card,
      h('button', { class: 'btn', onclick: () => saveTemplate() }, 'Save current workspace as template…'));
  } else if (S_ === 'commands') {
    const card = h('div', { class: 'card' });
    if (!S.savedCommands.length) card.append(h('div', { class: 'empty' }, 'No saved commands. Add one below, or right-click a command in History.'));
    S.savedCommands.forEach((s, i) => {
      const nameIn = h('input', { type: 'text', value: s.name || '', placeholder: 'Name (optional)', style: 'width:160px' });
      nameIn.addEventListener('change', () => { s.name = nameIn.value; save(); });
      card.append(h('div', { class: 'list-row' }, h('code', { class: 'l' }, s.command), nameIn,
        h('button', { class: 'icon-btn', title: 'Move up', html: icon('up', 14), onclick: () => { if (i > 0) { S.savedCommands.splice(i - 1, 0, S.savedCommands.splice(i, 1)[0]); save(); renderSettings(); } } }),
        h('button', { class: 'icon-btn', title: 'Delete', html: icon('trash', 14), onclick: () => { S.savedCommands.splice(i, 1); save(); renderSettings(); } })));
    });
    const add = h('input', { type: 'text', placeholder: 'Add a command…', style: 'flex:1', spellcheck: 'false' });
    add.addEventListener('keydown', e => { if (e.key === 'Enter' && add.value.trim()) { ST.toggleSaved(S, add.value); save(); renderSettings(); } });
    card.append(h('div', { class: 'list-row' }, add));
    body.append(h('h2', null, 'Saved commands'), h('p', { class: 'lead' }, 'Run them from Ctrl+Shift+K: press → twice. They run in whichever terminal has focus.'), card);
  } else if (S_ === 'aliases') {
    const card = h('div', { class: 'card' });
    const okName = n => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(n);
    if (!S.shortcuts.length) card.append(h('div', { class: 'empty' }, 'No command shortcuts yet. Add one below, e.g. gpush → git push origin main.'));
    S.shortcuts.forEach((x, i) => {
      const nameIn = h('input', { type: 'text', value: x.name, spellcheck: 'false', style: 'width:130px;font-family:var(--mono,monospace)' });
      const cmdIn = h('input', { type: 'text', value: x.command, spellcheck: 'false', style: 'flex:1;font-family:var(--mono,monospace)' });
      nameIn.addEventListener('change', () => { const v = nameIn.value.trim(); if (!okName(v) || S.shortcuts.some(y => y !== x && y.name === v)) { nameIn.value = x.name; toast('Use letters, digits, _ . - and a unique name'); return; } x.name = v; save(); });
      cmdIn.addEventListener('change', () => { const v = cmdIn.value.trim(); if (!v) { cmdIn.value = x.command; return; } x.command = v; save(); });
      card.append(h('div', { class: 'list-row' }, nameIn, h('span', { class: 'faint' }, '→'), cmdIn,
        h('button', { class: 'icon-btn', title: 'Delete', html: icon('trash', 14), onclick: () => { S.shortcuts.splice(i, 1); save(); renderSettings(); } })));
    });
    const nIn = h('input', { type: 'text', placeholder: 'gpush', spellcheck: 'false', style: 'width:130px' });
    const cIn = h('input', { type: 'text', placeholder: 'git push origin main', spellcheck: 'false', style: 'flex:1' });
    const addIt = () => {
      const n = nIn.value.trim(), c = cIn.value.trim();
      if (!n || !c) return;
      if (!okName(n)) return toast('Use letters, digits, _ . - for the name');
      if (S.shortcuts.some(y => y.name === n)) return toast('That name is already used');
      S.shortcuts.push({ id: ST.uuid ? ST.uuid() : crypto.randomUUID().toUpperCase(), name: n, command: c }); save(); renderSettings();
    };
    cIn.addEventListener('keydown', e => { if (e.key === 'Enter') addIt(); });
    nIn.addEventListener('keydown', e => { if (e.key === 'Enter') addIt(); });
    card.append(h('div', { class: 'list-row' }, nIn, h('span', { class: 'faint' }, '→'), cIn, h('button', { class: 'btn small', onclick: addIt }, 'Add')));
    body.append(h('h2', null, 'Command shortcuts'), h('p', { class: 'lead' }, 'Type a short name instead of a long command. Works in zsh, bash, fish and PowerShell; extra arguments are passed along. Applies to terminals you open next. Included in Export / Import.'), card);
  } else if (S_ === 'data') {
    const settingsPathText = (await window.bt.settingsPath()) + ' — edit it in any editor; changes apply right away.';
    body.append(h('h2', null, 'Data'), h('p', { class: 'lead' }, 'Everything stays on this computer. No account, no telemetry; the only network call is the update check.'),
      h('div', { class: 'card' },
        row('Data folder', INFO.dataDir, h('button', { class: 'btn small', onclick: () => window.bt.openPath(INFO.dataDir) }, 'Open')),
        row('Settings file', settingsPathText, h('span', { style: 'display:flex;gap:8px' }, h('button', { class: 'btn small', onclick: () => window.bt.revealSettings() }, 'Show'))),
        row('Export', 'Workspaces, templates, themes, saved commands, settings and history in one file.', h('button', { class: 'btn small', onclick: async () => { saveNow(); const r = await window.bt.exportData(); if (r.ok) toast('Exported'); } }, 'Export…')),
        row('Import', 'Replaces your workspaces and settings with the file’s. Running shells restart.', h('button', { class: 'btn small', onclick: importData }, 'Import…')),
        row('Clear saved terminal text', null, h('button', { class: 'btn small danger', onclick: async () => { await window.bt.snapDelete(null); toast('Cleared'); } }, 'Clear')),
        row('Clear all command history', null, h('button', { class: 'btn small danger', onclick: async () => {
          if (await window.bt.confirm({ message: 'Clear the history of every tab?', ok: 'Clear' })) { await window.bt.historyClear(null); for (const p of terms.values()) p.history = []; toast('Cleared'); }
        } }, 'Clear'))));
  } else if (S_ === 'updates') {
    const u = updateInfo;
    const text = { idle: 'Not checked yet.', checking: 'Checking…', current: 'You have the latest version.', downloading: `Downloading ${u.version || ''}${u.percent != null ? ` (${u.percent}%)` : ''}…`,
      ready: `Version ${u.version} is ready. It installs when you restart.`, available: `Version ${u.version} is available. Download it and install it with your package manager.`, error: `Could not update: ${u.message || ''}`, disabled: u.message || 'Updates are off.' }[u.status] || '';
    body.append(h('h2', null, 'Updates'), h('p', { class: 'lead' }, 'Better Terminal checks GitHub for new versions and installs them when you restart. (.deb and .rpm installs may need your package manager or a new download.)'),
      h('div', { class: 'card' },
        row(`Version ${INFO.version}`, text, h('span', { style: 'display:flex;gap:8px' },
          u.status === 'ready' ? h('button', { class: 'btn small primary', onclick: () => window.bt.installUpdate() }, 'Restart and update')
            : u.status === 'available' ? h('button', { class: 'btn small primary', onclick: () => window.bt.openExternal(u.url || 'https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest') }, 'Download')
            : h('button', { class: 'btn small', onclick: () => window.bt.checkUpdates() }, 'Check now'),
          h('button', { class: 'btn small', onclick: () => window.bt.openExternal('https://github.com/mohitkap12-a11y/Better-Terminal/releases') }, 'Releases'))),
        row('Channel', 'Beta gets preview builds first.', select([['stable', 'Stable'], ['beta', 'Beta']], S.updateChannel, v => { set('updateChannel', v); window.bt.checkUpdates(); }))));
  } else if (S_ === 'shortcuts') {
    const card = h('div', { class: 'card' });
    for (const [title, items] of SHORTCUTS) {
      card.append(h('div', { class: 'card-h' }, title));
      for (const [name, keys] of items) card.append(h('div', { class: 'list-row' }, h('span', { class: 'l' }, name), h('kbd', null, keys)));
    }
    body.append(h('h2', null, 'Shortcuts'), h('p', { class: 'lead' }, 'The macOS ⌘ shortcuts are Ctrl+Shift here, so Ctrl+C and friends still reach your shell.'), card);
  } else if (S_ === 'about') {
    const link = (t, u) => h('a', { href: '#', onclick: e => { e.preventDefault(); window.bt.openExternal(u); } }, t);
    body.append(h('h2', null, 'Better Terminal'), h('p', { class: 'lead' }, `Version ${INFO.version} for ${isWin() ? 'Windows' : 'Linux'}. Free and open source (MIT).`),
      h('div', { class: 'card' },
        h('div', { class: 'list-row' }, h('span', { class: 'l' }, 'Website and documentation'), link('Open', 'https://mohitkap12-a11y.github.io/Better-Terminal/')),
        h('div', { class: 'list-row' }, h('span', { class: 'l' }, 'Source code and issues'), link('GitHub', 'https://github.com/mohitkap12-a11y/Better-Terminal')),
        h('div', { class: 'list-row' }, h('span', { class: 'l' }, 'Built with xterm.js, node-pty and Electron'), link('Licences', 'https://github.com/mohitkap12-a11y/Better-Terminal/blob/main/THIRD_PARTY_NOTICES.md'))));
  }
  body.scrollTop = scroll;
}
async function importThemes() {
  const files = await window.bt.openThemes();
  let n = 0;
  for (const f of files) {
    const t = TH.parse(f.text, f.name);
    if (!t) { toast(`Could not read ${f.name}`); continue; }
    const dup = S.customThemes.find(c => c.name === t.name && c.background === t.background && c.foreground === t.foreground);
    if (dup) { S.themeID = 'custom-' + dup.id; continue; }
    S.customThemes.push(t); S.themeID = 'custom-' + t.id; n++;
  }
  if (files.length) { applyTheme(); commit({ light: true }); renderSettings(); if (n) toast(`Imported ${n} theme${n === 1 ? '' : 's'}`); }
}
async function importData() {
  const r = await window.bt.importData();
  if (!r.ok) { if (r.error) toast(r.error); return; }
  if (!(await window.bt.confirm({ message: 'Replace your workspaces and settings?', detail: 'Running shells restart. Imported startup commands are not run.', ok: 'Import' }))) return;
  const s = ST.normalize(r.state, INFO.home);
  for (const w of s.workspaces) for (const t of w.tabs) { t.startupCommand = null; if (t.cwd && !/^([A-Za-z]:\\|\/)/.test(t.cwd)) t.cwd = INFO.home; }
  for (const [id, entries] of Object.entries(r.history || {})) await window.bt.historyReplace(id, entries);
  S = s;
  saveNow();
  setTimeout(() => location.reload(), 300);
}

// ==================================================================== events from main
window.bt.onData((id, d) => { const p = QUICK ? (quickPane && quickPane.id === id ? quickPane : null) : terms.get(id); if (p) p.term.write(d); });
window.bt.onExit((id, code) => {
  const p = QUICK ? quickPane : terms.get(id);
  if (!p || p.id !== id) return;
  p.spawned = false; p.running = false;
  p.term.write(`\r\n\x1b[2m[process exited${code ? ` with code ${code}` : ''}]\x1b[0m\r\n`);
  p.showExited(code);
  renderSoon();
});
window.bt.onShellEvent((id, ev) => { const p = QUICK ? quickPane : terms.get(id); if (p && p.id === id) p.onShellEvent(ev); });
window.bt.onSettingsFile(m => {
  if (m.error) { toast('settings.json: ' + m.error); return; }
  if (!m.state || QUICK) return;
  // Take the edited settings, keep the workspaces and tabs as they are in the window.
  for (const k of m.changed) S[k] = m.state[k];
  applyTheme(); render(); if (route === 'settings') renderSettings();
  toast('Settings reloaded from settings.json');
});
window.bt.onSystemTheme(d => { systemDark = d; applyTheme(); if (route === 'settings') renderSettings(); });
window.bt.onUpdate(u => { updateInfo = u; if (route === 'settings' && settingsSection === 'updates') renderSettings(); if (u.status === 'ready') toast(`Update ${u.version} ready: it installs when you restart`); if (u.status === 'available') toast(`Version ${u.version} is available (Settings ▸ Updates)`); });
window.bt.onBeforeClose(async bounds => {
  if (!QUICK) {
    const running = [...terms.values()].filter(p => p.running);
    if (running.length && S.confirmCloseRunning) {
      window.bt.closeOk('wait');
      const ok = await window.bt.confirm({ message: 'Quit Better Terminal?', detail: `${running.length} command${running.length === 1 ? ' is' : 's are'} still running and will be stopped.`, ok: 'Quit' });
      if (!ok) { window.bt.closeOk(true); return; }
    }
    S.windowBounds = bounds;
    persistSnapshots();
    saveNow();
  }
  window.bt.closeOk(false);
});
function persistSnapshots() {
  if (!S.restoreTerminalText) return;
  for (const p of terms.values()) { const s = p.snapshot(); if (s) window.bt.snapSave(p.id, s); }
}
window.addEventListener('resize', () => allPanes().forEach(p => p.fitSoon()));

// ==================================================================== quick terminal window
let quickPane = null;
async function startQuick() {
  document.body.classList.add('quick');
  const cwd = await window.bt.quickCwd();
  const tab = ST.newTab(cwd || INFO.home, 'Quick Terminal');
  tab.id = 'QUICK-' + tab.id;
  quickPane = new Pane(tab, { quick: true });
  const grid = $('#grid');
  grid.style.gridTemplateColumns = '1fr'; grid.style.gridTemplateRows = '1fr';
  grid.append(quickPane.el);
  quickPane.open();
  await quickPane.start({ restore: false });
  window.bt.onQuickShown(async newCwd => {
    S = await window.bt.loadState(); applyTheme();
    if (newCwd && newCwd !== quickPane.tab.cwd && quickPane.spawned && !quickPane.running && quickPane.kind !== 'other') {
      const q = quickPane.kind === 'pwsh' ? `Set-Location -LiteralPath '${newCwd.replace(/'/g, "''")}'` : `cd -- ${quotePath(newCwd)}`;
      quickPane.run(q);
    }
    setTimeout(() => { quickPane.fitSoon(); quickPane.term.focus(); }, 30);
  });
  quickPane.term.focus();
}

// ==================================================================== smoke test (CI: --smoke-test <file>)
function smokeTest() {
  const results = [];
  let done = false, sawHistory = false;
  const finish = () => {
    if (done) return; done = true;
    const ok = results.every(r => r.startsWith('PASS'));
    window.bt.smokeResult((ok ? 'PASS' : 'FAIL') + '\n' + results.join('\n'));
  };
  window.__smoke = { onEntry: e => { if (/BT_SMOKE/.test(e.command)) sawHistory = true; } };
  setTimeout(() => {
    const p = activePane();
    if (!p || !p.spawned) { results.push('FAIL no shell started'); finish(); return; }
    const cmd = p.kind === 'pwsh' ? 'echo ("BT_SMOKE_" + (40+2))' : 'echo BT_SMOKE_$((40+2))';
    p.write(cmd + '\r');
    const t0 = Date.now();
    const poll = setInterval(() => {
      const buf = p.term.buffer.active;
      let text = '';
      for (let i = 0; i < buf.length; i++) { const l = buf.getLine(i); if (l) text += l.translateToString(true) + '\n'; }
      const out = /BT_SMOKE_42/.test(text);
      const needHistory = p.kind !== 'other';
      if ((out && (sawHistory || !needHistory)) || Date.now() - t0 > 20000) {
        clearInterval(poll);
        results.push((out ? 'PASS' : 'FAIL') + ` terminal output (${p.kind})`);
        if (needHistory) results.push((sawHistory ? 'PASS' : 'FAIL') + ' history captured');
        results.push((ws().tabs.length >= 1 ? 'PASS' : 'FAIL') + ' workspace state');
        split('right');
        setTimeout(() => { results.push((ws().tabs.length >= 2 && terms.get(activeTab().id).spawned ? 'PASS' : 'FAIL') + ' split pane'); finish(); }, 2500);
      }
    }, 200);
  }, 2500);
}

// ==================================================================== start
(async function start() {
  INFO = await window.bt.info();
  systemDark = INFO.dark;
  document.body.classList.add(INFO.platform === 'win32' ? 'win' : 'linux');
  S = await window.bt.loadState();
  applyTheme();
  if (QUICK) { startQuick(); return; }
  if (INFO.smoke) { S.restoreTerminalText = false; }
  window.bt.prune(S.workspaces.flatMap(w => w.tabs.map(t => t.id)));
  render();
  // Start every tab's shell (workspaces in the background keep running, like the macOS app).
  for (const w of S.workspaces) for (const t of w.tabs) paneFor(t);
  render();
  focusTab(activeTab().id);
  updateInfo = await window.bt.updateState();
  setInterval(persistSnapshots, 30000);
  if (INFO.smoke) smokeTest();
  else if (!S.seenWalkthrough) setTimeout(walkthrough, 600);
})();
