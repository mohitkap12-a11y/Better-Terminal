// The settings file (~/.config/better-terminal/settings.json): the user-editable subset of the app state.
// Changes made in the file are applied while the app runs; changes made in the app are written back.
const fs = require('fs');
const os = require('os');
const path = require('path');

const T = { bool: v => typeof v === 'boolean', str: v => typeof v === 'string', arr: v => Array.isArray(v),
  num: (min, max) => v => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max, oneOf: (...a) => v => a.includes(v) };
const FIELDS = {
  themeMode: T.oneOf('system', 'light', 'dark'), themeID: T.str,
  terminalFontSize: T.num(8, 32), terminalFontFamily: T.str, fontLigatures: T.bool, inlineImages: T.bool,
  restoreTerminalText: T.bool, confirmCloseRunning: T.bool, rightClickCopies: T.bool, shellPath: T.str,
  notifyLongCommands: T.bool, notifyAfterSeconds: T.num(1, 3600),
  quickTerminalEnabled: T.bool, quickTerminalHotkey: T.str, updateChannel: T.oneOf('stable', 'beta'),
  sshReconnect: T.bool, sshProfiles: T.arr, savedCommands: T.arr, shortcuts: T.arr
};

/** Where the file lives; `dataDir` is used when given (tests, --profile-dir). */
function filePath(platform = process.platform, env = process.env, home = os.homedir(), dataDir = null) {
  if (dataDir) return path.join(dataDir, 'settings.json');
  const P = platform === 'win32' ? path.win32 : path.posix; // the paths of the system the file belongs to
  if (platform === 'win32') return P.join(env.APPDATA || P.join(home, 'AppData', 'Roaming'), 'better-terminal', 'settings.json');
  return P.join(env.XDG_CONFIG_HOME || P.join(home, '.config'), 'better-terminal', 'settings.json');
}
const extract = state => { const o = {}; for (const k of Object.keys(FIELDS)) if (state[k] !== undefined) o[k] = state[k]; return o; };
const serialize = state => JSON.stringify(extract(state), null, 2) + '\n';

/** Text -> { values, errors, ignored }. Bad values are reported and skipped; the rest still applies. */
function parse(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (e) { return { values: null, errors: ['Not valid JSON: ' + e.message.split('\n')[0]], ignored: [] }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { values: null, errors: ['The file must contain a JSON object.'], ignored: [] };
  const values = {}, errors = [], ignored = [];
  for (const [k, v] of Object.entries(raw)) {
    if (!FIELDS[k]) { ignored.push(k); continue; }
    if (FIELDS[k](v)) values[k] = v; else errors.push(`“${k}” has an invalid value`);
  }
  return { values, errors, ignored };
}
/** Applies values to the state; returns the keys that changed. */
function apply(state, values) {
  const changed = [];
  for (const [k, v] of Object.entries(values)) if (JSON.stringify(state[k]) !== JSON.stringify(v)) { state[k] = v; changed.push(k); }
  return changed;
}
function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
module.exports = { FIELDS, filePath, extract, serialize, parse, apply, writeFile };
