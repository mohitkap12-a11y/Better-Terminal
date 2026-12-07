// Shell integration (port of BetterTerminalCore/ShellIntegration.swift, plus PowerShell).
// Hook scripts append events to a per-tab file ($BT_EVENT_FILE); the app tails it:
//   S<TAB>base64(command)   command about to run
//   D<TAB>exit              command finished
//   C<TAB>base64(cwd)       prompt shown, current directory
const fs = require('fs');
const path = require('path');

const zshenv = `[[ -n "$BT_USER_ZDOTDIR" && -f "$BT_USER_ZDOTDIR/.zshenv" ]] && source "$BT_USER_ZDOTDIR/.zshenv"\n`;
const zprofile = `[[ -n "$BT_USER_ZDOTDIR" && -f "$BT_USER_ZDOTDIR/.zprofile" ]] && source "$BT_USER_ZDOTDIR/.zprofile"\n`;
const zshrc = `# Better Terminal shell integration (zsh)
[[ -n "$BT_USER_ZDOTDIR" && -f "$BT_USER_ZDOTDIR/.zshrc" ]] && source "$BT_USER_ZDOTDIR/.zshrc"
ZDOTDIR="$BT_USER_ZDOTDIR"
[[ -n "$BT_SHORTCUTS" && -f "$BT_SHORTCUTS" ]] && source "$BT_SHORTCUTS"
[[ -n "$BT_START_DIR" && -d "$BT_START_DIR" ]] && cd "$BT_START_DIR"
autoload -Uz add-zsh-hook
__bt_b64() { printf %s "$1" | base64 | tr -d '\\n'; }
__bt_emit() { [[ -n "$BT_EVENT_FILE" ]] && printf '%s\\t%s\\n' "$1" "$2" >> "$BT_EVENT_FILE"; }
__bt_preexec() { __bt_emit S "$(__bt_b64 "$1")"; }
__bt_precmd() {
  local c=$?
  __bt_emit D "$c"
  __bt_emit C "$(__bt_b64 "$PWD")"
}
add-zsh-hook preexec __bt_preexec
add-zsh-hook precmd __bt_precmd
`;
const bashrc = `# Better Terminal shell integration (bash)
if [ -f "$HOME/.bashrc" ]; then . "$HOME/.bashrc"; elif [ -f "$HOME/.bash_profile" ]; then . "$HOME/.bash_profile"; fi
[ -n "$BT_SHORTCUTS" ] && [ -f "$BT_SHORTCUTS" ] && . "$BT_SHORTCUTS"
[ -n "$BT_START_DIR" ] && [ -d "$BT_START_DIR" ] && cd "$BT_START_DIR"
__bt_b64() { printf %s "$1" | base64 | tr -d '\\n'; }
__bt_emit() { [ -n "$BT_EVENT_FILE" ] && printf '%s\\t%s\\n' "$1" "$2" >> "$BT_EVENT_FILE"; }
__bt_precmd() {
  local c=$?
  __bt_emit D "$c"
  __bt_emit C "$(__bt_b64 "$PWD")"
  return $c
}
__bt_arm() { __bt_ready=1; }
__bt_debug() {
  [ -n "$__bt_ready" ] || return 0
  case "$BASH_COMMAND" in __bt_*) return 0;; esac
  __bt_ready=
  local line
  line="$(HISTTIMEFORMAT= history 1 | sed 's/^ *[0-9]* *//')"
  __bt_emit S "$(__bt_b64 "\${line:-$BASH_COMMAND}")"
}
trap '__bt_debug' DEBUG
PROMPT_COMMAND="__bt_precmd\${PROMPT_COMMAND:+;$PROMPT_COMMAND};__bt_arm"
`;
const fish = `# Better Terminal shell integration (fish)
if test -n "$BT_SHORTCUTS"; and test -f "$BT_SHORTCUTS"; source "$BT_SHORTCUTS"; end
if test -n "$BT_START_DIR"; and test -d "$BT_START_DIR"; cd "$BT_START_DIR"; end
function __bt_emit
  test -n "$BT_EVENT_FILE"; and printf '%s\\t%s\\n' $argv[1] $argv[2] >> "$BT_EVENT_FILE"
end
function __bt_preexec --on-event fish_preexec
  __bt_emit S (printf %s "$argv[1]" | base64 | tr -d '\\n')
end
function __bt_postexec --on-event fish_postexec
  set -l c $status
  __bt_emit D $c
end
function __bt_prompt --on-event fish_prompt
  __bt_emit C (printf %s "$PWD" | base64 | tr -d '\\n')
end
`;
// PowerShell (Windows PowerShell 5.1 and pwsh 7). Enter (PSReadLine) reports the command as it starts;
// the prompt reports its exit code and the folder. Without PSReadLine, the prompt reports both from history.
const ps1 = `# Better Terminal shell integration (PowerShell)
function global:__bt_emit([string]$k, [string]$v) { if ($env:BT_EVENT_FILE) { try { [IO.File]::AppendAllText($env:BT_EVENT_FILE, "$k\`t$v\`n") } catch {} } }
function global:__bt_b64([string]$s) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s)) }
$global:__bt_pending = $false
$global:__bt_lastHist = (Get-History -Count 1).Id
$global:__bt_userPrompt = $function:prompt
$global:__bt_readline = $false
# -Command runs before the console host loads PSReadLine: load it now so Enter can report the command as it starts.
if (-not (Get-Module PSReadLine)) { Import-Module PSReadLine -ErrorAction SilentlyContinue }
if (Get-Module PSReadLine) {
  $global:__bt_readline = $true
  Set-PSReadLineKeyHandler -Key Enter -ScriptBlock {
    $line = $null; $cursor = $null
    [Microsoft.PowerShell.PSConsoleReadLine]::GetBufferState([ref]$line, [ref]$cursor)
    if ($line.Trim()) { __bt_emit S (__bt_b64 $line); $global:__bt_pending = $true }
    [Microsoft.PowerShell.PSConsoleReadLine]::AcceptLine()
  }
}
function global:prompt {
  $ok = $?; $code = $global:LASTEXITCODE
  $h = Get-History -Count 1
  $ran = $h -and $h.Id -ne $global:__bt_lastHist
  if ($ran) { $global:__bt_lastHist = $h.Id }
  if (-not $global:__bt_readline -and $ran) { __bt_emit S (__bt_b64 $h.CommandLine); $global:__bt_pending = $true }
  if ($global:__bt_pending) {
    $ec = if ($ok) { 0 } elseif ($code) { $code } else { 1 }
    __bt_emit D $ec; $global:__bt_pending = $false
  }
  __bt_emit C (__bt_b64 $executionContext.SessionState.Path.CurrentFileSystemLocation.ProviderPath)
  if ($global:__bt_userPrompt) { & $global:__bt_userPrompt } else { "PS $($executionContext.SessionState.Path.CurrentLocation)> " }
}
if ($env:BT_SHORTCUTS -and (Test-Path -LiteralPath $env:BT_SHORTCUTS)) { . $env:BT_SHORTCUTS }
if ($env:BT_START_DIR -and (Test-Path -LiteralPath $env:BT_START_DIR)) { Set-Location -LiteralPath $env:BT_START_DIR }
`;

