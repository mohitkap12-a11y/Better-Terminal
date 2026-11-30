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
| Previous / next command | Ctrl+Shift+[ / Ctrl+Shift+] |
| Broadcast input | Ctrl+Shift+B |
| Toggle sidebar | Ctrl+Shift+S |
| Rename tab | F2 or double-click |
| Bigger / smaller / default text | Ctrl+= / Ctrl+- / Ctrl+0 |
| Settings | Ctrl+, |
| Quick terminal | Ctrl+` (change it in Settings ▸ Quick terminal) |

On Windows, Ctrl+C also copies when text is selected (and sends Ctrl+C to the shell when nothing is), and Ctrl+V pastes, like Windows Terminal.

## Command blocks {#blocks}

Each command you run gets a bar in the margin: green when it succeeded, red when it failed. Click the bar to copy the command's output, copy the command, select the output, run it again or save it. Ctrl+Shift+[ and Ctrl+Shift+] jump to the previous and next command. Needs shell integration (see Shells below).

## SSH profiles {#ssh}

Settings ▸ SSH keeps hosts (user, port, key file and extra options such as `-J jumphost`) and can import the hosts in `~/.ssh/config`. Open one from Ctrl+Shift+K (type “ssh”): a new tab runs `ssh` for you. A tab opened from a profile connects to the same host again after you relaunch (switch off in Settings ▸ SSH). Passwords and keys stay with your ssh setup. For safety, key file and extra options accept plain characters only (no quotes, `$`, `;`, `&`, `|`) and options that run commands (`ProxyCommand`, `LocalCommand`) are refused; put those in `~/.ssh/config` and use the host alias.

## Settings file {#settings-file}

The settings you can change in the app are also in `settings.json`: `~/.config/better-terminal/settings.json` on Linux (`$XDG_CONFIG_HOME` is respected), `%APPDATA%\better-terminal\settings.json` on Windows. Edit it in any editor and the app applies the change as soon as you save; changes made in the app are written back. A file with a mistake is reported in a toast and left alone until you fix it. Settings ▸ Data ▸ Settings file shows it in your file manager.

## Images and ligatures {#images}

Inline images (iTerm2 `imgcat` and Sixel, for example `chafa --format=sixels`) are shown in the terminal; switch them off in Settings ▸ Terminal. Settings ▸ Appearance has a font ligatures switch, which needs a font that has them (Fira Code, JetBrains Mono, Cascadia Code).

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
