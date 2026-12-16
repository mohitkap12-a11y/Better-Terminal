<p align="center">
  <img src="site/assets/icon-512.png" width="128" alt="Better Terminal icon">
</p>

<h1 align="center">Better Terminal</h1>

<p align="center">
  A fast terminal for macOS, Windows and Linux with workspaces, pane layouts and per-tab history,<br>
  that remembers where you left off.
</p>

<p align="center">
  <a href="https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal.dmg"><b>macOS</b></a> ·
  <a href="https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal-Setup.exe"><b>Windows</b></a> ·
  <a href="https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal.AppImage"><b>Linux</b></a> ·
  <a href="https://mohitkap12-a11y.github.io/Better-Terminal/">Website</a> ·
  <a href="https://github.com/mohitkap12-a11y/Better-Terminal/releases">Releases</a>
</p>

<p align="center">
  <a href="https://github.com/mohitkap12-a11y/Better-Terminal/actions/workflows/ci.yml"><img src="https://github.com/mohitkap12-a11y/Better-Terminal/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/macOS-14%2B-lightgrey" alt="macOS 14+">
  <img src="https://img.shields.io/badge/Windows-10%2B-lightgrey" alt="Windows 10+">
  <img src="https://img.shields.io/badge/Linux-x86__64-lightgrey" alt="Linux x86_64">
  <img src="https://img.shields.io/badge/Swift-5.9-orange" alt="Swift 5.9">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

<p align="center">
  <img src="docs/images/app-dark.png" alt="Better Terminal in dark mode: six terminal panes, a sidebar with several workspaces and their tabs" width="860">
</p>
<p align="center">
  <img src="docs/images/app-light.png" alt="The same window in light mode" width="860">
</p>

<p align="center"><a href="https://mohitkap12-a11y.github.io/Better-Terminal/docs/"><b>Read the documentation →</b></a></p>

## Features

### Organise your work

<p align="center"><img src="docs/images/features/workspaces.png" alt="Workspaces with their own tabs, shown in the sidebar" width="720"></p>

- **Workspaces.** One per project, each with its own tabs, layout and folders. Switch from the sidebar or with `⌃⌘1–9`.
- **Collapsible sidebar.** Fold the whole workspace list, or each workspace's tabs; the sidebar remembers it. Hover the collapsed sidebar to peek at it.
- **Drag to organise.** Reorder workspaces and tabs by dragging them in the sidebar, drop a tab on a workspace to move it, right-click a tab to rename it or move it to another workspace.
- **Workspace templates.** Save a layout, folders and startup commands; open the whole setup in one click.

<p align="center"><img src="docs/images/features/pane-layouts.png" alt="A two by two grid of terminal panes" width="720"></p>

- **Pane layouts.** Tabs fill a grid: 1×2, 2×1, 2×2 or any custom rows × columns. New tabs follow the layout, and the grid shrinks to fit when you have fewer tabs than slots.
- **Split panes.** `⌘D` splits right, `⇧⌘D` splits down. Drag a pane header onto another pane to swap them.
- **Move between panes.** `⌘` + arrow keys jump to the neighbouring terminal; the pane you land on pulses.
- **Broadcast input.** `⌥⌘B` repeats your typing in every pane of the workspace.

### Work faster

<p align="center"><img src="docs/images/features/command-shortcuts.png" alt="Command shortcuts: gpush, dev and gco expand to longer commands" width="720"></p>

- **Command shortcuts (new in 0.6.0).** Settings ▸ Command shortcuts: name a long command once (`gpush` → `git push origin main`) and type the short name in every new terminal. Works in zsh, bash, fish and PowerShell; extra arguments are passed along (`gpush -f`). Included in Export, so it comes back when you import.

<p align="center"><img src="docs/images/features/command-shortcuts-detail.png" alt="The terminal expanding gpush, next to the Command shortcuts settings list" width="720"></p>

<p align="center"><img src="docs/images/features/history.png" alt="Searching a tab history, with a failed command marked in red" width="720"></p>

- **History for every tab.** Click the clock (or `⇧⌘H`), type to search, `↑↓` to move, `⏎` to insert, `⌘⏎` to run. Right-click a command to copy it or run it again.
- **Command palette.** `⌘K` for actions. Press `→` for the last 30 commands from every terminal, searchable, and `→` again for your saved commands, which run in whichever terminal has focus.
- **Find in terminal.** `⌘F` with highlighted matches; `⌘G` / `⇧⌘G` to step through them.
- **Tab status and notifications.** A spinner while a command runs, a red dot when one failed, and a notification when a long command finishes in another tab.
- **Right-click menu and links.** Copy, paste, open link, find, split; links underline on hover. `⌥⌘C` copies the last command's output.

