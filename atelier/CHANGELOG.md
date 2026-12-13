# Changelog
Format: [Keep a Changelog](https://keepachangelog.com), versions follow [SemVer](https://semver.org).

## [Unreleased]

## [0.2.0] - 2026-12-13
### Added
- **Brief mode** for the Assistant (toggle on the Assistant screen, or Settings → Reply style): short, plain replies to cut output tokens. It shortens wording only; the Assistant still probes first, verifies results, and keeps warnings, paths and errors complete.
- **Token saver (optional, off by default):** Settings → Token saver sets up [Caveman](https://getcaveman.dev) via `npx @caveman-ai/cli` and routes the Assistant's requests through a local proxy on `127.0.0.1` to send fewer input tokens. Linked to your Assistant API key and model. Needs Node.js 22.13+ on your computer. Telemetry to Caveman is off unless you opt in; consent notice before the first download (about 210 MB); version field accepts `latest` or an exact version to pin; fails open (the Assistant goes direct if the proxy is unavailable).
- **Caveman Token Saver plugin** (bundled, off until the Token saver is on): read-only `status` and `stats` tools so you can ask the Assistant how much it saved. The model cannot install, start or stop anything. Its guidance is a proper `SKILL.md` (single source of truth) that tells the Assistant never to invent savings figures when Caveman reports none; four test prompts for it are in `plugins/caveman/evals/` (written, not yet run against a live model).
- Plugin system: `"defaultEnabled": false` for opt-in plugins, and a `${userData}` placeholder for a plugin's `env`.
### Notes
- Savings depend on your chats and are local estimates, not a bill. Short conversations save little.

## [0.1.0] - 2026-12-12
First tracked release.
### Added
- Desktop app (Electron) with Studio, Assistant, Plugins and Settings; 41 FFmpeg-backed video/audio tools via the bundled video-engine plugin.
- Standalone installers: Windows (installer + portable), macOS (Apple Silicon + Intel `.dmg`), Linux (`.AppImage`), each bundling Python and FFmpeg.
- Web version (PWA): installable on phones, tablets and desktops; works offline after the first run; trim, convert, GIF, audio extract, resize, mute.
- Version number shown in Settings → About and on the web page; manual *Check for updates* (contacts GitHub only when pressed).
- App icon and web icon set; privacy & cookies page for the web build.
- CI: tests, installer builds with checksums, GitHub Pages deploy, tag/version guard.
### Notes
- Windows and macOS installers are unsigned (expect first-run warnings; see `docs/INSTALL.md`).
