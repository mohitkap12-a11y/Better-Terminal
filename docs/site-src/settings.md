---
title: Settings reference
group: Reference
order: 2
---
# Settings reference

Open Settings with ⌘, or the gear at the bottom of the sidebar. It opens inside the main window.

The list on the left has one page per topic, the same on Mac, Windows and Linux. Windows and Linux also have a **Terminal** page (shell and inline images).

## General

| Setting | Default | What it does |
| --- | --- | --- |
| Resume on relaunch | On | Save and restore the text on screen. See [Resume](resume.html). |
| Confirm before closing a busy tab | On | Ask when a command is still running. |
| Right-click copies selected text | Off | Copy immediately instead of showing the menu. |
| Walkthrough | | Replay the quick tour. |

## Appearance

| Setting | Default | What it does |
| --- | --- | --- |
| Mode | System | System, Light or Dark. Dimmed while an imported theme is selected. |
| Font | System Mono | Any installed monospaced font. |
| Font size | 13 pt | 9 to 32. Also ⌘+ and ⌘−. |
| Colour theme | Default | Pick a built-in or imported theme. Right-click an imported one to remove it. |
| Import a theme | | Add `.itermcolors`, Ghostty or kitty theme files. See [Themes](themes.html#import). |

## Quick terminal

| Setting | Default | What it does |
| --- | --- | --- |
| Quick terminal | Off | Global key that pops up a small terminal in the bottom-right corner. See [Quick terminal](quick-terminal.html). |
| Quick terminal key | ⌃` | Shown when the quick terminal is on. |

## Notifications

| Setting | Default | What it does |
| --- | --- | --- |
| Notify when long commands finish | On | Notification for commands of 10 s or more in tabs you are not looking at. See [Notifications](notifications.html). |

## Workspace templates

List of saved templates with **Open**, **Edit** and **Delete**, and **Save as Template** for the current workspace. See [Templates](templates.html).

## Command shortcuts

Give a long command a short name, like `gpush` for `git push origin main`. Add them under **Settings ▸ Command shortcuts**. They are shell aliases for zsh, bash and fish (and PowerShell on Windows and Linux), so extra arguments are passed along: `gpush --force-with-lease`. Names use letters, digits, `_`, `.` and `-`. New terminals pick changes up; open ones keep what they started with. Shortcuts are included in **Data ▸ Export** and come back with **Import**.

## SSH

Saved hosts. See [SSH profiles](ssh.html).

## Plugins

Turn plugins on and set them up. See [Plugins](plugins.html). Which plugins are on, and their settings, are not part of Export or `settings.json`.

## Settings file {#settings-file}

The settings you can change in the app are also in `settings.json`:

| System | Path |
| --- | --- |
| macOS | `~/.config/better-terminal/settings.json` |
| Linux | `~/.config/better-terminal/settings.json` (`$XDG_CONFIG_HOME` is respected) |
| Windows | `%APPDATA%\\better-terminal\\settings.json` |

Edit it in any editor and the app applies the change when you save; changes made in the app are written back. A mistake is reported and the file is left alone until you fix it. **Data ▸ Settings file** shows it in your file manager.

## Updates

| Setting | Default | What it does |
| --- | --- | --- |
| Check for Updates | | Look now. |
| Check automatically | | Background checks. |
| Download automatically | | Download updates when found. |
| Update channel | Stable | Stable or Beta. |

## Data

Where your data is stored, with buttons to reveal it, and **Saved terminal text ▸ Clear** to delete the text saved for resuming. See [Your data and privacy](data-privacy.html).

**Export…** saves your data to a zip file, to back it up or move it to another Mac. (This section describes the Mac app; [Windows and Linux](windows-linux.html#differences) use their own file, and the two do not read each other's.) Tick what to include:

| Category | What it holds |
| --- | --- |
| Settings | Appearance mode and theme, font and size, terminal options, quick terminal key. |
| Imported themes | Colour themes imported from iTerm2, Ghostty or kitty. |
| Workspace templates | Layouts, folders and startup commands. |
| Saved commands | Commands from ⌘K ▸ Saved, with their names. |
| Command shortcuts | Short names and the commands they stand for. |
| SSH profiles | Saved hosts. No passwords or key contents. |
| Workspaces and tabs | Names, colours, layouts, tabs and their folders. |

Command history and saved terminal text are never exported. Templates can hold startup commands, so look at them before you share the file.

**Import…** opens an export (the zip, or the unzipped folder) and shows what it contains. Untick anything you don't want, then choose:

- **Merge** adds the file's workspaces, themes, templates and saved commands next to yours and skips ones you already have.
- **Replace** swaps each ticked kind for the file's content. Replacing workspaces closes every open tab, stops what runs in it and deletes its history and saved text, so the app asks first.

Ticking Settings overwrites your current settings in both modes. Folders that don't exist on this Mac open in your home folder instead. Imported tabs never run a startup command when they open.

## Shortcuts

A reference list of every shortcut.

## About

Project links and **Open Logs Folder** for [troubleshooting](troubleshooting.html). The support links are on this page too.

## Settings that are not in Settings

A few choices are remembered automatically: whether the sidebar is collapsed, whether the WORKSPACES list or individual workspaces are folded, and whether you have seen the walkthrough.
