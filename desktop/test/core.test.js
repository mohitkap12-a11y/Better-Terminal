const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os'), fs = require('fs'), path = require('path');
const L = require('../src/core/layout');
const TH = require('../src/core/themes');
const PR = require('../src/core/prompt');
const ST = require('../src/core/state');
const TR = require('../src/core/tracker');
const Shell = require('../src/core/shell');

test('layout: effective shrinks along the long side', () => {
  assert.deepEqual(L.effective(L.make(1, 6), 5), { rows: 1, columns: 5 });
  assert.deepEqual(L.effective(L.make(1, 6), 2), { rows: 1, columns: 2 });
  assert.deepEqual(L.effective(L.make(2, 2), 3), { rows: 2, columns: 2 });
  assert.deepEqual(L.effective(L.make(2, 2), 9), { rows: 2, columns: 2 });
  assert.deepEqual(L.make(0, 99), { rows: 1, columns: 6 });
});
test('layout: growing and neighbours', () => {
  assert.deepEqual(L.growing(L.make(1, 1), 2, 'right'), { rows: 1, columns: 2 });
  assert.deepEqual(L.growing(L.make(1, 1), 2, 'down'), { rows: 2, columns: 1 });
  assert.deepEqual(L.growing(L.make(2, 2), 5, 'right'), { rows: 2, columns: 3 });
  const g = L.make(2, 3);
  assert.equal(L.neighbor(g, 0, 'right', 5), 1);
  assert.equal(L.neighbor(g, 2, 'right', 5), null);
  assert.equal(L.neighbor(g, 2, 'down', 5), 4); // short last row
  assert.equal(L.neighbor(g, 4, 'up', 5), 1);
  assert.equal(L.rowsNeeded(L.make(1, 2), 5), 3);
});
test('themes: hex, import, xterm theme', () => {
  assert.equal(TH.normalizeHex('#abc'), '#AABBCC');
  assert.equal(TH.normalizeHex('0x1e1e2e'), '#1E1E2E');
  assert.equal(TH.normalizeHex('rgb:ff/00/7f'), '#FF007F');
  assert.equal(TH.normalizeHex('nope'), null);
  const ghostty = 'background = #1e1e2e\nforeground = #cdd6f4\n' + Array.from({ length: 16 }, (_, i) => `palette = ${i}=#0000${(i + 16).toString(16)}`).join('\n');
  const g = TH.parse(ghostty, 'G');
  assert.equal(g.background, '#1E1E2E'); assert.equal(g.ansi.length, 16); assert.equal(g.accent, '#000014');
  const kitty = TH.parse('background #000000\nforeground #ffffff\ncolor4 #0000ff', 'K');
  assert.equal(kitty.accent, '#0000FF'); assert.equal(kitty.ansi.length, 0);
  const plist = `<?xml version="1.0"?><plist><dict>
    <key>Background Color</key><dict><key>Blue Component</key><real>0</real><key>Green Component</key><real>0</real><key>Red Component</key><real>0</real></dict>
    <key>Foreground Color</key><dict><key>Blue Component</key><real>1</real><key>Green Component</key><real>1</real><key>Red Component</key><real>1</real></dict>
  </dict></plist>`;
  const it = TH.parse(plist, 'I');
  assert.equal(it.background, '#000000'); assert.equal(it.foreground, '#FFFFFF');
  const custom = TH.fromCustom(it);
  assert.ok(custom.isDark);
  const xt = TH.xtermTheme(TH.all.find(t => t.id === 'dracula'), 'dark');
  assert.equal(xt.background, '#282A36'); assert.equal(xt.brightWhite, '#FFFFFF');
  assert.equal(new Set(TH.all.map(t => t.id)).size, TH.all.length);
});
test('prompt payloads never execute or break out of a paste', () => {
  assert.equal(PR.sanitize('a\x1b[201~b\r\nc\x07'), 'a[201~b\nc');
  assert.equal(PR.insertPayload('ls', false), '\x15ls');
  assert.equal(PR.insertPayload('a\nb', true), '\x15\x1b[200~a\nb\x1b[201~');
  assert.equal(PR.insertPayload('a\n b \n', false), '\x15a; b');
  assert.equal(PR.runPayload('ls', false, false), 'ls\r');
});
test('state: normalize, tabs, split, move, templates', () => {
  const s = ST.normalize({ workspaces: [{ name: 'X', tabs: [] }, 'junk'], themeMode: 'weird', terminalFontSize: 99 }, '/home/u');
  assert.equal(s.workspaces.length, 1);
  assert.equal(s.workspaces[0].tabs.length, 1);
  assert.equal(s.themeMode, 'system'); assert.equal(s.terminalFontSize, 32);
  const w = s.workspaces[0];
  const t2 = ST.split(w, 'right');
  assert.equal(w.tabs.length, 2); assert.equal(w.activeTabID, t2.id); assert.deepEqual(w.layout, { rows: 1, columns: 2 });
  const w2 = ST.newWorkspace('B', '/tmp'); s.workspaces.push(w2);
  assert.ok(ST.moveTab(s, t2.id, w2.id, null, '/home/u'));
  assert.equal(w.tabs.length, 1); assert.equal(w2.tabs.length, 2);
  assert.ok(ST.moveWorkspace(s, w2.id, w.id)); assert.equal(s.workspaces[0], w2);
  const tpl = ST.templateFrom(w2, 'T'); tpl.tabs[0].command = 'npm start';
  const w3 = ST.workspaceFrom(tpl, '/home/u', 2);
  assert.equal(w3.tabs.length, 2); assert.equal(w3.tabs[0].startupCommand, 'npm start'); assert.equal(w3.tabs[1].startupCommand, null);
  assert.equal(ST.toggleSaved(s, ' ls '), true); assert.equal(s.savedCommands[0].command, 'ls'); assert.equal(ST.toggleSaved(s, 'ls'), false);
  ST.closeTab(w2, w2.activeTabID); assert.equal(w2.tabs.length, 1);
});
test('state: reads a macOS state file', () => {
  const mac = { version: 2, activeWorkspaceID: 'A', themeID: 'nord', themeMode: 'dark', workspaces: [{ id: 'A', name: 'Main', symbol: 'terminal', colorHex: '#0A84FF', layout: { rows: 2, columns: 2 }, activeTabID: 'T', tabs: [{ id: 'T', title: 'api', cwd: '/Users/me/api', shell: '/bin/zsh', hasCustomTitle: true }] }] };
  const s = ST.normalize(mac, '/home/u');
  assert.equal(s.workspaces[0].tabs[0].title, 'api');
  for (const [mac, acc] of [['ctrlGrave', 'Control+`'], ['optionSpace', 'Alt+Space'], ['ctrlOptionSpace', 'Control+Alt+Space'], ['f12', 'F12']])
    assert.equal(ST.normalize({ quickTerminalHotkey: mac }, '/h').quickTerminalHotkey, acc);
  assert.equal(ST.normalize({ quickTerminalHotkey: 'Alt+F1' }, '/h').quickTerminalHotkey, 'Alt+F1');
  assert.equal(ST.normalize({}, '/h').quickTerminalHotkey, 'Control+`'); assert.deepEqual(s.workspaces[0].layout, { rows: 2, columns: 2 }); assert.equal(s.themeID, 'nord');
});
test('tracker and history search', () => {
  const t = new TR.CommandTracker('/x');
  assert.equal(t.finished(0), null);
  t.started('  '); assert.equal(t.isRunning, false);
  t.started('make', 1000); assert.equal(t.isRunning, true);
  const e = t.finished(2, 3500);
  assert.equal(e.command, 'make'); assert.equal(e.duration, 2.5); assert.equal(e.exitCode, 2); assert.equal(e.cwd, '/x');
  const list = [{ command: 'ls' }, { command: 'git status' }, { command: 'ls' }];
  assert.deepEqual(TR.search(list, '').map(x => x.command), ['ls', 'git status']);
  assert.deepEqual(TR.search(list, 'GIT').map(x => x.command), ['git status']);
  assert.equal(TR.parseJSONL('{"command":"a"}\n{"comm\n\n{"command":"b"}').length, 2);
});
test('shell: kinds, launch specs, events', () => {
  assert.equal(Shell.kind('/usr/bin/zsh'), 'zsh');
  assert.equal(Shell.kind('C:\\Program Files\\Git\\bin\\bash.exe'), 'bash');
  assert.equal(Shell.kind('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'), 'pwsh');
  assert.equal(Shell.kind('cmd.exe'), 'other');
  const bash = Shell.launchSpec({ shell: '/bin/bash', cwd: '/w', baseEnv: { HOME: '/h' }, integrationDir: '/i', eventFile: '/e', platform: 'linux' });
  assert.deepEqual(bash.args, ['--rcfile', '/i/bash/bashrc.sh', '-i']); assert.equal(bash.env.BT_EVENT_FILE, '/e'); assert.equal(bash.env.TERM, 'xterm-256color');
  const zsh = Shell.launchSpec({ shell: '/bin/zsh', cwd: '/w', baseEnv: { HOME: '/h' }, integrationDir: '/i', eventFile: '/e', platform: 'linux' });
  assert.equal(zsh.env.ZDOTDIR, '/i/zsh'); assert.equal(zsh.env.BT_USER_ZDOTDIR, '/h');
  const gitbash = Shell.launchSpec({ shell: 'C:\\Git\\bin\\bash.exe', cwd: 'C:\\w', baseEnv: {}, integrationDir: 'C:\\i', eventFile: 'C:\\e\\x.events', platform: 'win32' });
  assert.equal(gitbash.env.BT_EVENT_FILE, 'C:/e/x.events');
  assert.equal(gitbash.args[1], 'C:/i/bash/bashrc.sh');
  const ps = Shell.launchSpec({ shell: 'pwsh.exe', cwd: 'C:\\w', baseEnv: {}, integrationDir: "C:\\it's", eventFile: 'C:\\e', platform: 'win32' });
  assert.ok(ps.args.includes('-NoExit')); assert.equal(ps.args[ps.args.length - 1], ". 'C:\\it''s\\pwsh\\bt.ps1'"); assert.equal(ps.env.BT_EVENT_FILE, 'C:\\e');
  const b64 = s => Buffer.from(s).toString('base64');
  assert.deepEqual(Shell.parseEvent('S\t' + b64('echo hi')), { type: 'start', command: 'echo hi' });
  assert.deepEqual(Shell.parseEvent('D\t1\r'), { type: 'finish', exit: 1 });
  assert.deepEqual(Shell.parseEvent('C\t' + b64('/tmp')), { type: 'cwd', cwd: '/tmp' });
  assert.equal(Shell.parseEvent('garbage'), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-'));
  Shell.install(dir);
  for (const f of ['zsh/.zshrc', 'bash/bashrc.sh', 'fish/bt.fish', 'pwsh/bt.ps1']) assert.ok(fs.statSync(path.join(dir, f)).size > 100, f);
});

test('git branchFor reads HEAD, worktree files and detached heads', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const { branchFor } = require('../src/core/git');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'btgit-'));
  fs.mkdirSync(path.join(root, '.git')); fs.mkdirSync(path.join(root, 'a', 'b'), { recursive: true });
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/feature/x\n');
  assert.equal(branchFor(path.join(root, 'a', 'b')), 'feature/x');
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  assert.equal(branchFor(root), 'main');
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), 'abcdef1234567890\n');
  assert.equal(branchFor(root), 'abcdef1');
  const wt = path.join(root, 'wt'); fs.mkdirSync(wt); fs.mkdirSync(path.join(root, 'gd'));
  fs.writeFileSync(path.join(wt, '.git'), 'gitdir: ../gd\n'); fs.writeFileSync(path.join(root, 'gd', 'HEAD'), 'ref: refs/heads/wtb\n');
  assert.equal(branchFor(wt), 'wtb');
  assert.equal(branchFor(fs.mkdtempSync(path.join(os.tmpdir(), 'btnogit-'))), null);
});

