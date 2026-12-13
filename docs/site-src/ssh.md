---
title: SSH profiles
group: Find
order: 3
---
# SSH profiles

Settings ▸ SSH keeps hosts: name, user, port, key file and extra options such as `-J jumphost`. **Import from ~/.ssh/config** adds a profile for every host listed there.

Open one from the command palette (⌘K, or Ctrl+Shift+K on Windows and Linux, then type “ssh”) or with **Connect** in Settings. A new tab runs `ssh` for you.

## Reconnect after relaunch

A tab opened from a profile connects to the same host again after you relaunch. Switch this off in Settings ▸ SSH.

## What is stored

Only the host details. Passwords and keys stay with your ssh setup. For safety, key file and extra options accept plain characters only (no quotes, `$`, `;`, `&`, `|`), and options that run commands (`ProxyCommand`, `LocalCommand`) are refused. Put those in `~/.ssh/config` and use the host alias.
