// Version comparison for the update notice (.deb / .rpm installs cannot update themselves).
/** Numeric parts of "1.2.3" or "v1.2.3-beta.1"; a pre-release sorts before its release. */
function parse(v) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-(.+))?$/.exec(String(v || '').trim());
  return m ? { n: [+m[1], +(m[2] || 0), +(m[3] || 0)], pre: m[4] || '' } : null;
}
/** true when `latest` is newer than `current`. */
function isNewer(latest, current) {
  const a = parse(latest), b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return a.n[i] > b.n[i];
  return !a.pre && !!b.pre;
}
module.exports = { parse, isNewer };
