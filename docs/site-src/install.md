---
title: Install and update
group: Start
order: 2
---
# Install and update

## Requirements

- **macOS** 14 (Sonoma) or later, Apple silicon or Intel.
- **Windows** 10 or 11, 64-bit.
- **Linux** 64-bit (x86_64) with glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36, RHEL 10 or newer): the AppImage for any of those, the .deb for Ubuntu / Debian, the .rpm for Fedora / RHEL / openSUSE.

## Install on macOS

1. Download the DMG from the [latest release](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest).
2. Open it and drag **Better Terminal** to Applications.
3. Open the app. The first launch shows a short walkthrough, which you can replay from Settings ▸ About or the command palette.

The app is signed with a Developer ID and notarized by Apple, so Gatekeeper opens it without warnings.

## Install on Windows {#windows}

1. Download [BetterTerminal-Setup.exe](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal-Setup.exe).
2. Run it. It installs for your user only (no administrator rights needed) and adds Start menu and desktop shortcuts.

The installer is not code-signed yet, so the first time Windows SmartScreen says “Windows protected your PC”. Click **More info ▸ Run anyway**. Each release lists SHA-256 checksums in `SHA256SUMS-windows-linux.txt`.

New tabs start PowerShell 7 if it is installed, otherwise Windows PowerShell. Pick Command Prompt, Git Bash, WSL or any other program in Settings ▸ Terminal. See [Windows and Linux](windows-linux.html) for the shortcuts.

## Install on Linux {#linux}

Pick one:

| Package | Install |
| --- | --- |
| [AppImage](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/BetterTerminal.AppImage) (any distro with glibc 2.35+) | `chmod +x BetterTerminal.AppImage`, then run it |
| [.deb](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/better-terminal_amd64.deb) (Ubuntu, Debian, Mint) | `sudo apt install ./better-terminal_amd64.deb` |
| [.rpm](https://github.com/mohitkap12-a11y/Better-Terminal/releases/latest/download/better-terminal.x86_64.rpm) (Fedora, RHEL, openSUSE) | `sudo dnf install ./better-terminal.x86_64.rpm` |

The AppImage needs FUSE (`sudo apt install libfuse2` on Ubuntu 22.04 and later). New tabs start your login shell (`$SHELL`); bash, zsh and fish get history capture.

## Build from source (macOS)

You need macOS 14+, Xcode 15+ and [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```bash
brew install xcodegen
git clone https://github.com/mohitkap12-a11y/Better-Terminal.git
cd Better-Terminal
xcodegen generate
open BetterTerminal.xcodeproj
```

Run `xcodegen generate` again after pulling changes that add or remove files, because the Xcode project is generated and not committed.

## Build from source (Windows and Linux)

You need Node.js 20 or later, plus a C++ toolchain for node-pty (Visual Studio Build Tools on Windows, `build-essential` and `python3` on Linux).

```bash
git clone https://github.com/mohitkap12-a11y/Better-Terminal.git
cd Better-Terminal/desktop
npm install
npm start          # run it
npm test           # unit tests
npm run dist       # build an installer for this system into desktop/dist
```

## Updates {#updates}

On Windows and Linux the app checks GitHub for new versions and downloads them in the background. **Settings ▸ Updates** shows the status and has **Check now**, **Restart and update** and the Stable / Beta channel. Restart and update installs without an installer window and reopens the app. On Windows and with the AppImage, a downloaded update also installs when you quit. The .deb and .rpm installs use your package manager, so they ask for your password and only update when you press **Restart and update**.

On macOS, Better Terminal uses [Sparkle](https://sparkle-project.org). It checks for updates in the background; you can also choose **Better Terminal ▸ Check for Updates…** at any time.

In Settings ▸ Updates:

| Setting | What it does |
| --- | --- |
| Check automatically | Look for updates in the background. |
| Download automatically | Download updates when they are found. |
| Update channel | **Stable** (default) gets tagged releases. **Beta** also gets pre-releases. |

Updates are verified with an EdDSA signature before they are installed. The only network request the app makes is the update check, to GitHub.

## Uninstall

- **macOS:** drag the app to the Trash. To remove your data too, delete `~/Library/Application Support/BetterTerminal` and `~/Library/Logs/BetterTerminal`.
- **Windows:** Settings ▸ Apps ▸ Better Terminal ▸ Uninstall. Your data is in `%APPDATA%\BetterTerminal`.
- **Linux:** delete the AppImage, or `sudo apt remove better-terminal` / `sudo dnf remove better-terminal`. Your data is in `~/.config/BetterTerminal`.
