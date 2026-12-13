---
title: Windows and Linux
group: Start
order: 3
---
# Windows and Linux

Better Terminal for Windows and Linux has the same features as the Mac app: workspaces, pane layouts and splits, per-tab history, the command palette, find, resume on relaunch, the quick terminal, templates, saved commands, broadcast input, notifications, themes and theme import. [Install it](install.html#windows) from the website.

## Shortcuts {#shortcuts}

The Mac's ⌘ shortcuts are **Ctrl+Shift** here, so Ctrl+C, Ctrl+D, Ctrl+R and the rest still reach your shell. Press **F1** for the full list.

| Action | Keys |
| --- | --- |
| New tab / close tab | Ctrl+Shift+T / Ctrl+Shift+W |
| Next / previous tab | Ctrl+Tab / Ctrl+Shift+Tab |
| New workspace | Ctrl+Shift+N |
| Switch workspace | Ctrl+Shift+1–9 |
| Split right / down | Ctrl+Shift+D / Ctrl+Shift+E |
| Move between panes | Ctrl+Shift+← ↑ ↓ → |
| Pane layout | Ctrl+Shift+L |
| Command palette | Ctrl+Shift+K (or Ctrl+Shift+P) |
| History of this tab | Ctrl+Shift+H |
| Find / next / previous | Ctrl+Shift+F / F3 / Shift+F3 |
| Copy / paste | Ctrl+Shift+C / Ctrl+Shift+V |
| Copy last command output | Ctrl+Shift+O |
| Broadcast input | Ctrl+Shift+B |
| Toggle sidebar | Ctrl+Shift+S |
| Rename tab | F2 or double-click |
| Bigger / smaller / default text | Ctrl+= / Ctrl+- / Ctrl+0 |
| Settings | Ctrl+, |
| Quick terminal | Ctrl+` (change it in Settings ▸ Quick terminal) |

On Windows, Ctrl+C also copies when text is selected (and sends Ctrl+C to the shell when nothing is), and Ctrl+V pastes, like Windows Terminal.

## Ligatures {#ligatures}

Settings ▸ Appearance has a font ligatures switch, which needs a font that has them (Fira Code, JetBrains Mono, Cascadia Code). The Mac app does not support ligatures.

## Shells {#shells}

| Shell | History, spinner, last output |
| --- | --- |
| PowerShell 7 (`pwsh`) and Windows PowerShell | Yes |
| bash (Linux, Git Bash, MSYS2), zsh, fish | Yes |
| Command Prompt, WSL, nu and others | They run; no history capture |

Settings ▸ Terminal lists the shells found on your system and takes any other program, with arguments (for example `wsl.exe -d Ubuntu`). Shell integration loads your own profile first (`$PROFILE`, `~/.bashrc`, `~/.zshrc`, fish config), then adds small hooks that report each command, its exit code and the folder.

## Where your data is {#data}

| System | Folder |
| --- | --- |
| Windows | `%APPDATA%\BetterTerminal` |
| Linux | `~/.config/BetterTerminal` |

It holds `state.json` (workspaces and settings, the same fields as the Mac app), `history/` (one file per tab) and, while Resume is on, `snapshots/` with the text of your terminals. Settings ▸ Data opens the folder, exports everything to one file and imports it on another Windows or Linux computer.

## Differences from the Mac app {#differences}

- The quick terminal opens in the folder of your active tab (the Mac app can also use the front Finder window). Esc hides it when no command is running.
- Updates come from GitHub through the app itself instead of Sparkle.
- Export / import uses a single `.btdata.json` file and includes history; the Mac app's zip export is not read here.
