# Atelier

A desktop studio that combines **AI agents** with installable **skills and plugins**.
The first skill is **video & audio editing** (41 FFmpeg-backed tools). Photo, text and animation skills plug into the same system.

> "Atelier" is a working name. Change it in `package.json` (`name`, `productName`, `build.appId`), `src/renderer/index.html` and `src/renderer/app.js`.

## What you get

- **Studio**: pick a tool, get an auto-generated form (drag & drop files, dry-run preview, one-click run).
- **Assistant**: describe the job in plain words; the agent plans, calls tools, verifies and reports. Uses *your* API key.
- **Plugins**: enable/disable, remove, and install new ones from a registry, from inside the app. No terminal.
- **Settings**: 7 themes, API key (encrypted), default output folder, environment check.
- **Standalone**: installers bundle their own Python and FFmpeg. Users install nothing else.
- **Private**: no telemetry. See `PRIVACY.md`.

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

## Build installers

Push a tag (`git tag v1.0.0 && git push --tags`) and GitHub Actions builds Windows (`.exe` installer + portable),
macOS (`.dmg`) and Linux (`.AppImage`). See `docs/NEXT-STEPS.md`.

## Browser version

`web/` is a static "Lite" build (trim, convert, GIF, audio extract, resize, mute) using ffmpeg.wasm, deployed to
GitHub Pages by `.github/workflows/pages.yml`. A browser cannot run the Python engine, so the web build is intentionally smaller.

## Licensing

Atelier's own code: MIT (`LICENSE`). The video engine is derived from MIT-licensed work whose notice must stay
(`plugins/video-engine/LICENSE.upstream-MIT`). Bundled FFmpeg is GPL. Read `THIRD_PARTY_NOTICES.md`.
