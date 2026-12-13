---
title: Plugins
group: Find
order: 4
---
# Plugins

Plugins add commands to the palette, and can react when a long command finishes. Turn them on in **Settings ▸ Plugins**. Each one starts off, because a plugin runs scripts on your computer.

Open the palette (⌘K, or Ctrl+Shift+K on Windows and Linux) and go to **Plugins**. Choosing an entry puts its command at the prompt of the focused terminal, so you see it before it runs. ⌘⏎ (Ctrl+Enter) runs it at once. The tab appears once a plugin that lists commands is on.

## Included plugins {#included}

| Plugin | What it offers | Needs |
| --- | --- | --- |
| Project commands | Scripts in `package.json` (npm, yarn, pnpm or bun), `Makefile` targets, and build and test commands for Cargo, Go and Swift packages in the current folder. | Nothing |
| Git actions | Status, pull, push, fetch and switch to a local branch. | `git` |
| Docker | For each container: shell, logs, start or stop. | `docker` |
| Ports | What is listening on which port, and a command to stop it. | `lsof` or `ss` on macOS and Linux |
| Notify | Posts to a Slack or Discord webhook when a long command finishes. | `curl` on macOS and Linux |

Names that could be read as shell syntax (a branch called `x;rm`, say) are left out of the list.

On Windows the commands are written for PowerShell; `Stop-Process` from the Ports plugin does not work in Git Bash or Command Prompt.

## Notify {#notify}

Enter the webhook address under the plugin. A command that runs at least as long as your notification threshold (10 seconds unless you changed it on Windows or Linux) posts its result and duration. The command text is sent only if you tick **Include the command text**; leave it off if your commands can contain secrets. The address is stored in plain text in the app's data folder.

## Writing a plugin {#write}

A plugin is a folder with a `plugin.json` and the scripts it names. Put it in the plugins folder (**Settings ▸ Plugins ▸ Open Folder**), then press **Reload** and turn it on.

```
hello/
  plugin.json
  list.sh       macOS and Linux (run with /bin/sh)
  list.ps1      Windows (run with PowerShell)
```

```
{
  "id": "hello",
  "name": "Hello",
  "description": "An example.",
  "list": { "unix": "list.sh", "windows": "list.ps1" }
}
```

`id` must match the folder name and use lowercase letters, digits and `-`. A plugin with the same id as an included one is ignored.

The list script runs in the folder of the active tab and prints one entry per line, as three fields separated by tabs: title, detail, command.

```
printf 'Say hello\tan example\techo hello\n'
```

A script has a few seconds to answer, and entries containing control characters are dropped. **Quote or filter anything you take from files or other programs**: the command you print is typed into a shell.

### Reacting to finished commands

Add `"onCommandFinished": { "unix": "done.sh", "windows": "done.ps1" }`. The script gets `BT_COMMAND`, `BT_EXIT_CODE`, `BT_DURATION` (seconds) and `BT_FOLDER`, plus `BT_COMMAND_JSON` and `BT_FOLDER_JSON`, which are already escaped for JSON.

### Settings

`"settings": [ { "key": "url", "label": "Webhook URL", "type": "text" } ]` adds a field (`type` is `text` or `bool`). Its value arrives as `BT_SETTING_URL`.
