# Third-party notices

Atelier includes or downloads the following. Keep this file with every distribution.

| Component | Where | License | Notes |
|---|---|---|---|
| **ffmpeg-skill** (video engine scripts) | `plugins/video-engine/engine` | MIT, © 2026 kajisho5 | **The copyright and permission notice must stay with every copy** (`plugins/video-engine/LICENSE.upstream-MIT`). Modified for Atelier. |
| **FFmpeg** (`ffmpeg`, `ffprobe`) with x264/x265 | bundled in installer (`runtime/ffmpeg`), from BtbN/FFmpeg-Builds "gpl" build | **GPL v3** (build includes GPL components) | Run as a separate program. You must ship the GPL text and make the corresponding source available (link: https://github.com/BtbN/FFmpeg-Builds and https://ffmpeg.org/download.html). H.264/HEVC encoders may carry patent-licensing obligations for commercial distribution. |
| **Python** (python-build-standalone) | bundled in installer (`runtime/python`) | PSF License | https://github.com/astral-sh/python-build-standalone |
| **Electron / Chromium** | application shell | MIT / BSD and others | Chromium's notices are shipped by Electron as `LICENSES.chromium.html`. |
| **adm-zip** | plugin installer | MIT | |
| **ffmpeg.wasm** (`@ffmpeg/*`) | web build only, loaded from a CDN at runtime | MIT wrapper; core contains GPL FFmpeg components | |

This is a practical summary, not legal advice. Have a lawyer review it before commercial release.

## Optional, downloaded on request (not bundled)
| Component | Where it comes from | Licence |
|---|---|---|
| **Caveman** CLI (`@caveman-ai/cli`) and its program files, used by *Settings → Token saver* | npm and GitHub (JuliusBrussee/caveman); downloaded only if you set up the Token saver | CLI: Apache-2.0 as published on npm (© Julius Brussee). Its runtime programs have their own terms (its README describes them as BSL-1.1). Read Caveman's licences before redistributing or using it commercially. Atelier ships none of Caveman's code. |
