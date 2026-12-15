# Whitelist Bypass Creator — patched build (maintenance notes)

**English** | [Русский](PATCHES.ru.md)

There is no original source in the package: only the installer
`WhitelistBypass.Creator-0.5.3-x64.exe`, which the user places in the repository
root (it is not distributed here). The patched build is assembled from it:
NSIS unpack → `app-64.7z` → `app.asar`, targeted patches, repack.

## Build

Requires Node.js 20+, 7-Zip in `PATH`, and a one-time download of Electron
45.7.0, rcedit and NSIS 3.11.

```powershell
# put WhitelistBypass.Creator-0.5.3-x64.exe into the repository root
node tools\fetch-electron.js
node tools\build.js
```

`fetch-electron.js` caches `electron-v45.7.0-win32-x64.zip`, `rcedit-x64.exe`
and `nsis-3.11.zip` in `build\tools`; repeated runs download nothing. The
runtime comes from Electron 45, `app.asar` comes from the original 0.5.3
installer; the exe is branded with the icon and version via rcedit.

If `7z` is not in `PATH`, point `SEVEN_ZIP` at it:

```powershell
$env:SEVEN_ZIP = 'C:\Program Files\7-Zip\7z.exe'
node tools\build.js
```

Output:

```
dist\WhitelistBypass-Creator-0.5.4-patched\WhitelistBypass Creator.exe
dist\WhitelistBypass-Creator-0.5.4-patched.zip
dist\WhitelistBypass.Creator-0.5.4-patched-x64.exe   (installer)
```

The build fails if any patch anchor is not matched exactly once. This prevents
silently producing a half-patched app against a different installer build.

### Installer

```powershell
node tools\build-installer.js     # exe only; portable build must already exist
node tools\build-all.js           # patches + portable + zip + exe
```

NSIS 3.x lives in `build\tools\nsis-3.11` (downloaded once, not shipped).
Override paths with `NSIS_DIR`, `OUT_DIR`, `APP_DIR`, `INSTALLER_OUT`.

- Per-user install, no admin rights: `%LOCALAPPDATA%\Programs\WhitelistBypass Creator`.
- Shortcuts: Desktop and Start Menu.
- Add/Remove Programs entry: HKCU, version 0.5.4.
- Uninstall: `Uninstall.exe` next to the app or through Apps & Features.
- `%APPDATA%\whitelist-bypass-creator` (cookies and sessions) is kept on uninstall.

## What changed

### Security

- `dist/main/window.js`: `will-attach-webview` strips Node from guest pages,
  enables `contextIsolation` and `sandbox`; `will-navigate` blocks navigating
  the shell window to external URLs.
- `dist/main/window.js`: CSP is stripped only on call hosts (VK, Telemost,
  WB Stream, DION, Bitrix, Blink); login and other pages keep their policy.
- `dist/renderer/dom.js`: `nodeintegration` and `nodeintegrationinsubframes`
  attributes removed from webviews.
- `dist/main/cookie-store.js`: cookie domains matched on label boundaries, not
  substrings (`vk.ru` no longer matches `evil-vk.ru`).
- `dist/main/cookie-store.js`: `cookies.zip` no longer contains DION/Bitrix passwords.
- `dist/main/ipc.js`: `get-call-creator-code` accepts only three known scripts.
- `index.html`: DION and Bitrix password fields are `type="password"`.
- Secrets: the VK bot token and upstream proxy password are no longer stored in
  `localStorage`; they are encrypted with `safeStorage` (DPAPI) in
  `%APPDATA%\...\secrets.json`. Legacy values migrate on first start; writes
  are serialized through a queue.

### Runtime and window

- Electron 33.4.11 → **45.7.0** (Chromium 130 → 156). `console-message` uses
  the new `(event, details)` signature; UA is built from `process.versions.chrome`.
- **Tray**: closing the window hides it; tunnels keep running. Click toggles the
  window, the menu has Open and Quit (stops tunnels). Without a tray, close works
  as before.
- exe branded with icon and version 0.5.4 via rcedit.
- Window position/size is remembered in `window-state.json` and validated against
  connected displays; maximized state is restored.

### Startup

- **Launch with Windows** (`Settings → Startup → autoLaunch`):
  `app.setLoginItemSettings({ openAtLogin, path: process.execPath, args: ['--autostart'] })`;
  writes to `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`. With
  `--autostart` the window starts hidden in the tray (`app.hasTray`).
