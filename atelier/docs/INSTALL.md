# Installing Atelier

Atelier **0.1.0**. Everything the desktop app needs (Python and FFmpeg) is inside the installer. You install nothing else.

Download from the **Releases** page: https://github.com/DR-Vibess/AI-locally-uncensored-master/releases
Check the download against `SHA256SUMS.txt` on the same page if you like.

| Your device | Download | Notes |
|---|---|---|
| Windows 10/11 (64-bit) | `Atelier-Setup-<version>-win-x64.exe` | Installer. Installs for your user, no admin rights needed. |
| Windows, no install | `Atelier-<version>-win-x64.exe` (portable) | Runs from anywhere, e.g. a USB stick. |
| Mac with Apple chip (M1 and later) | `Atelier-<version>-mac-arm64.dmg` | Apple menu → About This Mac → "Chip: Apple M…". |
| Mac with Intel chip | `Atelier-<version>-mac-x64.dmg` | |
| Linux (64-bit) | `Atelier-<version>-linux-x86_64.AppImage` | |
| Phone, tablet, Chromebook, anything with a browser | **Web version** (below) | Smaller "Lite" toolset. |

## Windows
1. Double-click the installer.
2. **"Windows protected your PC"** appears because the app is not yet code-signed. Click **More info → Run anyway**.
3. Pick an install folder (or accept the default), finish, launch from the Start menu.

## macOS
1. Open the `.dmg` and drag **Atelier** into **Applications**.
2. First launch: **right-click Atelier → Open → Open** (Gatekeeper warns about unsigned apps).
3. If macOS says the app is **"damaged"** or will not open, run this once in Terminal, then open it again:
   ```bash
   xattr -cr /Applications/Atelier.app
   ```
4. Apple Silicon only: the bundled FFmpeg is an Intel build and needs Rosetta. If a tool reports FFmpeg missing, run `softwareupdate --install-rosetta --agree-to-license`.

## Linux
```bash
chmod +x Atelier-*.AppImage
./Atelier-*.AppImage
```
- Error about FUSE: `sudo apt install libfuse2` (Debian/Ubuntu), or run `./Atelier-*.AppImage --appimage-extract-and-run`.
- Error about the sandbox on some distributions: run with `--no-sandbox`.

## Web version (phones, tablets, any browser)
Open **https://dr-vibess.github.io/AI-locally-uncensored-master/** (live once GitHub Pages is enabled, see `NEXT-STEPS.md`).

Install it like an app:
- **Android (Chrome):** menu ⋮ → *Install app* (or use the **Install this web app** button on the page).
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.
- **Windows / Linux (Chrome, Edge):** install icon in the address bar.
- **Mac (Safari):** File → **Add to Dock**. (Chrome/Edge: install icon in the address bar.)

The first run downloads the ~30 MB video engine; after that it works offline. Your files never leave your device.
Limits: Lite tools only (trim, convert, GIF, audio extract, resize, mute), files up to about 2 GB (phones may run out of memory well before that). Use the desktop app for large files and the full 41-tool set.

## First steps in the desktop app
- **Studio:** pick a tool, drop in a file, press *Run*. Tick *Dry run* to preview what would happen.
- **Assistant:** needs your own Anthropic API key (Settings → Assistant). The key is stored encrypted by your operating system.
- **Settings → About:** shows your version and a *Check for updates* button. It contacts GitHub only when you press it.

## Updating
Download the newer installer and install over the top. Your settings and plugins are kept.

## Uninstalling, and where your data lives
- Windows: *Settings → Apps → Atelier → Uninstall*. macOS: drag the app to the Bin. Linux: delete the AppImage.
- Settings and installed plugins live in: Windows `%APPDATA%\Atelier`, macOS `~/Library/Application Support/Atelier`, Linux `~/.config/Atelier`. Delete that folder to remove them.

## Troubleshooting
| Symptom | Fix |
|---|---|
| Settings → Environment shows Python or FFmpeg **missing** | Reinstall from the Releases page (they are bundled). |
| Assistant says no API key | Settings → Assistant → paste key → Save. |
| Web version says the engine could not be loaded | You were offline on the first run. Connect once, reload. |
| Antivirus flags the installer | Unsigned apps trigger this; verify the checksum and see *Code signing* in `NEXT-STEPS.md`. |