function install(dir) {
  for (const sub of ['zsh', 'bash', 'fish', 'pwsh']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.writeFileSync(path.join(dir, 'zsh/.zshenv'), zshenv);
  fs.writeFileSync(path.join(dir, 'zsh/.zprofile'), zprofile);
  fs.writeFileSync(path.join(dir, 'zsh/.zshrc'), zshrc);
  fs.writeFileSync(path.join(dir, 'bash/bashrc.sh'), bashrc);
  fs.writeFileSync(path.join(dir, 'fish/bt.fish'), fish);
  fs.writeFileSync(path.join(dir, 'pwsh/bt.ps1'), ps1);
}

const SHORTCUT_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const validShortcut = x => x && typeof x.name === 'string' && typeof x.command === 'string' && SHORTCUT_NAME.test(x.name) && x.command.trim() !== '' && !/[\r\n]/.test(x.command);
const shQuote = v => "'" + v.replace(/'/g, "'\\''") + "'";
/** Alias definitions for one shell kind. Extra arguments typed after a shortcut are appended to its command. */
function renderShortcuts(k, list) {
  const items = (Array.isArray(list) ? list : []).filter(validShortcut);
  switch (k) {
    case 'zsh': case 'bash': return items.map(x => `alias ${x.name}=${shQuote(x.command.trim())}`).join('\n') + '\n';
    case 'fish': return items.map(x => `alias ${x.name} ${fishQuote(x.command.trim())}`).join('\n') + '\n';
    case 'pwsh': return items.map(x => `Remove-Item Alias:${x.name} -ErrorAction SilentlyContinue; function global:${x.name} { ${x.command.trim()} @args }`).join('\n') + '\n';
    default: return '';
  }
}
const SHORTCUT_EXT = { zsh: 'sh', bash: 'sh', fish: 'fish', pwsh: 'ps1' };
/** Writes the shortcuts file for shell kind `k`; returns its path ('' when the shell has none). */
function writeShortcuts(dir, k, list) {
  if (!SHORTCUT_EXT[k]) return '';
  const f = path.join(dir, 'shortcuts-' + k + '.' + SHORTCUT_EXT[k]);
  fs.writeFileSync(f, renderShortcuts(k, list));
  return f;
}

function kind(shellPath) {
  const base = path.basename(String(shellPath || '').replace(/\\/g, '/')).toLowerCase().replace(/\.exe$/, '');
  if (base === 'zsh') return 'zsh';
  if (base === 'bash') return 'bash';
  if (base === 'fish') return 'fish';
  if (base === 'pwsh' || base === 'powershell') return 'pwsh';
  return 'other';
}

const fishQuote = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const psQuote = s => "'" + s.replace(/'/g, "''") + "'";
/** Paths handed to bash on Windows (Git Bash, MSYS) use forward slashes. */
const posixish = (p, platform) => (platform === 'win32' ? p.replace(/\\/g, '/') : p);

/** Program arguments and environment for a shell. `shell` may contain arguments only for 'other' (e.g. "wsl.exe"). */
function launchSpec({ shell, cwd, baseEnv, integrationDir, eventFile, platform = process.platform }) {
  const P = platform === 'win32' ? path.win32 : path.posix; // paths for the system the shell runs on
  const env = Object.assign({}, baseEnv);
  env.TERM = 'xterm-256color';
  env.COLORTERM = 'truecolor';
  env.TERM_PROGRAM = 'BetterTerminal';
  env.BT_START_DIR = cwd || '';
  const k = kind(shell);
  env.BT_EVENT_FILE = eventFile ? (k === 'pwsh' ? eventFile : posixish(eventFile, platform)) : '';
  switch (k) {
    case 'zsh':
      env.BT_USER_ZDOTDIR = baseEnv.ZDOTDIR || baseEnv.HOME || '';
      env.ZDOTDIR = P.join(integrationDir, 'zsh');
      return { file: shell, args: ['-l'], env };
    case 'bash':
      return { file: shell, args: ['--rcfile', posixish(P.join(integrationDir, 'bash', 'bashrc.sh'), platform), '-i'], env };
    case 'fish':
      return { file: shell, args: ['--init-command', 'source ' + fishQuote(P.join(integrationDir, 'fish', 'bt.fish'))], env };
    case 'pwsh':
      return { file: shell, args: ['-NoLogo', '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', '. ' + psQuote(P.join(integrationDir, 'pwsh', 'bt.ps1'))], env };
    default:
      return { file: shell, args: platform === 'win32' ? [] : ['-l'], env };
  }
}

function decodeBase64(s) {
  try { return Buffer.from(String(s).trim(), 'base64').toString('utf8'); } catch { return null; }
}

/** One line of the event file -> {type:'start',command} | {type:'finish',exit} | {type:'cwd',cwd} | null */
function parseEvent(line) {
  const tab = line.indexOf('\t');
  if (tab < 0) return null;
  const k = line.slice(0, tab), payload = line.slice(tab + 1).replace(/\r$/, '');
  if (k === 'S') { const c = decodeBase64(payload); return c == null ? null : { type: 'start', command: c }; }
  if (k === 'D') { const n = parseInt(payload.trim(), 10); return { type: 'finish', exit: Number.isFinite(n) ? n : null }; }
  if (k === 'C') { const c = decodeBase64(payload); return c == null ? null : { type: 'cwd', cwd: c }; }
  return null;
}

module.exports = { renderShortcuts, writeShortcuts, validShortcut, SHORTCUT_NAME, install, kind, launchSpec, parseEvent, decodeBase64, fishQuote, psQuote };
