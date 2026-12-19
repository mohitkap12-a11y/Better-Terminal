# Changelog

All notable changes. Release notes shown in the update window live in `docs/release-notes/`.

## [Unreleased]

## [1.0.0] - 2026-12-19
The first stable release. Release notes shown in the update window: [docs/release-notes/v1.0.0.md](docs/release-notes/v1.0.0.md).

### Changed
- **Windows and Linux: Restart and update says what it is doing**, instead of the window appearing to freeze. If the install fails, the windows come back.
- **Windows and Linux: smaller download and install.** Debugging symbols and terminal libraries for other processors are no longer shipped.

### Docs
- README and website: a section with the other apps, a Featured on TryMacApps badge, and more links to Support.

## [0.7.0] - 2026-12-14
Plugins on every platform, and SSH profiles and a settings file on the Mac. Release notes shown in the update window: [docs/release-notes/v0.7.0.md](docs/release-notes/v0.7.0.md).

### Added
- **Plugins** on macOS, Windows and Linux: Settings ▸ Plugins and a Plugins tab in the command palette. Included: project commands, git actions, Docker, ports and Notify (webhook when a long command finishes). Add your own with a folder, a `plugin.json` and a script. All are off until turned on.
- **Mac: SSH profiles.** Settings ▸ SSH keeps hosts and imports `~/.ssh/config`; open one from ⌘K. Tabs reconnect after a relaunch (can be turned off). Included in Export / Import.
- **Mac: settings file.** `~/.config/better-terminal/settings.json`, applied when you save it.
- **Documentation: inline images on the Mac.** iTerm2 and Sixel images are drawn by the Mac app's terminal.

### Changed
- **Mac: Settings are split into pages**, with a list on the left, matching Windows and Linux. Quick terminal and notifications have their own pages, and the font settings moved to Appearance.
- **Windows: updates install without the installer window**, and the app reopens. (The update that brings this change still shows it once.)
- **Linux .deb and .rpm: updates install from the app** with Settings ▸ Updates ▸ Restart and update, after a password prompt, instead of a manual download.

### Removed
- **Windows and Linux: command blocks** (the margin bars, their menu, previous / next command and “Select last command output”). Copy Last Command Output stays.

## [0.6.0] - 2026-12-07
Command shortcuts, a Windows/Linux sidebar fix and a refreshed website. Release notes shown in the update window: [docs/release-notes/v0.6.0.md](docs/release-notes/v0.6.0.md).

### Added
- **Command shortcuts.** Settings ▸ Command shortcuts: give a long command a short name (`gpush` → `git push origin main`). Works as a shell alias in zsh, bash, fish and PowerShell; included in Export / Import (backup and restore) on every platform. Mac exports and Windows / Linux exports are separate formats.

### Fixed
- **Windows and Linux: sidebar collapse.** Moving the mouse off the expanded sidebar no longer shifts the whole window right before it closes; the overlay now shrinks in place like on macOS.
- **Windows and Linux: sidebar showed no labels** (workspace names, tabs, Search, Settings) when expanded, and showed a shortcut instead of the workspace name. Broken in the first 0.6.0 beta.
- **Website: mobile layout.** The download cards no longer overflow the screen on phones.

## [0.5.0] - 2026-11-30
Command blocks, SSH profiles, a settings file, inline images and ligatures on Windows and Linux. Release notes shown in the update window: [docs/release-notes/v0.5.0.md](docs/release-notes/v0.5.0.md).

