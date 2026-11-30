// Bytes sent to the shell to insert or run text at the prompt (port of PromptInput). UMD.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BTPrompt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clearLine = '\x15', pasteStart = '\x1b[200~', pasteEnd = '\x1b[201~';
  /** Drops control characters (ESC, CR...) that could end a paste early or execute input. Keeps \n and \t. */
  function sanitize(text) {
    const unified = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    let out = '';
    for (const ch of unified) {
      const c = ch.codePointAt(0);
      if (ch === '\n' || ch === '\t' || (c >= 0x20 && c !== 0x7f && !(c >= 0x80 && c < 0xa0))) out += ch;
    }
    return out;
  }
  /** Text typed at the prompt without running it. `clear` sends Ctrl-U first (not for PowerShell/cmd). */
  function insertPayload(text, bracketedPaste, clear = true) {
    const clean = sanitize(text), pre = clear ? clearLine : '';
    if (!clean.includes('\n')) return pre + clean;
    if (bracketedPaste) return pre + pasteStart + clean + pasteEnd;
    return pre + clean.split('\n').map(s => s.trim()).filter(Boolean).join('; ');
  }
  const runPayload = (text, bracketedPaste, clear = true) => insertPayload(text, bracketedPaste, clear) + '\r';
  return { sanitize, insertPayload, runPayload };
});
