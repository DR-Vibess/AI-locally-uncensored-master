# Privacy

Atelier runs on your computer. This covers the **desktop app** and the **web version**. Last updated for v0.1.0.

## Short version
- **No telemetry, no accounts, no analytics, no advertising, no cookies.** Atelier has no server of its own.
- **Your media stays local.** Files are read and written only where you choose.

## Desktop app
Network use happens only when you start it:
- **Assistant:** your messages and tool results go to the API address in Settings, using your own API key. Do not paste anything you would not send to that provider; review that provider's terms.
- **Plugin registry:** when you press Load/Install, Atelier downloads from the registry URL you entered. Downloads are verified with a SHA-256 checksum and must use https.
- **Check for updates:** when you press the button, Atelier asks the GitHub Releases API for the newest version number. No identifiers are sent (GitHub sees your IP address, as with any request).
- **API key** is encrypted with your operating system's secure storage and never written in plain text.
- Plugins you install can do what their listed permissions say. Install only plugins you trust.
- **Token saver (optional, off by default):** only if you turn it on in Settings. Atelier then (1) runs the third-party Caveman tool from npm using Node.js on your computer, (2) downloads its signed program files (about 210 MB) from GitHub, and (3) runs a local proxy on `127.0.0.1` that your Assistant requests pass through before going on to the Anthropic API. The proxy can see your prompts and API key, but only on your computer; it forwards to the standard Anthropic address. Caveman's usage telemetry is **switched off** by Atelier unless you tick the opt-in box. Caveman has optional cloud features (accounts, dashboards); Atelier does not use them. Caveman keeps its own local data in the app's `caveman` folder (Settings → Token saver → Remove deletes it).
- Local files: settings and plugins are stored in your user profile folder (see `docs/INSTALL.md`).

## Web version (Lite)
- Files are processed inside your browser tab using FFmpeg compiled to WebAssembly. They are **never uploaded**.
- **Cookies:** none are set.
- **Stored on your device:** your theme choice (local storage) and a cache of the app files and the ~30 MB FFmpeg engine (so it works offline). Clear them in your browser's site settings at any time.
- **Third parties:** the engine is loaded from the jsDelivr CDN, which sees a normal page request (including your IP address). The page is hosted on GitHub Pages, which keeps its own logs under GitHub's privacy statement.

## Contact
Questions or concerns: open an issue at https://github.com/DR-Vibess/AI-locally-uncensored-master/issues