<p align="center"><img src="docs/images/features/quick-terminal.png" alt="A small quick terminal in the corner of the screen" width="720"></p>

- **Quick terminal.** A global key (`⌃`` by default) pops up a small terminal in the bottom-right corner, in the folder you were in. `Esc` hides it.

<p align="center"><img src="docs/images/features/resume.png" alt="Restored terminal text above a fresh prompt after relaunch" width="720"></p>

- **Resume on relaunch.** Quit and reopen: workspaces, tabs, layouts, folders, history and the text on screen come back. A fresh shell starts below it (running programs can't be revived). Switch it off in Settings if you handle secrets.

### Make it yours

<p align="center"><img src="docs/images/features/themes.png" alt="Overlapping colour theme swatches" width="720"></p>

- **Colour themes.** Default, Mist, Sage, Rose, Lavender, Sand, Solarized, Gruvbox, Catppuccin, Tokyo Night, Rosé Pine, One, GitHub, Dracula, Nord and Black, each in light and dark with its ANSI palette. System follows your desktop.
- **Bring your own.** Import iTerm2, Ghostty and kitty themes, and pick any monospaced font.
- **Backup and restore.** Settings ▸ Data ▸ Export saves workspaces, templates, themes, saved commands, command shortcuts, SSH profiles and settings in one file; Import brings them back on a new machine. Mac exports are read by the Mac app, Windows and Linux exports by those apps.

### Connect and configure

- **SSH profiles** with `~/.ssh/config` import; tabs reconnect after a relaunch.
- **Settings file.** A hand-editable `settings.json` that reloads when you save.
- **Inline images** (`imgcat`, Sixel).
- **Font ligatures** (Windows and Linux).

### Plugins

Turn on what you need in Settings ▸ Plugins, then find it in ⌘K ▸ Plugins: **project commands** (npm, make, Cargo, Go, Swift), **git actions**, **Docker** containers, listening **ports**, and **Notify** (a Slack or Discord webhook when a long command finishes). Or [write your own](https://mohitkap12-a11y.github.io/Better-Terminal/docs/plugins.html): a folder with a small JSON file and a script.

### Everywhere

- **Updates built in** ([Sparkle](https://sparkle-project.org) on macOS, in-app on Windows and Linux), Stable by default or Beta in Settings.
- **Private.** No account and no telemetry; on its own the app only checks for updates. Plugins are off until you turn them on.

## Install

### macOS

**Homebrew**

```bash
brew install --cask mohitkap12-a11y/better-terminal/better-terminal
```

**Or manually**

1. Download the DMG from the [latest release](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest).
2. Drag **Better Terminal** to Applications.

Requires macOS 14 Sonoma or later. Apple silicon and Intel.

### Windows

Download and run [BetterTerminal-Setup.exe](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal-Setup.exe) (Windows 10 / 11, 64-bit). It is not code-signed yet: if SmartScreen warns, click **More info ▸ Run anyway**.

### Linux (x86_64, glibc 2.35+: Ubuntu 22.04, Debian 12, Fedora 36 or newer)

| Package | Install |
| --- | --- |
| [AppImage](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal.AppImage) | `chmod +x BetterTerminal.AppImage && ./BetterTerminal.AppImage` |
| [.deb](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/better-terminal_amd64.deb) | `sudo apt install ./better-terminal_amd64.deb` |
| [.rpm](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/better-terminal.x86_64.rpm) | `sudo dnf install ./better-terminal.x86_64.rpm` |

On Windows and Linux the ⌘ shortcuts are **Ctrl+Shift** (Ctrl+Shift+T new tab, Ctrl+Shift+K palette, F1 for all). See [Windows and Linux](https://mohitkap12-a11y.github.io/Better-Terminal/docs/windows-linux.html).

### Codebases

- `App/`, `Sources/`: the native macOS app (Swift, SwiftUI, SwiftTerm).
- `desktop/`: the Windows and Linux app (Electron, xterm.js, node-pty). Same features, themes, state format and shell-integration protocol. See [desktop/README.md](desktop/README.md).

## Keyboard shortcuts

| Action | Keys |
| --- | --- |
| New tab / close tab | `⌘T` / `⌘W` |
| New workspace | `⇧⌘N` |
| Switch workspace | `⌃⌘1`–`⌃⌘9` |
| Close a tab / rename a tab | middle-click / double-click |
| Move between panes | `⌘←` `⌘→` `⌘↑` `⌘↓` |
| Split right / down | `⌘D` / `⇧⌘D` |
| Pane layout | `⌥⌘L` |
| Broadcast to all panes | `⌥⌘B` |
| Swap two panes | drag a pane header onto another |
| Command palette (→ for Commands) | `⌘K` |
| Command history | `⇧⌘H` (⏎ insert, ⌘⏎ run) |
| Find / next / previous | `⌘F` / `⌘G` / `⇧⌘G` |
| Copy last command output | `⌥⌘C` |
| Bigger / smaller text | `⌘+` / `⌘−` |
| Quick terminal | `⌃`` (changeable in Settings) |
| Keyboard shortcuts popup (⏎ runs one) | `⌘/` |
| Toggle the sidebar | `⌃⌘S` |
| Settings | `⌘,` |

## Your data

Everything lives in `~/Library/Application Support/BetterTerminal`: `state.json` (workspaces, tabs, layouts, settings), `history/` (commands per tab), `snapshots/` (terminal text for resume). Settings → Terminal has a switch for resume and a Clear button. The settings you can change in the app are also in `~/.config/better-terminal/settings.json`.

## Build from source

Needs macOS 14+, Xcode 15+ and [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```bash
brew install xcodegen
git clone https://github.com/mohitkap12-a11y/Better-Terminal.git
cd Better-Terminal
xcodegen generate
open BetterTerminal.xcodeproj      # run the BetterTerminal scheme
swift test                         # tests for the core logic
```

The terminal view is [SwiftTerm](https://github.com/migueldeicaza/SwiftTerm), behind a small protocol so another engine (libghostty) can replace it. See [ARCHITECTURE.md](ARCHITECTURE.md) for how the pieces fit and [DESIGN.md](DESIGN.md) for the UI rules.

## Releasing

Tag-driven: `v1.2.3` is a stable release, `v1.2.3-beta.1` goes to the Beta channel, `v1.2.3-rc1` is a dry run. Signing, notarization, the DMG and the Sparkle feed are automated. See [docs/release.md](docs/release.md).

## Website

The site in [`site/`](site) is plain HTML and CSS, deployed to GitHub Pages by `.github/workflows/pages.yml`. The hero shows the real screenshots in `site/assets/screenshots/`.

To make new screenshots, capture the whole window on a Mac (`scripts/screenshot.sh dark` and `light`, or any capture), then run `python3 scripts/redact-screenshots.py dark in.png site/assets/screenshots/app-dark.png` (and `light`). It replaces the text in the six panes and the folder paths in the pane headers with generic sample content, so no real names or paths are published. Copy the results to `docs/images/` for this README.

### Documentation

The docs are Markdown in [`docs/site-src`](docs/site-src). After editing, run `node scripts/build-docs.js` to regenerate `site/docs/*.html` and commit both.

## Support

Better Terminal is free and open source. If it saves you time you can [sponsor it on GitHub](https://github.com/sponsors/mohitkap12-a11y), [donate with PayPal](https://paypal.me/mkapoor91) or just star the repo. It is all optional; see the [support page](https://mohitkap12-a11y.github.io/Better-Terminal/support.html) or Settings → Support in the app.

More apps you might like:

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="https://mohitkap12-a11y.github.io/clippy/"><img src="docs/images/apps/clippy-shot.jpg" width="260" alt="Clippy listing recent copies"></a><br>
      <img src="docs/images/apps/clippy-icon.png" width="20" height="20" alt=""> <a href="https://mohitkap12-a11y.github.io/clippy/"><b>Clippy</b></a><br>
      Clipboard history for your Mac. Everything you copy, one shortcut away.
    </td>
    <td width="33%" valign="top">
      <a href="https://www.macpeekapp.com"><img src="docs/images/apps/macpeek-shot.jpg" width="260" alt="MacPeek showing CPU, GPU, memory and disk"></a><br>
      <img src="docs/images/apps/macpeek-icon.png" width="20" height="20" alt=""> <a href="https://www.macpeekapp.com"><b>MacPeek</b></a><br>
      A menu bar window into your Mac: CPU, GPU, memory, ports, displays and more.
    </td>
    <td width="33%" valign="top">
      <a href="https://remote.macpeekapp.com/"><img src="docs/images/apps/remote-shot.jpg" width="260" alt="MacPeek Remote overview of several Macs"></a><br>
      <a href="https://remote.macpeekapp.com/"><b>MacPeek Remote</b></a><br>
      All your Macs, live in one window. Alerts, history and search across every Mac.
    </td>
  </tr>
</table>

## License

[MIT](LICENSE), copyright (c) 2026 Mohit Kapoor. Third-party components and their licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