- **Auto-connect to the last saved room** (`autoConnectLast`): 900 ms after
  start it takes `lastFavorite` (updated when starring a link or joining from
  Saved rooms), otherwise the newest `savedCalls` by `savedAt`, and calls
  `startSavedCall()` — the same path as the Join button.
- Both settings live in the Setup popup and survive restart (`localStorage`).
  Auto-connect is a no-op when the favorites list is empty.

### Client mode (joiner)

- **Client** rail button: platform (Telemost / VK), join link, local SOCKS port
  (default 1080).
- `relay.exe` is spawned as `telemost-video-joiner` / `vk-video-joiner` with
  `--ws-port` from the tab's free port and `--socks-port` from the form.
- The tab opens the link in a webview with the same hook but `IS_CREATOR=false`;
  signaling goes to the joiner relay. The call page stays visible: press Join /
  allow microphone there and keep the tab open.
- Relay log shows `Joiner ready. Local SOCKS: 127.0.0.1:<port>` and
  `...-joiner: signaling on 127.0.0.1:<port>`.
- Closing the tab or switching to headless kills the joiner relay and resets
  `tab.joiner`.

### Reliability

- `dist/main/headless-launcher.js`: `error` handlers on every `spawn` — a binary
  removed by antivirus no longer crashes the main process.
- `dist/main/headless-launcher.js`: restart of a crashed headless process with
  exponential backoff, max 5 attempts, counter reset on connect.
- `dist/main/headless-launcher.js`: login timeouts (10 min) and Blink login
  timeout (5 min); `__killRequested` keeps manual stops from counting as crashes.
- `dist/main/headless-launcher.js`: `TUNNEL CONNECTED` / `TUNNEL_LOST` markers
  update tab state and bot status.
- `dist/main/tab-manager.js`: manual session start resets the restart counter.

### Interface

- New shell: vertical rail, custom title bar (`titleBarStyle: hidden` + native
  overlay controls), chip tabs.
- Transport tiles VK / Telemost / WB Stream / DION / Bitrix / Blink; compact row
  in browser mode.
- Session screen: status badge, join link, TURN/protocol, QR plate (light
  modules on a dark card matching the window), room and uptime strip, Close
  session button.
- "device → call → egress" schematic on the empty stage.
- Log drawer with a draggable top edge (90 px … 60vh).
- Settings: sticky footer, VK token/group test, `Allow any user`, password
  fields masked, version in the header.
- `Ctrl+T` / `Ctrl+W`, `Ctrl+Tab` / `Ctrl+Shift+Tab`, `Ctrl+1..9`; tab
  middle-click close; wheel tab scroll; Esc closes popups, backdrop click closes
  settings; Enter submits join/client forms.
- Saved room duplicates focus the existing tab; per-room uptime does not reset
  on tab switch; the headless start screen hides the empty log drawer and
  session strip and shows the "Not started" badge.
- Rail logo is a Home button: it deselects the active tab and shows the home
  launcher/stage; tabs and tunnels keep running, launcher tiles create a new
  tab when pressed from home.
- Segoe UI + Bahnschrift + Cascadia Mono; default Electron menu removed.

### Interface language (English / Русский)

- Settings → Language: `English` / `Русский` switch, saved in `localStorage`
  (`uiLang`), applied instantly without reload.
- Dictionary `overrides/dist/renderer/i18n.js`: English strings are keys,
  `__t(text, vars)` for dynamic strings, `__setLang()` switches.
- Static DOM nodes are translated from the dictionary; dynamic strings use
  `__tr` in `dom.js`, `tab-manager.js`, `index.js`, `saved-calls.js`, `ui.js`.
- `langchange` re-renders tabs, content, badge and saved-room list.
- The bot receives `lang` on start: messages, `/help`, keyboards and room list
  switch to Russian (`Войти по ссылке`, `Комнаты`, `Помощь`, `Обновить`, `Закрыл …`).
- The NSIS installer stays English.

### Bot

- Admin allowlist, **fail-closed**: an empty list no longer opens the bot to
  everyone. Explicit `Allow any user` toggle for public mode.
- "Test token & group" in Settings checks `groups.getLongPollServer` and the
  community name.
- `/help`, unknown-command hint, Rooms / Refresh / Menu buttons.
- Room statuses in the list: ● active, ○ inactive; room closes from the button.
- Join prompt TTL 5 minutes (previously stuck forever).
- Per-user rate limit 600 ms, long-poll backoff up to 30 s, UI popup after 5
  consecutive failures.
