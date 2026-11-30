// Current git branch of a folder, read straight from .git/HEAD (no git binary, no process spawn).
const fs = require('fs');
const path = require('path');

// Returns the branch name, a short hash for a detached HEAD, or null when `dir` is not inside a repo.
function branchFor(dir) {
  let d = dir;
  for (let i = 0; d && i < 64; i++) {
    const dotGit = path.join(d, '.git');
    let st = null;
    try { st = fs.statSync(dotGit); } catch { /* not here */ }
    if (st) {
      let gitDir = dotGit;
      if (st.isFile()) {                        // worktree / submodule: ".git" file points at the real dir
        const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'));
        if (!m) return null;
        gitDir = path.resolve(d, m[1].trim());
      }
      try {
        const head = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
        const ref = /^ref:\s*refs\/heads\/(.+)$/.exec(head);
        if (ref) return ref[1];
        return /^[0-9a-f]{7,}$/i.test(head) ? head.slice(0, 7) : null;
      } catch { return null; }
    }
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

module.exports = { branchFor };
