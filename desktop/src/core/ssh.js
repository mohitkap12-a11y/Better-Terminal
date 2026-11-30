// SSH profiles: validate, build the `ssh` command line, read hosts from ~/.ssh/config. UMD.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BTSsh = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const HOST = /^[A-Za-z0-9._:%\-\[\]]+$/, USER = /^[A-Za-z0-9._\-]+$/;
  // The profile may come from a synced or shared settings file, and its text is typed into a shell:
  // allow only characters that no shell (sh, PowerShell, cmd) treats specially, and no options that run local commands.
  const KEYFILE = /^[\w@+=:,./~\\ -]+$/, EXTRA = /^[\w@+=:,./~ -]+$/, RUNS_COMMANDS = /proxycommand|localcommand|permitlocalcommand|knownhostscommand/i;

  /** A clean profile, or null when it cannot be turned into a safe command. */
  function normalize(p) {
    if (!p || typeof p !== 'object') return null;
    const host = String(p.host || '').trim(), user = String(p.user || '').trim();
    if (!host || !HOST.test(host) || host.startsWith('-')) return null;
    if (user && (!USER.test(user) || user.startsWith('-'))) return null;
    const identityFile = String(p.identityFile || '').trim(), extraArgs = String(p.extraArgs || '').replace(/[\r\n]+/g, ' ').trim();
    if (identityFile && !KEYFILE.test(identityFile)) return null;
    if (extraArgs && (!EXTRA.test(extraArgs) || RUNS_COMMANDS.test(extraArgs))) return null;
    let port = p.port === '' || p.port == null ? null : parseInt(p.port, 10);
    if (port != null && !(port >= 1 && port <= 65535)) port = null;
    return {
      id: p.id || '', name: String(p.name || '').trim() || (user ? `${user}@${host}` : host), host, user, port,
      identityFile, extraArgs, cwd: String(p.cwd || '').trim()
    };
  }
  const quote = (s, win) => (win ? (/[\s&()^;,"]/.test(s) ? `"${s.replace(/"/g, '')}"` : s)
    : (/^[\w@%+=:,./~-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`));
  /** The line typed in a new tab. `extraArgs` is passed through as written (options such as -J or -L), like ~/.ssh/config would. */
  function command(profile, win) {
    const p = normalize(profile);
    if (!p) return null;
    const parts = ['ssh'];
    if (p.port) parts.push('-p', String(p.port));
    if (p.identityFile) parts.push('-i', quote(p.identityFile, win));
    if (p.extraArgs) parts.push(p.extraArgs);
    parts.push(p.user ? `${p.user}@${p.host}` : p.host);
    return parts.join(' ');
  }
  /** Concrete Host entries of an ssh_config file (no wildcards). Missing values stay empty. */
  function parseConfig(text) {
    const out = [];
    let cur = null;
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.replace(/#.*$/, '').trim();
      if (!line) continue;
      const m = /^(\w+)(?:\s+|\s*=\s*)(.+)$/.exec(line);
      if (!m) continue;
      const key = m[1].toLowerCase(), val = m[2].trim().replace(/^"(.*)"$/, '$1');
      if (key === 'host') {
        cur = [];
        for (const name of val.split(/\s+/)) {
          if (/[*?!]/.test(name)) continue;
          const e = { alias: name, hostName: '', user: '', port: null, identityFile: '' };
          out.push(e); cur.push(e);
        }
      } else if (key === 'match') cur = null;
      else if (cur) {
        for (const e of cur) {
          if (key === 'hostname' && !e.hostName) e.hostName = val;
          else if (key === 'user' && !e.user) e.user = val;
          else if (key === 'port' && !e.port) e.port = parseInt(val, 10) || null;
          else if (key === 'identityfile' && !e.identityFile) e.identityFile = val;
        }
      }
    }
    return out;
  }
  /** Profile for a config host: ssh resolves the alias itself, so only the alias is stored. */
  function fromConfigHost(e) {
    return { name: e.alias, host: e.alias, user: '', port: null, identityFile: '', extraArgs: '', cwd: '' };
  }
  return { normalize, command, parseConfig, fromConfigHost };
});
