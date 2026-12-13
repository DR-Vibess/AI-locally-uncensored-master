# Writing a plugin

A plugin is a folder (zipped for distribution) with a `plugin.json` and an MCP server.

```json
{
  "id": "photo-tools",                 // lowercase letters, digits, hyphens
  "name": "Photo Tools",
  "version": "1.0.0",
  "category": "photo",
  "description": "Crop, retouch and export images.",
  "command": { "python": "server.py" },   // or { "node": "server.js" }; extra args via "args": []
  "env": {},
  "needsFFmpeg": false,
  "permissions": ["reads and writes the files you choose"],
  "agentTools": ["crop", "export"],       // optional allow-list exposed to the Assistant
  "license": "MIT"
}
```

Optional manifest fields: `"defaultEnabled": false` keeps the plugin off until the user (or a Settings screen) turns it on, and `${userData}` inside an `env` value is replaced with Atelier's per-user data folder.

The server must implement MCP over stdio (newline-delimited JSON-RPC 2.0): `initialize`, `tools/list`, `tools/call`.
The `instructions` string returned by `initialize` is given to the Assistant as usage guidance.
Mark positional arguments with the description prefix `(positional 1)`, `(positional 2)` so Studio shows file pickers.

## Publishing

1. Zip the folder (`plugin.json` at the top level) and attach it to a GitHub release.
2. `sha256sum photo-tools.zip`
3. Add an entry to your `registry.json` (see `registry.example.json`) and host it (GitHub Pages or raw.githubusercontent.com).
4. Users paste the registry URL in **Plugins → Browse & install**. Atelier refuses downloads without a matching checksum.
