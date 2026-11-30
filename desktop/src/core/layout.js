// Pane grid arrangement (port of BetterTerminalCore/Layout.swift). Shared by main, renderer and tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BTLayout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX = 6;
  const clamp = n => Math.max(1, Math.min(MAX, Math.floor(Number(n) || 1)));
  const make = (rows, columns) => ({ rows: clamp(rows), columns: clamp(columns) });

  const presets = [[1, 1], [1, 2], [2, 1], [1, 3], [3, 1], [2, 2], [2, 3], [3, 2], [3, 3]].map(([r, c]) => make(r, c));

  /** The layout drawn for `count` panes: shrinks along its long side while there are fewer panes than slots. */
  function effective(layout, count) {
    const n = Math.max(count, 1);
    if (n >= layout.rows * layout.columns) return make(layout.rows, layout.columns);
    const cols = Math.min(layout.columns, n);
    return make(Math.min(layout.rows, Math.ceil(n / cols)), cols);
  }

  /** Smallest change with room for `count` panes, growing along 'right' (columns) or 'down' (rows). */
  function growing(layout, count, axis) {
    let r = layout.rows, c = layout.columns;
    const full = () => r * c >= count;
    if (axis === 'right') {
      if (r === 1) c = Math.min(MAX, Math.max(c, count));
      while (!full() && c < MAX) c++;
      while (!full() && r < MAX) r++;
    } else {
      if (c === 1) r = Math.min(MAX, Math.max(r, count));
      while (!full() && r < MAX) r++;
      while (!full() && c < MAX) c++;
    }
    return make(r, c);
  }

  /** Rows needed to show `count` panes (panes beyond capacity spill into extra rows). */
  const rowsNeeded = (layout, count) => Math.max(layout.rows, Math.ceil(Math.max(count, 1) / layout.columns));

  /** Index reached by moving one step from `index`, or null at an edge. */
  function neighbor(layout, index, dir, count) {
    if (count <= 0 || index < 0 || index >= count) return null;
    const cols = layout.columns, row = Math.floor(index / cols), col = index % cols;
    switch (dir) {
      case 'left': return col > 0 ? index - 1 : null;
      case 'right': return col < cols - 1 && index + 1 < count ? index + 1 : null;
      case 'up': return row > 0 ? index - cols : null;
      case 'down': {
        const t = index + cols;
        if (t < count) return t;
        const lastRow = Math.floor((count - 1) / cols);
        return row < lastRow ? count - 1 : null;
      }
    }
    return null;
  }

  return { MAX, make, presets, effective, growing, rowsNeeded, neighbor, label: l => `${l.rows}×${l.columns}` };
});
