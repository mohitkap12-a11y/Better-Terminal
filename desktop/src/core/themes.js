// Colour themes (port of App/Theme.swift) and theme import (port of ThemeImport.swift).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BTThemes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function normalizeHex(raw) {
    let s = String(raw || '').trim().toLowerCase();
    if (s.startsWith('rgb:')) {
      const p = s.slice(4).split('/');
      if (p.length !== 3) return null;
      s = p.map(x => (x.slice(0, 2).length === 1 ? '0' + x : x.slice(0, 2))).join('');
    }
    for (const pre of ['#', '0x']) if (s.startsWith(pre)) s = s.slice(pre.length);
    if (s.length === 3) s = s.split('').map(ch => ch + ch).join('');
    if (!/^[0-9a-f]{6}$/.test(s)) return null;
    return '#' + s.toUpperCase();
  }
  function rgb(hex) {
    const h = normalizeHex(hex);
    if (!h) return null;
    const v = parseInt(h.slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }
  const luminance = hex => { const c = rgb(hex); return c ? 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] : 0; };
  function shifted(hex, amount) {
    const c = rgb(hex);
    if (!c) return hex;
    const target = amount >= 0 ? 1 : 0, t = Math.min(Math.abs(amount), 1);
    return '#' + c.map(x => Math.round((x + (target - x) * t) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  const T = (id, name, ground, sidebar, termBg, termFg, accent) => ({
    id, name, ground: { light: ground[0], dark: ground[1] }, sidebar: { light: sidebar[0], dark: sidebar[1] },
    termBg: { light: termBg[0], dark: termBg[1] }, termFg: { light: termFg[0], dark: termFg[1] },
    accent: { light: accent[0], dark: accent[1] }, ansi: { light: null, dark: null }
  });
  const pair = (id, name, l, d) => ({
    id, name,
    ground: { light: shifted(l.bg, -0.015), dark: shifted(d.bg, 0.015) },
    sidebar: { light: shifted(l.bg, -0.04), dark: shifted(d.bg, 0.04) },
    termBg: { light: l.bg, dark: d.bg }, termFg: { light: l.fg, dark: d.fg },
    accent: { light: l.accent, dark: d.accent }, ansi: { light: l.ansi || null, dark: d.ansi || null }
  });
  const sol = ['#073642', '#DC322F', '#859900', '#B58900', '#268BD2', '#D33682', '#2AA198', '#EEE8D5',
    '#002B36', '#CB4B16', '#586E75', '#657B83', '#839496', '#6C71C4', '#93A1A1', '#FDF6E3'];

  const all = [
    T('default', 'Default', ['#FBFBFC', '#161618'], ['#F1F1F3', '#1D1D20'], ['#FFFFFF', '#131315'], ['#1D1D1F', '#E8E8EA'], ['#0A84FF', '#4DA3FF']),
    T('mist', 'Mist', ['#F5F7FA', '#1A1D21'], ['#EBEFF4', '#20242A'], ['#FAFBFD', '#16191D'], ['#243040', '#D5DCE5'], ['#3B7DD8', '#6AA6F0']),
    T('sage', 'Sage', ['#F4F7F3', '#1B1F1C'], ['#E9EFE8', '#212622'], ['#FAFCF9', '#171B18'], ['#26332A', '#D4DDD5'], ['#3F9B6B', '#6CC495']),
    T('rose', 'Rose', ['#FAF4F5', '#1F1B1C'], ['#F3E8EA', '#262122'], ['#FDF9FA', '#1A1617'], ['#3A2A2E', '#E3D6D8'], ['#D2577A', '#F08AA6']),
    T('lavender', 'Lavender', ['#F6F4FB', '#1D1C23'], ['#EDEAF6', '#24232C'], ['#FBFAFE', '#18171E'], ['#2E2A44', '#DAD7EA'], ['#7A64D8', '#A793F5']),
    T('sand', 'Sand', ['#F8F5EF', '#1F1D19'], ['#EFEADF', '#26231E'], ['#FCFAF6', '#1B1915'], ['#3A342A', '#E2DDD2'], ['#C98A2B', '#E5AE55']),
    pair('solarized', 'Solarized', { bg: '#FDF6E3', fg: '#657B83', accent: '#268BD2', ansi: sol }, { bg: '#002B36', fg: '#839496', accent: '#268BD2', ansi: sol }),
    pair('gruvbox', 'Gruvbox',
      { bg: '#FBF1C7', fg: '#3C3836', accent: '#076678', ansi: ['#FBF1C7', '#CC241D', '#98971A', '#D79921', '#458588', '#B16286', '#689D6A', '#7C6F64', '#928374', '#9D0006', '#79740E', '#B57614', '#076678', '#8F3F71', '#427B58', '#3C3836'] },
      { bg: '#282828', fg: '#EBDBB2', accent: '#83A598', ansi: ['#282828', '#CC241D', '#98971A', '#D79921', '#458588', '#B16286', '#689D6A', '#A89984', '#928374', '#FB4934', '#B8BB26', '#FABD2F', '#83A598', '#D3869B', '#8EC07C', '#EBDBB2'] }),
    pair('catppuccin', 'Catppuccin',
      { bg: '#EFF1F5', fg: '#4C4F69', accent: '#8839EF', ansi: ['#5C5F77', '#D20F39', '#40A02B', '#DF8E1D', '#1E66F5', '#EA76CB', '#179299', '#ACB0BE', '#6C6F85', '#D20F39', '#40A02B', '#DF8E1D', '#1E66F5', '#EA76CB', '#179299', '#BCC0CC'] },
      { bg: '#1E1E2E', fg: '#CDD6F4', accent: '#CBA6F7', ansi: ['#45475A', '#F38BA8', '#A6E3A1', '#F9E2AF', '#89B4FA', '#F5C2E7', '#94E2D5', '#BAC2DE', '#585B70', '#F38BA8', '#A6E3A1', '#F9E2AF', '#89B4FA', '#F5C2E7', '#94E2D5', '#A6ADC8'] }),
    pair('tokyonight', 'Tokyo Night',
      { bg: '#E1E2E7', fg: '#3760BF', accent: '#2E7DE9', ansi: ['#E9E9ED', '#F52A65', '#587539', '#8C6C3E', '#2E7DE9', '#9854F1', '#007197', '#6172B0', '#A1A6C5', '#F52A65', '#587539', '#8C6C3E', '#2E7DE9', '#9854F1', '#007197', '#3760BF'] },
      { bg: '#1A1B26', fg: '#C0CAF5', accent: '#7AA2F7', ansi: ['#15161E', '#F7768E', '#9ECE6A', '#E0AF68', '#7AA2F7', '#BB9AF7', '#7DCFFF', '#A9B1D6', '#414868', '#F7768E', '#9ECE6A', '#E0AF68', '#7AA2F7', '#BB9AF7', '#7DCFFF', '#C0CAF5'] }),
    pair('rosepine', 'Rosé Pine',
      { bg: '#FAF4ED', fg: '#575279', accent: '#907AA9', ansi: ['#F2E9E1', '#B4637A', '#286983', '#EA9D34', '#56949F', '#907AA9', '#D7827E', '#575279', '#9893A5', '#B4637A', '#286983', '#EA9D34', '#56949F', '#907AA9', '#D7827E', '#575279'] },
      { bg: '#191724', fg: '#E0DEF4', accent: '#C4A7E7', ansi: ['#26233A', '#EB6F92', '#31748F', '#F6C177', '#9CCFD8', '#C4A7E7', '#EBBCBA', '#E0DEF4', '#6E6A86', '#EB6F92', '#31748F', '#F6C177', '#9CCFD8', '#C4A7E7', '#EBBCBA', '#E0DEF4'] }),
    pair('one', 'One',
      { bg: '#FAFAFA', fg: '#383A42', accent: '#4078F2', ansi: ['#383A42', '#E45649', '#50A14F', '#C18401', '#4078F2', '#A626A4', '#0184BC', '#A0A1A7', '#696C77', '#E45649', '#50A14F', '#C18401', '#4078F2', '#A626A4', '#0184BC', '#FAFAFA'] },
      { bg: '#282C34', fg: '#ABB2BF', accent: '#61AFEF', ansi: ['#282C34', '#E06C75', '#98C379', '#E5C07B', '#61AFEF', '#C678DD', '#56B6C2', '#ABB2BF', '#5C6370', '#E06C75', '#98C379', '#E5C07B', '#61AFEF', '#C678DD', '#56B6C2', '#FFFFFF'] }),
    pair('github', 'GitHub',
      { bg: '#FFFFFF', fg: '#1F2328', accent: '#0969DA', ansi: ['#24292F', '#CF222E', '#116329', '#4D2D00', '#0969DA', '#8250DF', '#1B7C83', '#6E7781', '#57606A', '#A40E26', '#1A7F37', '#633C01', '#218BFF', '#A475F9', '#3192AA', '#8C959F'] },
      { bg: '#0D1117', fg: '#E6EDF3', accent: '#58A6FF', ansi: ['#484F58', '#FF7B72', '#3FB950', '#D29922', '#58A6FF', '#BC8CFF', '#39C5CF', '#B1BAC4', '#6E7681', '#FFA198', '#56D364', '#E3B341', '#79C0FF', '#D2A8FF', '#56D4DD', '#FFFFFF'] }),
    pair('dracula', 'Dracula',
      { bg: '#FFFBEB', fg: '#1F1F1F', accent: '#644AC9', ansi: ['#1F1F1F', '#CB3A2A', '#14710A', '#846E15', '#644AC9', '#A3144D', '#036A96', '#CFCFDE', '#6C664B', '#D74C3D', '#198D0C', '#9E841A', '#7862D0', '#BF185A', '#047FB4', '#FFFFFF'] },
      { bg: '#282A36', fg: '#F8F8F2', accent: '#BD93F9', ansi: ['#21222C', '#FF5555', '#50FA7B', '#F1FA8C', '#BD93F9', '#FF79C6', '#8BE9FD', '#F8F8F2', '#6272A4', '#FF6E6E', '#69FF94', '#FFFFA5', '#D6ACFF', '#FF92DF', '#A4FFFF', '#FFFFFF'] }),
    pair('nord', 'Nord',
      { bg: '#ECEFF4', fg: '#2E3440', accent: '#5E81AC', ansi: null },
      { bg: '#2E3440', fg: '#D8DEE9', accent: '#88C0D0', ansi: ['#3B4252', '#BF616A', '#A3BE8C', '#EBCB8B', '#81A1C1', '#B48EAD', '#88C0D0', '#E5E9F0', '#4C566A', '#BF616A', '#A3BE8C', '#EBCB8B', '#81A1C1', '#B48EAD', '#8FBCBB', '#ECEFF4'] }),
    T('mono', 'Black', ['#F4F4F4', '#0E0E0E'], ['#EAEAEA', '#151515'], ['#FFFFFF', '#0A0A0A'], ['#111111', '#E5E5E5'], ['#6B6B70', '#9A9AA0'])
  ];

  /** An imported scheme as a theme (one look for both appearances). */
  function fromCustom(c) {
    const dark = luminance(c.background) < 0.5;
    const side = shifted(c.background, dark ? 0.04 : -0.04), ground = shifted(c.background, dark ? 0.015 : -0.015);
    const ansi = c.ansi && c.ansi.length === 16 ? c.ansi : null;
    const both = v => ({ light: v, dark: v });
    return { id: 'custom-' + c.id, name: c.name, custom: true, isDark: dark, ground: both(ground), sidebar: both(side),
      termBg: both(c.background), termFg: both(c.foreground), accent: both(c.accent), ansi: both(ansi) };
  }

  const ANSI_KEYS = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
    'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'];

  /** xterm.js ITheme for a theme in 'light' or 'dark'. */
  function xtermTheme(t, mode) {
    const bg = t.termBg[mode], fg = t.termFg[mode], acc = t.accent[mode];
    const o = { background: bg, foreground: fg, cursor: acc, cursorAccent: bg, selectionBackground: acc + '55' };
    const ansi = t.ansi[mode];
    if (ansi) ANSI_KEYS.forEach((k, i) => { o[k] = ansi[i]; });
    else if (mode === 'light') Object.assign(o, { black: '#000000', red: '#C91B00', green: '#00A600', yellow: '#A68A0D', blue: '#0225C7', magenta: '#B200B2', cyan: '#00A6B2', white: '#BFBFBF',
      brightBlack: '#686868', brightRed: '#E5221C', brightGreen: '#0DAB0D', brightYellow: '#B39B00', brightBlue: '#3333FF', brightMagenta: '#E500E5', brightCyan: '#00B3B3', brightWhite: '#E5E5E5' });
    return o;
  }

  // --- Import ---------------------------------------------------------------------------------
  const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

  /** iTerm2 .itermcolors (XML plist). */
  function parseITerm(text, name) {
    if (!/<plist/i.test(text)) return null;
    const colors = {};
    const re = /<key>([^<]+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/g;
    let m;
    while ((m = re.exec(text))) {
      const comp = k => { const r = new RegExp('<key>' + k + ' Component</key>\\s*<real>([^<]+)</real>').exec(m[2]); return r ? parseFloat(r[1]) : null; };
      const r = comp('Red'), g = comp('Green'), b = comp('Blue');
      if (r == null || g == null || b == null) continue;
      const c = x => Math.round(Math.min(Math.max(x, 0), 1) * 255).toString(16).padStart(2, '0');
      colors[m[1]] = ('#' + c(r) + c(g) + c(b)).toUpperCase();
    }
    const bg = colors['Background Color'], fg = colors['Foreground Color'];
    if (!bg || !fg) return null;
    const ansi = [];
    for (let i = 0; i < 16; i++) if (colors[`Ansi ${i} Color`]) ansi.push(colors[`Ansi ${i} Color`]);
    return { id: newId(), name, background: bg, foreground: fg,
      accent: ansi.length > 4 ? ansi[4] : (colors['Cursor Color'] || fg), ansi: ansi.length === 16 ? ansi : [] };
  }

  /** Ghostty / kitty style key = value text. */
  function parseKeyValue(text, name) {
    let bg = null, fg = null, cursor = null;
    const ansi = new Array(16).fill(null);
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      let key, value;
      const eq = line.indexOf('=');
      if (eq >= 0) { key = line.slice(0, eq).trim().toLowerCase(); value = line.slice(eq + 1).trim(); }
      else { const p = line.split(/[ \t]+/); if (p.length < 2) continue; key = p[0].toLowerCase(); value = p.slice(1).join(' ').trim(); }
      if (key === 'background') bg = normalizeHex(value);
      else if (key === 'foreground') fg = normalizeHex(value);
      else if (key === 'cursor' || key === 'cursor-color') cursor = normalizeHex(value);
      else if (key === 'palette') {
        const kv = value.split('=').map(s => s.trim());
        const n = parseInt(kv[0], 10);
        if (kv.length === 2 && n >= 0 && n < 16) ansi[n] = normalizeHex(kv[1]);
      } else if (/^color\d+$/.test(key)) {
        const n = parseInt(key.slice(5), 10);
        if (n >= 0 && n < 16) ansi[n] = normalizeHex(value);
      }
    }
    if (!bg || !fg) return null;
    const full = ansi.filter(Boolean);
    return { id: newId(), name, background: bg, foreground: fg, accent: ansi[4] || cursor || fg, ansi: full.length === 16 ? full : [] };
  }

  const parse = (text, name) => parseITerm(text, name) || parseKeyValue(text, name);

  return { all, fromCustom, xtermTheme, normalizeHex, luminance, shifted, parse, parseITerm, parseKeyValue };
});
