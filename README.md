# Whitelist Bypass Creator — patched build

**English** | [Русский](README.ru.md)

Patch layer, replacement UI and build tooling for the Windows app
**Whitelist Bypass Creator 0.5.3**. The result is a patched 0.5.4 build on
Electron 45.7.0 with hardened webviews, a redesigned console interface,
English/Russian UI, a reworked VK bot, client (joiner) mode, tray, autostart and
DPAPI-encrypted secrets.

The original 0.5.3 installer and its Go binaries are **not** included in this
repository — see [Scope and license](#scope-and-license).

**Download:** [Releases](https://github.com/Dastriz/whitelist-bypass-creator-patches/releases) —
Windows installer, portable zip, Android joiner APK.
**Usage guide:** [docs/USAGE.md](docs/USAGE.md) (English) · [docs/USAGE.ru.md](docs/USAGE.ru.md) (Русский).
**Original project:** [kulikov0/whitelist-bypass](https://github.com/kulikov0/whitelist-bypass).

![Launcher](docs/screenshots/launcher-en.png)

| Headless session | Settings (RU) |
|---|---|
| ![Headless](docs/screenshots/headless-en.png) | ![Settings](docs/screenshots/settings-ru.png) |

## What it does

The creator machine holds a call in a service that survives the network
whitelist (VK, Telemost, WB Stream, DION, Bitrix, Blink) and acts as an egress
gateway: TCP traffic is tunneled through the call's WebRTC media/DataChannel.
A joiner on the restricted device joins the same call and receives a local
SOCKS endpoint. A Cloudflare Worker (WebSocket → TCP) is included as an
independent transport.

## Features

**Transports**
- Six headless creators: VK, Telemost, WB Stream, DION, Bitrix, Blink.
- Legacy in-browser modes for VK (DC / video) and Telemost (video) with hooks.
- **Client mode** (joiner): Telemost / VK join link + local SOCKS port
  (`relay --mode *-joiner`), the call page stays visible in a webview.
- Cloudflare Worker `cf-worker.js`: key-authenticated WS→TCP tunnel with host,
  port and message-size limits.
- **Android joiner APK** (`whitelist-bypass.apk`) built from the upstream
  android-app source and attached to Releases.

**Interface**
- Console-style shell: rail, custom Electron title bar (native overlay),
  transport tiles, stage schematic, headless control room with QR plate,
  room/uptime/Close-session strip, resizable log drawer.
- **English / Русский** live switch in Settings (UI + bot), persisted.
- Tray: closing the window hides to tray, tunnels keep running; menu Open / Quit.
- Settings: launch with Windows (starts hidden in tray), auto-connect to the
  last saved room, token/group test, allow-any-user switch, upstream SOCKS,
  LAN/loopback toggles, per-platform session cleanup.
- Remembered window position/size (validated against connected displays).
- Shortcuts: `Ctrl+T`, `Ctrl+W`, `Ctrl+Tab` / `Ctrl+Shift+Tab`, `Ctrl+1..9`,
  middle-click tab close, wheel tab scroll, `Esc` closes popups, `Enter`
  submits join/client forms.

**Security and reliability**
- Guest webviews: `nodeIntegration` off, `contextIsolation` + `sandbox` on,
  no preload, navigation locked to the shell window; CSP stripped only on call
  hosts; domain-boundary cookie matching.
- Bot and upstream proxy password encrypted with `safeStorage` (DPAPI) in
  `secrets.json`; legacy `localStorage` values migrate on first start; secret
  writes are serialized.
- Bot access is fail-closed: admin IDs are required unless *Allow any user* is
  enabled.
- Headless supervisor: `spawn` error handlers, restart with exponential backoff,
  login timeouts, `TUNNEL CONNECTED` / `TUNNEL_LOST` status propagation.
- `cookies.zip` export no longer contains DION/Bitrix passwords.
- VK bot: `/help`, room statuses, join links for all six platforms, 5-minute
  join-prompt TTL, per-user rate limit, long-poll backoff, token no longer
  logged.

**Runtime**
- Electron 45.7.0 (Chromium 156), branded exe (icon + version 0.5.4.0).
- NSIS installer (per-user, no admin), uninstaller, Start Menu / Desktop
  shortcuts.

## Repository layout

```
cf-worker.js                 Cloudflare Worker (WS -> TCP)
installer/
  installer.nsi              NSIS setup script (per-user install + uninstall)
  app.ico                    exe/shortcut icon
overrides/                   files copied over the extracted app.asar
  index.html                 new shell markup
  styles/main.css            console theme
  dist/renderer/i18n.js      EN/RU dictionary + live language switch
  dist/renderer/ui.js        shell extras (tray-independent UI logic)
  dist/bot/bot-manager.js    reworked VK bot
  dist/bot/keyboard.js       bot keyboards (EN/RU)
tools/
  fetch-electron.js          downloads Electron 45.7.0, rcedit, NSIS 3.11
  asar-extract.js / asar-pack.js
  apply-patches.js           asserted string patches for the 0.5.3 dist JS
  build.js                   installer -> runtime assembly -> portable + zip
  build-installer.js         NSIS compile
  build-all.js               full pipeline
  test-bot.js                bot logic tests (no network)
  cdp-*.js, probe-*.js       CDP / signaling probes
docs/
  PATCHES.md                 maintenance notes (English)
  PATCHES.ru.md              maintenance notes (Russian)
  USAGE.md                   user guide: creator, Android, client mode, bot, worker
  USAGE.ru.md                то же на русском
  screenshots/
CHANGELOG.md / CHANGELOG.ru.md
```

## Requirements

- Windows 10/11 x64
- Node.js 20+
- 7-Zip in `PATH` (or set `SEVEN_ZIP` to `7z.exe`)
- The original installer `WhitelistBypass.Creator-0.5.3-x64.exe` placed in the
  repository root (not distributed here)

## Build

```powershell
node tools/fetch-electron.js     # caches Electron 45.7.0, rcedit, NSIS 3.11
node tools/build-all.js          # patches -> portable folder -> zip -> setup exe
```

Output:

```
dist/WhitelistBypass-Creator-0.5.4-patched/WhitelistBypass Creator.exe
dist/WhitelistBypass-Creator-0.5.4-patched.zip
dist/WhitelistBypass.Creator-0.5.4-patched-x64.exe
```

`apply-patches.js` asserts every anchor: if the upstream 0.5.3 build differs,
the build fails instead of silently producing a half-patched app. The asar
packer has a self-test round trip before patches are applied.

## Tests and probes

```powershell
node tools/test-bot.js
```

Expected: `failures: 0` (access control, join-link detection, modes, keyboards,
help, throttle, RU localization).

UI and runtime probes run against a live app started with an isolated profile:

```powershell
& '.\dist\WhitelistBypass-Creator-0.5.4-patched\WhitelistBypass Creator.exe' `
  --user-data-dir="$env:TEMP\wb-probe" --remote-debugging-port=9333
node tools/cdp-ui-probe.js        # shell, 6 tiles, settings, guest sandbox
node tools/cdp-console-probe.js   # Electron 45 console-message handler
node tools/cdp-i18n-probe.js      # EN <-> RU, persistence
node tools/cdp-joiner-probe.js    # client mode tab + relay spawn
node tools/cdp-startup-probe.js   # autostart / auto-connect
node tools/cdp-logic-probe.js     # shortcuts, tab close, bounds
```

## Cloudflare Worker

Deploy `cf-worker.js` and set:

| Variable | Required | Meaning |
|---|---|---|
| `TUNNEL_KEY` | yes | shared secret; the worker answers 503 without it |
| `DST_ALLOWLIST` | no | comma-separated host suffixes |
| `ALLOWED_PORTS` | no | comma-separated ports, default `443` |

Client URL:

```
wss://<worker>/apiws?dst=example.com&port=443&key=<TUNNEL_KEY>
```

`Authorization: Bearer <TUNNEL_KEY>` is accepted as well. One WS message is
capped at 256 KiB, TCP connect timeout is 15 s.

## Scope and license

- Original project: <https://github.com/kulikov0/whitelist-bypass>.
  This repository is a patch layer over its Windows installer 0.5.3.
- Android joiner APK is built from `android-app/` of the upstream source fork
  <https://github.com/Dastriz/whitelist-bypass> (commit `234f050`, v0.5.3) and
  published in Releases.
- This repository's code — patch scripts, replacement UI, bot manager, worker,
  installer script, tests — is licensed under the [MIT License](LICENSE).
- The original `WhitelistBypass.Creator-0.5.3-x64.exe`, its bundled Go binaries
  (`relay.exe`, `headless-*-creator.exe`) and Electron runtime are third-party
  software; they are **not** included here and are **not** covered by the MIT
  license. The build takes `app.asar` and the Go binaries from the original
  installer supplied by the user.
- Passwords of DION/Bitrix accounts are still stored in plaintext in their
  cookie files because the Go binaries read them directly.
- DION/Bitrix/Blink/Telemost/VK session cookies are stored as files in
  `%APPDATA%\whitelist-bypass-creator`; keep that folder private.

## Поддержать разработчика · Donations

Если вы считаете проект полезным и хотите поддержать разработку — реквизиты ниже.
If you find this project useful and wish to support development, use the details below.

### Картой или переводом · Card or transfer

| Способ / Method | Реквизиты / Details |
|---|---|
| ЮMoney — карта, СБП | [4100 1196 9994 0503](https://yoomoney.ru/to/4100119699940503) |
| CloudTips — карта, СБП | [pay.cloudtips.ru/p/0355092c](https://pay.cloudtips.ru/p/0355092c) |

### Криптовалюта · Crypto

| Сеть / Network | Адрес / Address |
|---|---|
| ETH, USDT (ERC-20), USDC | `0xe829c84002a7f715b54f86e2d8c3459c7923a196` |
| USDT (TRC-20), TRON | `TEqTakn9BNgR4XxtV1Rv1NVruXAucCuQsm` |
| Bitcoin (BTC) | `17es4RLra8AiG3NJTXkSx3aTXAdy8qKkRx` |
| Litecoin (LTC) | `LVcs4KYRg9pcA7Fympqcq65TvkqTVH4JWW` |

> Проверяйте адрес и сеть перед переводом: средства, отправленные в чужую сеть, вернуть нельзя.
> Always check the address and network: funds sent on the wrong network cannot be recovered.
