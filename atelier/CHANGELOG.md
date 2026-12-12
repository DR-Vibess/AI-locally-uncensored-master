# Changelog
Format: [Keep a Changelog](https://keepachangelog.com), versions follow [SemVer](https://semver.org).

## [Unreleased]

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
