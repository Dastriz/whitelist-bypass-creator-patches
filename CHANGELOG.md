# Changelog

**English** | [Русский](CHANGELOG.ru.md)

## 0.5.4-patched — 2026-12-15

Patch build on top of Whitelist Bypass Creator 0.5.3 (original binaries and
Go runtime are not part of this repository).

### Runtime
- Electron 33.4.11 → 45.7.0 (Chromium 156); `console-message` migrated to the
  `(event, details)` signature; UA derived from `process.versions.chrome`.
- Branded exe (icon, product/version 0.5.4.0) via rcedit.
- System tray: close hides to tray, tunnels keep running; Open / Quit menu.
- `--autostart` starts hidden in the tray.
- Remembered window position and size, validated against displays.
- `safeStorage` (DPAPI) for the VK bot token and upstream proxy password.

### UI
- Console shell: rail, custom title bar, transport tiles, stage schematic,
  headless room screen with QR plate, room/uptime/Close session strip,
  resizable log drawer, sticky settings footer.
- English / Русский live switch (UI + bot), persisted in `uiLang`.
- Saved-room duplicates focus the existing tab; Enter submits join/client forms.
- Headless start screen hides the empty log drawer and session strip and shows
  the "Not started" badge; switching from a connected tab no longer leaves a
  stale badge.
- QR plate follows the dark theme: light modules on a dark card instead of a
  white square.
- Rail logo button returns to the home launcher: open tabs and tunnels keep
  running, the launcher tiles start a new tab from home.
- Shortcuts: Ctrl+T, Ctrl+W, Ctrl+Tab / Ctrl+Shift+Tab, Ctrl+1..9; tab
  middle-click close; wheel tab scroll.
- Launch with Windows and auto-connect to the last saved room.

### Bot
- Fail-closed admin list, explicit `Allow any user` switch.
- Token/group test in Settings (`groups.getLongPollServer` + `groups.getById`).
- `/help`, unknown-command hint, Rooms / Refresh / Menu buttons.
- Room statuses (●/○), join prompt TTL (5 min), per-user rate limit (600 ms),
  long-poll backoff up to 30 s, error popup after 5 failures.
- Join links: `vk.ru`, `vk.com`, `vk.me`, Telemost, WB Stream, DION, Bitrix, Blink.
- EN/RU messages and keyboards; token no longer logged.

### Client mode (joiner)
- Client popup: platform, join link, local SOCKS port.
- Spawns `relay --mode telemost-video-joiner|vk-video-joiner --ws-port … --socks-port …`.
- Webview opens the join link with the hook and `IS_CREATOR=false`.

### Security
- Guest webviews: no Node, `contextIsolation`, `sandbox`, no preload, navigation
  guard; CSP stripped only on call hosts.
- `secret-get` / `secret-set` IPC with serialized writes.
- Cookie domains matched on label boundaries; DION/Bitrix passwords removed
  from `cookies.zip` export.
- `get-call-creator-code` restricted to three known scripts.
- Blink/Telemost login timeouts; `spawn` error handlers; restart backoff.

### Tooling
- Reproducible pipeline: original installer + Electron zip + patches + overrides
  → portable folder, zip, NSIS setup.
- Asserted patch anchors; asar round-trip self-test; rcedit branding.
- Bot unit tests; CDP probes for UI, i18n, secrets, startup, joiner, shortcuts.

### Releases and docs
- GitHub Releases: Windows installer, portable zip, Android joiner APK
  (`whitelist-bypass.apk`, built from the upstream fork `android-app`, commit
  `234f050`, v0.5.3).
- Bilingual usage guide (`docs/USAGE.md`, `docs/USAGE.ru.md`) covering creator,
  Android joiner, client mode, VK bot setup, worker and troubleshooting.
- Origin credit: original project <https://github.com/kulikov0/whitelist-bypass>.
