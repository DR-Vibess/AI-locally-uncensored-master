# What you need to do

## 1. Make it yours (10 minutes)
- [ ] Pick a name. Search/replace `Atelier` / `atelier` in `package.json`, `src/renderer/index.html`, `src/renderer/app.js`, `web/index.html`.
- [ ] `LICENSE`: put your name or company in the copyright line. **Do not delete** `plugins/video-engine/LICENSE.upstream-MIT`; the MIT license requires that notice to stay with the engine code.
- [ ] `package.json`: set `author` and `build.appId` (e.g. `com.yourname.studio`).
- [ ] `PRIVACY.md`: replace `YOUR-EMAIL`.
- [ ] Add an icon: `build/icon.png` (1024×1024 PNG). electron-builder makes the Windows/Mac/Linux icons from it.

## 2. Put it on GitHub (not as a fork)
1. Create a **new empty repository** on GitHub (e.g. `studio`). Creating a new repo (rather than pressing Fork) means no link back to the original project.
2. From this folder:
   ```bash
   git init && git add . && git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOU/studio.git
   git push -u origin main
   ```
   (If you have never used git, GitHub Desktop does the same with buttons: *Add local repository → Publish*.)

## 3. Turn on the browser version
Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The next push that touches `web/` publishes it at `https://YOU.github.io/studio/`.

## 4. Build the installers
```bash
git tag v1.0.0 && git push --tags
```
Repo → **Actions** shows three builds (Windows, macOS, Linux; about 10-20 minutes). When they finish, the installers
are on the **Releases** page and in each run's *Artifacts*. You can also start a build by hand: Actions → *Build installers* → *Run workflow*.

Users get: Windows `Atelier Setup x.y.z.exe` (installer) and a portable `.exe`; macOS `.dmg`; Linux `.AppImage`.
They install by double-clicking. Nothing else to install: Python and FFmpeg are inside.

**Expect "unknown publisher" warnings** until you sign the app: Windows SmartScreen ("More info → Run anyway") and
macOS Gatekeeper (right-click → Open). Removing them needs a code-signing certificate (Windows, paid) and an Apple Developer
account ($99/yr, signing + notarization). Add the secrets to the workflow when you are ready.

## 5. Host a plugin registry (for the in-app "Browse & install")
Copy `registry.example.json` to a repo or GitHub Pages, fill in real entries (see `docs/PLUGIN-GUIDE.md`) and give users the URL.
Optional: hard-code your registry URL as the default in `src/main/settings.js` (`registryUrl`).

## 6. Before you sell or widely distribute
- **FFmpeg is GPL** in the bundled build. Shipping it as a separate program is common, but you must include the license text (already in `THIRD_PARTY_NOTICES.md`) and point to the source. H.264/HEVC may need patent licenses for commercial use. Get a lawyer to review `THIRD_PARTY_NOTICES.md`.
- The "remove terms and conditions" part: the original project's MIT license **cannot be removed**; it is the permission that lets you reuse it. What is removed: its git history, CI, package/registry listings, privacy page, upstream links and install instructions. Atelier has its own `PRIVACY.md`.

## What I could and could not verify
| Verified here | Not verified (do a test on your side) |
|---|---|
| Plugin discovery, 41 tools load over MCP, real probe/cut/dry-run, enable/disable | **Assistant** against the real API (needs your key) |
| Checksum, https-only and zip-slip protection on installs | **Windows and macOS** installers (Linux build was run; the Win/Mac workflow jobs were not) |
| Real Electron window: tool list, auto-generated forms, theme switching | **Browser Lite build** (ffmpeg.wasm needs a real browser + internet) |
| Linux packaged build uses bundled Python 3.13 + FFmpeg and cuts a video | Installing a plugin from a live registry over the network |
| Python + FFmpeg download script (Linux) | macOS FFmpeg download source (`evermeet.cx`), which is third-party |

Installer size is large (the unpacked Linux app is about 700 MB) because a full GPL FFmpeg build is included. A smaller FFmpeg build would shrink it.