const Ssh = require('../src/core/ssh');
const SF = require('../src/core/settingsfile');
const Ver = require('../src/core/version');

test('ssh: command line and validation', () => {
  assert.equal(Ssh.command({ host: 'example.com' }), 'ssh example.com');
  assert.equal(Ssh.command({ host: 'h', user: 'me', port: '2222', identityFile: '~/.ssh/id ed' }), "ssh -p 2222 -i '~/.ssh/id ed' me@h");
  assert.equal(Ssh.command({ host: 'h', identityFile: 'C:\\Users\\me\\key file' }, true), 'ssh -i "C:\\Users\\me\\key file" h');
  assert.equal(Ssh.command({ host: 'h', extraArgs: '-J jump\n' }), 'ssh -J jump h');
  // a synced settings file must not be able to run local commands
  for (const identityFile of ['$(calc)', '`x`', 'a";calc;"', "a'b", 'a;b', 'a|b', 'a&b', '%COMSPEC%', 'a>b'])
    for (const win of [false, true]) assert.equal(Ssh.command({ host: 'h', identityFile }, win), null, identityFile);
  for (const extraArgs of ['-J a;calc', '-o ProxyCommand=calc', '-oLocalCommand=x', '$(x)', '-L 1:h:2 && calc', '`x`']) assert.equal(Ssh.command({ host: 'h', extraArgs }), null, extraArgs);
  assert.equal(Ssh.command({ host: 'h', extraArgs: '-L 8080:localhost:80 -A' }), 'ssh -L 8080:localhost:80 -A h');
  // injection and option smuggling are refused
  for (const host of ['a;rm -rf /', '-oProxyCommand=x', 'a b', '$(x)', '']) assert.equal(Ssh.command({ host }), null, host);
  assert.equal(Ssh.command({ host: 'h', user: '-x' }), null);
  assert.equal(Ssh.command({ host: 'h', user: 'a;b' }), null);
  assert.equal(Ssh.normalize({ host: 'h', port: '99999' }).port, null);
  assert.equal(Ssh.normalize({ host: 'h', user: 'u' }).name, 'u@h');
});
test('ssh: ~/.ssh/config hosts', () => {
  const hosts = Ssh.parseConfig(`# c\nHost web db\n  HostName 10.0.0.1\n  User deploy\n  Port 2200\nHost *\n  ForwardAgent yes\nHost git.example !bad *.x\n  IdentityFile ~/.ssh/git\nMatch host foo\n  User no\n`);
  assert.deepEqual(hosts.map(h => h.alias), ['web', 'db', 'git.example']);
  assert.equal(hosts[0].user, 'deploy'); assert.equal(hosts[1].port, 2200); assert.equal(hosts[2].identityFile, '~/.ssh/git');
  assert.equal(Ssh.command(Ssh.fromConfigHost(hosts[0])), 'ssh web');
});
test('settings file: parse, validate, apply, paths', () => {
  const ok = SF.parse('{"terminalFontSize": 15, "themeMode": "dark", "fontLigatures": true, "bogus": 1}');
  assert.deepEqual(ok.values, { terminalFontSize: 15, themeMode: 'dark', fontLigatures: true });
  assert.deepEqual(ok.ignored, ['bogus']);
  const bad = SF.parse('{"terminalFontSize": 999, "themeMode": "neon", "shellPath": "/bin/zsh"}');
  assert.deepEqual(bad.values, { shellPath: '/bin/zsh' }); assert.equal(bad.errors.length, 2);
  assert.equal(SF.parse('{oops').values, null);
  assert.equal(SF.parse('[1]').values, null);
  const st = ST.normalize({}, '/h');
  assert.deepEqual(SF.apply(st, ok.values), ['terminalFontSize', 'themeMode', 'fontLigatures']);
  assert.deepEqual(SF.apply(st, ok.values), []);
  assert.deepEqual(SF.parse(SF.serialize(st)).values, SF.extract(st)); // round trip
  assert.equal(SF.filePath('linux', {}, '/home/u'), '/home/u/.config/better-terminal/settings.json');
  assert.equal(SF.filePath('linux', { XDG_CONFIG_HOME: '/x' }, '/home/u'), '/x/better-terminal/settings.json');
  assert.equal(SF.filePath('win32', { APPDATA: 'C:\\A' }, 'C:\\U').replace(/\\/g, '/'), 'C:/A/better-terminal/settings.json');
  assert.equal(SF.filePath('linux', {}, '/h', '/data').replace(/\\/g, '/'), '/data/settings.json');
});
test('settings file: written file reads back and survives edits', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-set-')), f = path.join(dir, 'sub', 'settings.json');
  const st = ST.normalize({ terminalFontSize: 17 }, '/h');
  SF.writeFile(f, SF.serialize(st));
  assert.equal(SF.parse(fs.readFileSync(f, 'utf8')).values.terminalFontSize, 17);
  fs.rmSync(dir, { recursive: true });
});
test('state: new defaults', () => {
  const s = ST.normalize({}, '/h');
  assert.equal(s.fontLigatures, false); assert.equal(s.inlineImages, true); assert.equal(s.sshReconnect, true); assert.deepEqual(s.sshProfiles, []);
  assert.deepEqual(ST.normalize({ sshProfiles: 'x' }, '/h').sshProfiles, []);
});
test('version: newer check for the .deb/.rpm update notice', () => {
  assert.ok(Ver.isNewer('0.5.0', '0.4.2')); assert.ok(Ver.isNewer('v1.0.0', '0.9.9')); assert.ok(Ver.isNewer('0.4.10', '0.4.9'));
  assert.ok(!Ver.isNewer('0.4.2', '0.4.2')); assert.ok(!Ver.isNewer('0.4.1', '0.4.2')); assert.ok(!Ver.isNewer('junk', '0.4.2'));
  assert.ok(Ver.isNewer('0.5.0', '0.5.0-beta.1')); assert.ok(!Ver.isNewer('0.5.0-beta.1', '0.5.0'));
});

test('shell: command shortcuts render per shell and skip invalid names', () => {
  const list = [{ name: 'gpush', command: "git push origin 'main'" }, { name: 'bad name', command: 'x' }, { name: 'e', command: '' }];
  assert.equal(Shell.renderShortcuts('bash', list), "alias gpush='git push origin '\\''main'\\'''\n");
  assert.match(Shell.renderShortcuts('pwsh', list), /function global:gpush \{ git push origin 'main' @args \}/);
  assert.doesNotMatch(Shell.renderShortcuts('zsh', list), /bad name/);
  assert.equal(Shell.renderShortcuts('other', list), '');
});