- Accepts `vk.com/call/join` and `vk.me`, not only `vk.ru`.
- Reworked keyboard: 6 platforms, join, rooms/help, legacy modes.
- Token is no longer logged on start.

### Autoclick

- `once('destroyed')` instead of accumulating listeners.
- Telemost accepts both «Впустить» and "Admit".

## Cloudflare Worker

`cf-worker.js` was rewritten and is key-protected.

| Variable | Required | Meaning |
|---|---|---|
| `TUNNEL_KEY` | yes | shared secret; without it the worker returns 503 |
| `DST_ALLOWLIST` | no | comma-separated host suffixes: `example.com,cdn.example.net` |
| `ALLOWED_PORTS` | no | comma-separated ports, default `443` |

Client URL:

```
wss://<worker>/apiws?dst=example.com&port=443&key=<TUNNEL_KEY>
```

`Authorization: Bearer <TUNNEL_KEY>` is also accepted. Limits: one message up to
256 KiB, TCP connect timeout 15 s, default port 443.

## Verified

- `asar` round-trip: unpack → pack → unpack, all 309 files match by SHA-256.
- App launches and stays alive; CDP probe: `window.bridge` present,
  `#headlessBadge` present, no renderer errors.
- New shell: rail, 6 transport tiles, stage, settings with `Allow any user` and
  bot test, session close, settings persistence — no renderer errors.
- Guest webview: `typeof require === "undefined"`, `typeof process === "undefined"`,
  `executeJavaScript` still works (`1 + 1 === 2`).
- Bot: `node tools/test-bot.js` — 0 failures; allowlist, allow-all, links of all
  six platforms, modes, keyboards, help, rate limit, tab creation by link.
- Installer: silent install → launch installed exe → same CDP probes → silent
  uninstall; folder, shortcuts (Desktop, Start Menu) and HKCU key removed.
- Electron 45: `Chrome/156`, guest without `require`/`process`, `console-message`
  with `[CALL_STATUS]` does not crash main.
- Tray: `window.close()` → window hidden (`MainWindowHandle = 0`), process alive.
- Secrets: token and password saved → `secrets.json` without plaintext,
  `localStorage` without `token`/`pass`; fields restored from DPAPI after restart.
- Client mode: popup, link validation, `Client · Telemost` tab, webview on the
  link, relay `--mode telemost-video-joiner --ws-port 10001 --socks-port 1085`,
  `modeSelect` hidden, no renderer errors.
- Joiner relay signaling checked directly: `ice-servers` + `create-offer`
  receives SDP (`{"type":"response","data":{"type":"offer",...}}`) in both
  `telemost-video-joiner` and `vk-video-joiner`.
- Language: `en → ru`: htmlLang=ru, «НЕТ АКТИВНОЙ СЕССИИ», «Избранное»,
  «Токен сообщества», «Настройки», «Сохранить», «Режим клиента»,
  «Вставьте ссылку входа.», `__t('Tunnel connected') = Туннель подключён`;
  `ru → en` restores English; language persists after restart.
- Bot RU: `/help` → «Команды VK-бота», keyboard «Комнаты» / «Войти по ссылке»,
  room list with «бот» prefix; `node tools/test-bot.js` — failures: 0.
- Startup: `autoLaunch=true` → `getLoginItemSettings.openAtLogin=true`, entry in
  HKCU Run; `autoLaunch=false` → entry removed. `--autostart`: process alive,
  `MainWindowHandle=0`. Auto-connect: after restart with a saved Telemost room a
  `Telemost` tab is created and joins; without a session the login page opens
  (`No Yandex session found, opening login.`).
- UX flow audit: welcome → launcher → VK create/login webview → legacy VK web
  with hook and relay → client mode → saved panel → RU settings, no renderer errors.
  Shortcuts: Ctrl+T/Ctrl+W, Ctrl+Tab wrap, middle-click close, Enter on empty
  join field shows the validation message; window bounds restored from state file.

Run probes with an isolated profile so real settings are not touched:

```powershell
& '...\WhitelistBypass Creator.exe' --user-data-dir="$env:TEMP\wb-probe" --remote-debugging-port=9333
```

## Not done (next wave)

- Live creator↔joiner client mode test: requires a real room and pressing Join
  in the call page; signaling and relay spawn are verified, media plane is not.
- Single Go binary with subcommands instead of seven (~105 MB payload).
- DION/Bitrix cookie files stay plaintext because the Go binaries read them.
- Auto-update, code signing, `WebContentsView` instead of `<webview>`.
