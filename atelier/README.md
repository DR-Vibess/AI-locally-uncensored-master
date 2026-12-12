# Atelier  ·  v0.1.0

A desktop studio that combines **AI agents** with installable **skills and plugins**.
The first skill is **video & audio editing** (41 FFmpeg-backed tools). Photo, text and animation skills plug into the same system.

> "Atelier" is a working name. Change it in `package.json` (`name`, `productName`, `build.appId`), `src/renderer/index.html` and `src/renderer/app.js`.

## What you get

- **Studio**: pick a tool, get an auto-generated form (drag & drop files, dry-run preview, one-click run).
- **Assistant**: describe the job in plain words; the agent plans, calls tools, verifies and reports. Uses *your* API key.
- **Plugins**: enable/disable, remove, and install new ones from a registry, from inside the app. No terminal.
- **Settings**: 7 themes, API key (encrypted), default output folder, environment check.
- **Standalone**: installers bundle their own Python and FFmpeg. Users install nothing else.
- **Private**: no telemetry, no cookies. See `PRIVACY.md`.

## How it works

```
Renderer (UI) ──IPC──▶ Main process ──stdio JSON-RPC (MCP)──▶ Plugin process(es)
                         │  PluginManager  (discover / enable / install with SHA-256 check)
                         │  Agent          (Anthropic tool-use loop over plugin tools)
                         └  Runtime        (bundled or system Python + FFmpeg)
```

A **plugin is any program that speaks MCP over stdio** (Python or Node today). Its tools appear in Studio automatically
(forms are generated from each tool's JSON schema) and in the Assistant (tools + the plugin's own usage guidance).
Adding a photo editor = writing another MCP server and a `plugin.json`. See `docs/PLUGIN-GUIDE.md`.

## Run from source

```bash
npm install
npm run dev:runtime     # downloads Python + FFmpeg into build/ (or have python3 and ffmpeg on PATH)
npm start
npm test                # headless test of the plugin pipeline (needs python3 + ffmpeg)
```

## Install (for users)

See **[docs/INSTALL.md](docs/INSTALL.md)**: Windows, macOS (Apple Silicon + Intel), Linux, and the web/mobile version.

## Build installers (for you)

Push a tag that matches the version in `package.json` (`git tag v0.1.0 && git push --tags`) and GitHub Actions builds
Windows (`.exe` installer + portable), macOS (`.dmg`, Apple Silicon and Intel) and Linux (`.AppImage`), then publishes them
with checksums on the Releases page. See **[docs/RELEASING.md](docs/RELEASING.md)** and **[docs/NEXT-STEPS.md](docs/NEXT-STEPS.md)**.

## Browser version (web / mobile)

`web/` is a static, installable "Lite" build (a PWA: trim, convert, GIF, audio extract, resize, mute) using ffmpeg.wasm.
It is deployed to GitHub Pages by `.github/workflows/atelier-pages.yml` (repo root). A browser cannot run the Python engine,
so the web build is intentionally smaller than the desktop app.

## Versioning

One source of truth: `version` in `package.json` ([SemVer](https://semver.org)). Desktop installers, Settings → About and the web
build all show it. History is in [CHANGELOG.md](CHANGELOG.md).

## Licensing

Atelier's own code: MIT (`LICENSE`). The video engine is derived from MIT-licensed work whose notice must stay
(`plugins/video-engine/LICENSE.upstream-MIT`). Bundled FFmpeg is GPL. Read `THIRD_PARTY_NOTICES.md`.
