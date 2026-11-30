# Better Terminal for Windows and Linux

Electron + [xterm.js](https://xtermjs.org) + [node-pty](https://github.com/microsoft/node-pty). Same features, themes, `state.json`
format and shell-integration protocol as the macOS app in `../App` (see `../ARCHITECTURE.md`).

```bash
npm install
npm start        # run from source
npm test         # unit tests for src/core
npm run dist     # installer for this system into dist/ (Windows: NSIS .exe; Linux: AppImage, .deb, .rpm)
```

| Path | What |
| --- | --- |
| `src/main.js` | Main process: windows, shells (node-pty), event-file tailing, persistence, quick terminal, notifications, updates |
| `src/preload.js` | The `window.bt` bridge (context isolation on, no Node in the page) |
| `src/renderer/` | UI: sidebar, tab bar, pane grid, history drawer, palette, settings |
| `src/core/` | Logic shared with tests, ported from `Sources/BetterTerminalCore` |
| `test/` | `node --test` unit tests |

`--smoke-test <file>` starts a shell, runs `echo`, checks the output and history capture, splits a pane and writes PASS/FAIL to
`<file>` (CI runs it on the packaged app). `--profile-dir <dir>` uses a throwaway data folder.

Releases: pushing a `v*` tag runs `.github/workflows/release.yml`; after the macOS release it calls `desktop.yml`, which builds
here and attaches `BetterTerminal-Setup.exe`, `BetterTerminal.AppImage`, `better-terminal_amd64.deb` and
`better-terminal.x86_64.rpm` (fixed names the website links to) to the release. To add the builds to an existing release,
run the **Windows & Linux** workflow by hand with that tag.
