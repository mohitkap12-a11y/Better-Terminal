// Turns shell start/finish events into history entries (port of CommandTracker). UMD.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BTTracker = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  class CommandTracker {
    constructor(cwd) { this.cwd = cwd || ''; this.pending = null; }
    get isRunning() { return this.pending != null; }
    started(command, at = Date.now()) {
      const c = String(command || '').trim();
      if (c) this.pending = { command: c, start: at, cwd: this.cwd };
    }
    finished(exitCode, at = Date.now()) {
      const p = this.pending; this.pending = null;
      if (!p) return null;
      return { id: (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(at)).toUpperCase(), command: p.command, cwd: p.cwd,
        exitCode: exitCode == null ? null : exitCode, startedAt: new Date(p.start).toISOString(), duration: (at - p.start) / 1000 };
    }
  }
  /** Case-insensitive search, newest first, de-duplicated by command. */
  function search(entries, query, limit = 500) {
    const q = String(query || '').trim().toLowerCase(), seen = new Set(), out = [];
    for (let i = entries.length - 1; i >= 0 && out.length < limit; i--) {
      const e = entries[i];
      if (q && !e.command.toLowerCase().includes(q)) continue;
      if (seen.has(e.command)) continue;
      seen.add(e.command); out.push(e);
    }
    return out;
  }
  /** Parses a JSONL history file, skipping torn lines. */
  function parseJSONL(text) {
    const out = [];
    for (const line of String(text || '').split('\n')) {
      if (!line.trim()) continue;
      try { const e = JSON.parse(line); if (e && typeof e.command === 'string') out.push(e); } catch { /* torn line */ }
    }
    return out;
  }
  return { CommandTracker, search, parseJSONL };
});
