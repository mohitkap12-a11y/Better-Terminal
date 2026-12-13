// Plugins: a folder with plugin.json and the scripts it names. Same format as the Mac app
// (Sources/BetterTerminalCore/Plugins.swift).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const MAX_ITEMS = 200, MAX_OUTPUT = 256 * 1024;

/** Reads one plugin folder, or null when it is not a usable plugin. */
function load(dir, bundled, platform = process.platform) {
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8')); } catch { return null; }
  if (!m || m.id !== path.basename(dir) || !/^[a-z0-9-]{1,40}$/.test(m.id) || typeof m.name !== 'string' || !m.name) return null;
  const script = s => {
    const name = s && s[platform === 'win32' ? 'windows' : 'unix'];
    if (typeof name !== 'string' || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(name)) return null;
    const file = path.join(dir, name);
    return fs.existsSync(file) ? file : null;
  };
  const list = script(m.list), finished = script(m.onCommandFinished);
  if (!list && !finished) return null;
  const settings = (Array.isArray(m.settings) ? m.settings : [])
    .filter(s => s && /^[a-z0-9_]{1,40}$/.test(s.key)).map(s => ({ key: s.key, label: String(s.label || s.key), type: s.type === 'bool' ? 'bool' : 'text' }));
  return { id: m.id, name: m.name, description: String(m.description || ''), list, finished, settings, bundled, order: Number.isFinite(m.order) ? m.order : 100 };
}

/** Sorted by `order`, then id. A folder the user added cannot replace a bundled plugin of the same id. */
function discover(bundledDir, userDir, platform = process.platform) {
  const out = [];
  for (const [root, bundled] of [[bundledDir, true], [userDir, false]]) {
    let names = [];
    try { names = fs.readdirSync(root).sort(); } catch { continue; }
    for (const n of names) {
      const p = load(path.join(root, n), bundled, platform);
      if (p && !out.some(x => x.id === p.id)) out.push(p);
    }
  }
  return out.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** `title <TAB> detail <TAB> command` per line; commands with control characters are dropped. */
function parse(output) {
  const items = [];
  for (const line of String(output || '').split('\n')) {
    const f = line.replace(/\r$/, '').split('\t');
    if (f.length !== 3 || !f[0] || !f[2].trim() || f[2].length > 1000 || f.some(x => /[\u0000-\u001f\u007f-\u009f]/.test(x))) continue;
    items.push({ title: f[0], detail: f[1], command: f[2] });
    if (items.length === MAX_ITEMS) break;
  }
  return items;
}

const settingsEnv = (plugin, values) => Object.fromEntries(plugin.settings.map(s => [`BT_SETTING_${s.key.toUpperCase()}`, String((values || {})[s.key] ?? '')]));

function commandEnv(e) {
  const command = String(e.command || ''), folder = String(e.cwd || '');
  return { BT_COMMAND: command, BT_COMMAND_JSON: JSON.stringify(command), BT_EXIT_CODE: String(e.exitCode ?? 0),
    BT_DURATION: String(Math.floor(e.duration || 0)), BT_FOLDER: folder, BT_FOLDER_JSON: JSON.stringify(folder) };
}

/** Runs a plugin script and resolves with what it printed. Stops it after `timeout` ms. */
function run(file, folder, extra = {}, timeout = 8000, platform = process.platform) {
  return new Promise(resolve => {
    let cwd = folder;
    try { if (!fs.statSync(cwd).isDirectory()) cwd = os.homedir(); } catch { cwd = os.homedir(); }
    const win = platform === 'win32';
    const [exe, args] = win
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
        `[Console]::OutputEncoding=[Text.Encoding]::UTF8; & '${file.replace(/'/g, "''")}'`]]
      : ['/bin/sh', [file]];
    let out = '', done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(timer); resolve(out); } };
    let child, timer;
    try {
      child = spawn(exe, args, { cwd, env: { ...process.env, ...extra, BT_CWD: cwd }, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    } catch { resolve(''); return; }
    timer = setTimeout(() => { child.kill(); finish(); }, timeout);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', d => { if (out.length < MAX_OUTPUT) out += d; });
    child.on('error', finish);
    child.on('close', finish);
  });
}

module.exports = { load, discover, parse, settingsEnv, commandEnv, run, MAX_ITEMS };
