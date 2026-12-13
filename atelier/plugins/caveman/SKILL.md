---
name: caveman-token-saver
description: 'Report on Atelier\'s optional Caveman Token saver: whether it is set up and running, and how many tokens it has saved. Use whenever the user asks about token savings, token usage, cost or "too many tokens", whether the token saver or Caveman or the local proxy is on, or how much it has helped, even if they do not name Caveman. Read-only: you can check and report, but you cannot install, start, stop or change it.'
---

# Caveman Token Saver (read-only)

Caveman is an optional tool the user switches on in **Settings → Token saver**. While it is on, the Assistant's requests pass through a local proxy that trims what is sent to the model. You have two read-only tools and no way to change it.

## Tools
- `status`: JSON with `nodeOk`, `installed`, `proxyRunning`, `port`, `mode`, `caveman` (version), `telemetry`.
- `stats`: Caveman's own local report of tokens saved. It runs a command and takes a few seconds, so call it once per question.

## How to answer
**"Is it on / working?"** Call `status`. Say whether `proxyRunning` is true and which `mode` it is in.
- `mode: "record"` only measures and never changes requests, so nothing is saved by design. Tell the user to switch Mode to *Compress* in Settings if they want savings.
- Not installed, or not running: say so, and point to Settings → Token saver. You cannot start it for them.

**"How much has it saved?"** Call `stats` and relay what it reports in plain words.
- If it says savings are *unavailable* or that no comparisons are recorded yet, say there is no data yet and savings will show after more Assistant use. Do not estimate, round up or invent a figure: the user may make decisions from your number, and a made-up one is worse than none.
- Numbers are Caveman's local estimates, not a bill. Say so when you give one.
- Be honest about expectations: short chats save little; long chats with large tool results save more.

**Anything else** (changing the version, port or API address, installing, removing): you cannot do it. Tell the user it is in Settings → Token saver.
