# What you need to do (Atelier v0.1.0)

Everything is in the repo. The steps below are the parts only **you** can do (they need your GitHub account, your decisions, or real machines).

## 1. Check the placeholders (5 minutes)
| Where | Currently | Change if needed |
|---|---|---|
| `LICENSE` | `Copyright (c) 2026 DR-Vibess` | Your legal name or company. |
| `package.json` → `author`, `build.appId`, `build.copyright` | `DR-Vibess`, `com.drvibess.atelier` | Your name; appId should be a reverse-domain you control. **Set it before the first public release**: changing it later makes Windows/macOS treat it as a different app. |
| `PRIVACY.md` and `web/privacy.html` | Contact = GitHub Issues | Add a contact email if you want one. |
| Product name `Atelier` | working name | Search/replace in `package.json` (`name`, `productName`, `build.productName`), `src/renderer/index.html`, `src/renderer/app.js`, `web/index.html`, `web/manifest.webmanifest`. |
| Icon | generated placeholder "A" | Replace `atelier/build/icon.png` (1024×1024) and `atelier/web/icons/*`. |

**Do not delete** `plugins/video-engine/LICENSE.upstream-MIT`: the video engine is derived from MIT-licensed work (© kajisho5) and MIT requires that notice to stay with it.

## 2. Push to GitHub
Easiest with **GitHub Desktop** (no terminal): clone the repo, copy the prepared files over it (keep the `.github` folder), then *Commit to main* and *Push origin*.
Or in a terminal, from your clone: `git add -A && git commit -m "Add Atelier v0.1.0" && git push`.

## 3. The website
The site address is **https://dr-vibess.github.io/AI-locally-uncensored-master/** and it opens the web app (Atelier Web Lite).
It works in **either** Pages mode, and never affects the desktop installers (separate workflows):
- *Deploy from a branch* (main, /root): a small `index.html` at the repo root redirects to `atelier/web/`.
- *GitHub Actions* (recommended, cleaner URL and automatic version stamping): Repo → **Settings → Pages → Source: GitHub Actions**, then Actions → *Atelier - deploy web build to GitHub Pages* → **Run workflow**.
Test it on a real phone: open it, *Add to Home Screen*, run a trim, then switch to airplane mode and reopen it.

## 4. Allow releases (one-time)
Repo → **Settings → Actions → General → Workflow permissions → Read and write permissions** (only needed if the release step reports a permissions error).

## 5. Publish the first installers
```bash
git tag v0.1.0
git push --tags
```
Actions → *Atelier - build installers* runs tests, builds 4 installers (about 10–20 min) and creates the release with `SHA256SUMS.txt`.
The tag **must** equal the `version` in `package.json` (the workflow stops if not). Later versions: see `docs/RELEASING.md`.

## 6. Test on real machines (important)
What I could and could not verify:

| Verified in my environment | NOT verified: please test |
|---|---|
| All 16 automated checks (41 tools load, real probe/cut/dry-run, safe plugin install, version + update logic) | **Windows installer + portable**: install, launch, run a tool, uninstall |
| Real Electron window: Studio, Settings, version display, update-check error handling | **macOS** `.dmg` on both Apple Silicon and Intel; first-launch warnings; FFmpeg under Rosetta |
| Linux AppImage builds with the right name and starts | **Assistant** against the real API (needs your key) |
| Web page wiring (theme, version, large-file guard, offline message, manifest/icons) in a simulated browser | **Web version in real browsers** (Android Chrome, iPhone Safari, desktop): engine download, run, install-to-home-screen, offline |
| CI workflow files are valid YAML | **CI itself**: first run may need small fixes; send me the log |
| | **Update check** against your real releases (my sandbox blocks the GitHub API) |

## 7. Warnings users will see (until you sign the apps)
Windows SmartScreen ("More info → Run anyway") and macOS Gatekeeper (right-click → Open; or `xattr -cr`). Both are explained in `docs/INSTALL.md`.
Removing them costs money: a Windows code-signing certificate, and an Apple Developer account (US$99/year) for signing + notarization. Add the certificates as repository secrets and remove `CSC_IDENTITY_AUTO_DISCOVERY: false` in the workflow when ready.

## 8. Plugin registry (optional)
For in-app *Browse & install*, host a `registry.json` (see `docs/PLUGIN-GUIDE.md`) and give users the URL, or set it as the default `registryUrl` in `src/main/settings.js`.

## 9. Before you sell or widely distribute
- **FFmpeg is GPL** in the bundled build: ship the license text (done in `THIRD_PARTY_NOTICES.md`) and link to the source. H.264/HEVC may need patent licences for commercial use. Have a lawyer review `THIRD_PARTY_NOTICES.md`.
- The installers are large (~700 MB unpacked) because a full GPL FFmpeg is included. A smaller FFmpeg build would shrink them.
- macOS FFmpeg comes from `evermeet.cx` (third party, Intel build). For a commercial release, consider building or hosting your own.

## 9b. The Token saver (Caveman) before you ship it widely
- It is **opt-in and off by default**, and the default version is `latest` (what you asked for). `latest` runs whatever Caveman publishes next on every user's computer. For a more cautious release, change `DEFAULTS.spec` in `src/main/caveman.js` to an exact version (for example `5.1.0`); users can still choose `latest` in Settings.
- Caveman's runtime programs are under their own terms (BSL-1.1 per its README). Atelier downloads them only on the user's request and bundles none of it, but read their licence if you sell Atelier.
- Needs Node.js 22.13+ on the user's computer (Atelier's built-in Node is older). The card says so and disables the button when Node is missing.
- I verified it end to end on Linux with the real tool (set up, start, request routed through the proxy, stats, clean stop). Not yet tested: Windows and macOS, and a real API key (so real token savings are unmeasured).

## 10. Ideas to improve it further
1. Code signing + auto-update (`electron-updater`) so users don't re-download manually.
2. A smaller FFmpeg build; more web tools (crop, speed, captions).
3. A first-run welcome screen and a sample file.
4. Photo / text / animation plugins using the same MCP plugin system.
5. Localisation.