### Added
- **Windows and Linux: command blocks.** Every command you run gets a coloured bar in the margin (green = succeeded, red = failed). Click it to copy the command's output, copy the command, select the output, run it again or save it. `Ctrl+Shift+[` and `Ctrl+Shift+]` jump to the previous / next command; Ctrl+Shift+K ▸ “Select last command output”. Needs shell integration (PowerShell, bash, zsh, fish).
- **Windows and Linux: SSH profiles.** Settings ▸ SSH keeps hosts (user, port, key file, extra options) and imports your `~/.ssh/config`. Open one from Ctrl+Shift+K (type “ssh”) in a new tab. A tab opened from a profile connects to the same host again after a relaunch (can be turned off).
- **Windows and Linux: settings file.** `settings.json` (`~/.config/better-terminal/` on Linux, `%APPDATA%\better-terminal\` on Windows) holds the settings you can change in the app. Edit it in any editor and the app applies the change right away; changes in the app are written back. Mistakes are reported and never overwritten.
- **Windows and Linux: inline images** (iTerm2 `imgcat` and Sixel formats) and a **font ligatures** switch (Fira Code, JetBrains Mono…). Settings ▸ Terminal / Appearance.
- **Linux .deb and .rpm: update notice.** Those installs cannot update themselves; Settings ▸ Updates now tells you when a newer release exists and links to the download.

### Changed
- The window's content security policy allows WebAssembly (for the Sixel decoder).

### Fixed
- **Windows:** collapsing/expanding the sidebar stuttered. Terminals no longer refit and resize the pty on every animation frame; they refit once when the animation ends, and pty resizes are coalesced.

## [0.4.2] - 2026-11-30
Windows and Linux fixes. Release notes shown in the update window: [docs/release-notes/v0.4.2.md](docs/release-notes/v0.4.2.md).

### Fixed
- **Linux:** Ctrl+Shift+Arrow typed characters like “D” into the terminal instead of moving between panes; arrows now match on the key name.
- **Windows and Linux:** the collapsed sidebar expands on mouse hover (and when dragging a tab over it).
- **Windows and Linux:** moving a workspace's last tab to another workspace left a placeholder tab behind; the emptied workspace is now removed.

## [0.4.1] - 2026-11-30
Linux fixes. Release notes shown in the update window: [docs/release-notes/v0.4.1.md](docs/release-notes/v0.4.1.md).

### Fixed
- **Linux:** the app icon was blank in app menus and docks: the packages only had a 1024 px icon, a size most icon themes never look in. They now ship 16–512 px icons.
- **Linux:** the 0.4.0 AppImage, .deb and .rpm stopped at launch with “Failed to load native module: pty.node” on anything older than the newest distros. The terminal library is now built against glibc 2.35 (Ubuntu 22.04 and later), and CI fails if a Linux build needs a newer glibc.

## [0.4.0] - 2026-11-30
Windows and Linux, well-known themes, and export / import. Release notes shown in the update window: [docs/release-notes/v0.4.0.md](docs/release-notes/v0.4.0.md).

### Added
- **Windows and Linux.** Better Terminal now runs on Windows 10/11 (installer) and Linux x86_64 (AppImage, .deb, .rpm), with the same features: workspaces, pane layouts and splits, per-tab history, the command palette, find, resume on relaunch, quick terminal, templates, saved commands, broadcast input, notifications, themes and theme import, in-app updates. ⌘ shortcuts are Ctrl+Shift there. Shell integration adds PowerShell (5.1 and 7) alongside bash, zsh and fish. Code in `desktop/` (Electron, xterm.js, node-pty); built and attached to every release by `.github/workflows/desktop.yml`. The website's download buttons follow the visitor's system.
- **Export and import.** Settings ▸ Data ▸ Export… saves settings, imported themes, workspace templates, saved commands and workspaces (tabs, layouts, folders) to a zip file; tick what to include. Import… reads one back: pick the categories and **Merge** (add, skip duplicates) or **Replace** (asks first when it would close your tabs). Command history and terminal text are never exported.
- **Well-known themes.** Solarized, Gruvbox, Catppuccin, Tokyo Night, Rosé Pine, One, GitHub and Dracula join the built-in themes, each in light and dark with its 16 ANSI colours. Nord now has its ANSI colours in dark too.

## [0.3.0] - 2026-11-28
Saved commands, an MIT license and Homebrew install. Release notes shown in the update window: [docs/release-notes/v0.3.0.md](docs/release-notes/v0.3.0.md).

### Added
- **Saved commands.** Keep the commands you use often and run them in whichever terminal is focused. Save one with the star in a tab's history (⇧⌘H, or ⌘S there), or with ⌘S in ⌘K ▸ Commands. Use them from the new **Saved** tab in ⌘K (→ past Commands): ⏎ puts the command at the prompt, ⌘⏎ runs it, ⌘S removes it. Give them names, reorder, edit or add them in Settings ▸ Saved commands.
- MIT license (`LICENSE`) and a list of third-party components (`THIRD_PARTY_NOTICES.md`); the app's copyright line, README and website say so.
- **Homebrew.** `brew install --cask mohitkap12-a11y/better-terminal/better-terminal`; stable releases update the tap automatically.

## [0.2.0] - 2026-11-25
Split panes, a quick terminal, find, workspace templates and a redesigned sidebar. Release notes shown in the update window: [docs/release-notes/v0.2.0.md](docs/release-notes/v0.2.0.md).

### Added
- **Split panes.** ⌘D splits right, ⇧⌘D splits down (the new pane opens in the same folder). Drag a pane's header onto another pane to swap them.
- **Quick terminal.** A global key (⌃` by default; ⌥Space, ⌃⌥Space and F12 are the alternatives, Settings → Terminal) pops up a small 580 × 340 terminal in the bottom-right corner, in the folder of the front Finder window or of the tab you came from. Esc or the key hides it. A status line says whether the key registered, and "Show now" opens it without the key. (Reading the Finder folder needs a one-time permission.)
- **Find in terminal.** ⌘F, ⌘G / ⇧⌘G, with highlighted matches.
- **Workspace templates.** Save a workspace's layout and folders, add startup commands, open it again in one click (sidebar menu, Settings, palette). Commands run once, after the shell's first prompt.
- **Command palette (⌘K)** has Actions and Commands tabs (→ / ←). Commands lists the last 30 commands from every terminal in every workspace and searches all history; ⏎ puts one at that tab's prompt, ⌘⏎ runs it. Arrow keys wrap around.
- **Shortcuts popup (⌘/)**, also reachable from the sidebar and Settings: searchable, ↑↓ move the highlight, ⏎ (or a double-click) runs the shortcut. Gestures and key combinations that cannot be run are dimmed and explained. Settings → Shortcuts lists everything, grouped.
- **Tab status and notifications.** A spinner while a command runs, a red dot when one failed in a tab you have not looked at, and a notification when a command that took 10 s or more finishes elsewhere (Settings → Terminal).
- **Broadcast input.** ⌥⌘B repeats what you type (and paste) in every pane of the workspace.
- **Right-click menu in terminals:** copy, paste, select all, open link, find, split, copy last output, clear. Links underline on hover. "Right-click copies selected text" keeps the old behaviour.
- **Copy last command output** (⌥⌘C).
- **Themes and fonts.** Import iTerm2 (.itermcolors), Ghostty and kitty themes; choose any monospaced font.
- **Sidebar:** the collapsed sidebar opens while the pointer is over it; ⌃⌘S (View ▸ Toggle Sidebar) collapses or expands it.
- Drag to reorder workspaces and tabs in the sidebar and drop a tab onto a workspace to move it; right-click a tab or workspace to rename, move, add a terminal or save a template; fold the WORKSPACES list or a workspace's tabs (remembered).
- Middle-click a tab (tab bar, sidebar, pane header) to close it. Closing a tab that is running a command asks first, with "Don't ask me again" (Settings → Terminal turns it back on).
- Right-click the folder in a pane header to reveal it in Finder or open it in VS Code.
- Settings → Support (sponsor, donate, star, report an issue), a log folder and crash notes for bug reports (Settings → About → Open Logs Folder), and the Walkthrough covers the new features.
- A documentation site (`/docs`) and a refreshed website and README.

### Changed
- **Sidebar redesign:** a soft accent wash, glowing icon and sliding indicator on the selected row; a count pill on workspaces while tabs run and a dot when a command failed; a footer with the version and what is running; an edge button that glows on hover; one easing for every animation. Search, Shortcuts and Settings stay at the bottom; every option is unchanged.
- Pane layouts shrink to fit: a 1×6 layout with 5 tabs shows 1×5, with 2 tabs 1×2, and grows back as you add tabs. Your chosen layout is unchanged.
- The search palette (⌘K) and Shortcuts popup (⌘/) are a card over a dimmed backdrop: a click anywhere outside closes them, as does esc. The palette's list now uses the theme colours.
- Tabs in the top tab bar are no longer draggable (dragging one also moved the whole window); reorder and move tabs in the sidebar. The chips still accept a tab dropped from the sidebar.
- The broadcast shortcut is ⌥⌘B (Option+I is a dead key on a US keyboard and did not fire reliably).

### Fixed
- Typing always goes to the active terminal: after a new tab, split, workspace switch, returning from Settings or a restarted shell, the keyboard could stay in the previous pane.
- Right-clicking a pane selects it first, so Paste and ⌘V go to the pane you right-clicked.
- Switching tabs is instant: single clicks no longer wait for a double-click, and terminals no longer redraw on every selection change.
- Imported dark themes are readable when the Mac or Mode setting is light (an imported theme decides light or dark); removing an imported theme updates Settings at once.
- Reaching the pin button of a collapsed sidebar no longer opens it under the pointer, or closes it before you can click.
- ⌘⏎ in command history (⇧⌘H) and in the palette runs the highlighted command.
- Broadcast input repeats typing in the other panes.
- The running-command count ignores deleted tabs and ended shells.

## [0.1.0]
First release. See [docs/release-notes/v0.1.0.md](docs/release-notes/v0.1.0.md).
