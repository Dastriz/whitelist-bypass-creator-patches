# How to use

**English** | [Русский](USAGE.ru.md)

## Components

| Component | Runs on | Purpose |
|---|---|---|
| **Creator** (this app) | Windows PC with normal internet | creates a room in a whitelisted service, holds the call and is the egress |
| **Android joiner** (`whitelist-bypass.apk`) | phone on the restricted network | VPN client that carries the phone's traffic through the call |
| **Client mode** | Windows PC | local joiner: exposes a SOCKS5 endpoint `127.0.0.1:<port>` |
| **Cloudflare Worker** (`cf-worker.js`) | Cloudflare | independent WebSocket → TCP transport |

Prebuilt files are attached to [Releases](https://github.com/Dastriz/whitelist-bypass-creator-patches/releases)
of this repo and to the [fork releases](https://github.com/Dastriz/whitelist-bypass/releases).
Original project: <https://github.com/kulikov0/whitelist-bypass>.

## 1. Install Creator (Windows)

1. Download `WhitelistBypass.Creator-0.5.4-patched-x64.exe` and run it.
   Per-user install into `%LOCALAPPDATA%\Programs\WhitelistBypass Creator`,
   Desktop and Start Menu shortcuts, uninstaller included.
   Portable alternative: unpack `WhitelistBypass-Creator-0.5.4-patched.zip` and
   run `WhitelistBypass Creator.exe`.
2. Open **Setup** (rail gear) and pick a language if needed:
   **Language → English / Русский**.
3. Closing the window hides the app to the tray and keeps tunnels running.
   To exit, use **Quit and stop tunnels** in the tray menu.

## 2. Create a room (headless)

1. Click `+` or **+ New session**.
2. Pick a platform tile: **VK**, **Telemost**, **WB Stream**, **DION**,
   **Bitrix** or **Blink**. (The rail logo button returns to this home launcher
   at any time without closing tabs or tunnels.)
3. Click **Create room**.
   - If there is no session for the platform yet, the app opens the login page
     in the tab. Log in once — cookies are saved in the profile and the app
     continues automatically.
   - Blink may ask for a QR/link login from the Blink app.
4. A **Join link** and QR code appear. The star next to the link saves the room
   to **Saved**.
5. The status badge goes `Waiting for joiner` → `Tunnel connected` once the
   joiner connects; the relay log shows `TUNNEL CONNECTED`.
6. Send the link or QR to the joiner (phone or Client mode).
7. **Close session** closes the room and stops that tab's relay.

### Join an existing room

Use the **Existing room** block: paste a room link/ID and click **Join room**.
This PC joins someone else's room and acts as the egress.

### Legacy in-browser modes

**VK web** / **Telemost web** open the site in a webview with the hook attached.
For VK you can pick **Tunnel: DC / Video**. This is the old path: slower than
headless and worse on lossy links.

## 3. Android joiner (`whitelist-bypass.apk`)

APK: `whitelist-bypass.apk` (35 MB, package `bypass.whitelist`, version 0.5.3,
Android 6.0+).

1. Install the APK (allow installation from unknown sources).
2. On the main screen press **+** / **Add your first call**. Enter a name
   (optional), paste **Call link** (or **Paste from clipboard**, or **Scan QR
   code** using the QR from the Creator window) and press **Save call**.
   The platform is detected from the link.
3. Select the call in the list and press **Connect**.
4. Allow the **VPN** prompt (asked once). If another VPN is active, turn it off.
5. Wait for **Connected** / **Tunnel active**. **Ping through tunnel** checks
   reachability of an address through the tunnel.
6. **Disconnect** or **Cancel** stops the session.

### Android settings

- **Tunnel mode**: `Video` — primary headless mode (Pion); `DC` — legacy VK
  mode (Telemost/DION always use Video).
- **VP8 settings**: `FPS`, `Batch`, `Dual track` (second track, splits outbound
  traffic), `Reliable (KCP)` — retransmits lost frames (better on lossy links,
  slightly slower).
- **Headless mode**: no visible WebView; turn off when interactive login is
  needed (VK captcha, Blink QR login).
- **Autofill**: automatically presses Join and fills the display name on the
  call page.
- **Split tunneling**: `Off` / `Bypass` (selected apps bypass the tunnel) /
  `Only` (only selected apps use the tunnel).
- **Proxy**: local SOCKS5 (`SOCKS5 host`, `SOCKS5 port`, `Authentication`:
  Auto/Manual, `Proxy only` — skip the VPN and expose SOCKS only).
- **DNS**: primary/secondary resolver inside the tunnel.
- **Reconnect on app start**: restore the last session automatically.
- **Debug logging**, **Power optimization**, **Theme**; Danger zone:
  **Forget all calls** and **Reset all settings**.

## 4. Client mode on Windows (local SOCKS)

When the joiner runs on the same PC:

1. Click **Client** on the rail.
2. Choose the platform (Telemost or VK), paste the join link, set the local port
   (default `1080`) and click **Start client**.
3. A tab opens with the call page. Press Join / allow the microphone and keep
   the tab open — signaling runs through it.
4. The relay log shows `Joiner ready. Local SOCKS: 127.0.0.1:1080`. Point the
   app or device at SOCKS5 `127.0.0.1:1080`.
5. Closing the tab stops the joiner relay.

## 5. Creator settings

**Setup** (rail gear):

- **Language** — English / Русский, applied instantly.
- **VK bot** — community token, group ID, admin user IDs, `Allow any user`,
  **Test token & group** button (see the next section).
- **Upstream proxy** — SOCKS5 `host:port`, username/password: tunnel egress goes
  through a local VPN/proxy. Useful when the PC's ISP throttles the destination.
- **Startup**:
  - **Launch with Windows** — autostart at Windows login; the window starts
    hidden in the tray (`--autostart`), tunnels and bot keep running;
  - **Auto-connect to the last saved room** — about a second after start, open
    the last favorite room (the one last starred or joined from Saved, otherwise
    the newest by saved date).
- **Runtime**: **Debug logging** (verbose relay log), **Let the joiner reach this
  local network**, **Let the joiner reach 127.0.0.1** — off by default; enable
  only if you trust the joiner.
- **Clear sessions** — delete cookies/sessions per platform (VK, Telemost,
  WBStream, DION, Bitrix, Blink). You will need to log in again.

## 6. VK bot

The bot controls Creator from a VK chat. It runs on this PC and uses the
Creator profile's cookies (platform sessions must be logged in in the app).

### VK setup

1. Create a VK community (or use an existing one).
2. Enable messages: **Manage → Messages → Community messages: on**.
3. Enable Long Poll: **Manage → Settings → API usage → Long Poll API: on**,
   API version 5.131 or newer. Event types must include **Incoming message
   (`message_new`)**.
4. Create an access token: **Manage → Settings → API usage → Access tokens →
   Create token** with community messages and community management permissions.
   Copy the token (`vk1.a...`).
5. Note the numeric **community ID** and your numeric **VK user ID** (for
   example via regvk.com or your profile link). Multiple admins: comma-separated.

### App setup

1. **Setup → VK bot**: paste the token, group ID and admin IDs.
2. Press **Test token & group** — expect `ok · <community name> · long poll
   ready`. On error check token scopes and Long Poll.
3. `Allow any user` — public mode only: anyone in the community can control
   rooms. Off by default; an empty admin list blocks all commands.
4. **Save**. Click **Bot** on the rail — the LED turns green (`Bot: On`).
5. Send `/start` to the community — the keyboard appears.

### Buttons and commands

- **VK / Telemost / WB Stream / DION / Bitrix / Blink** — create a headless room;
  the bot sends the join link when it appears.
- **Join by link** — the bot asks for a link; paste a VK/Telemost/WB/DION/Bitrix/
  Blink link and it opens a joiner tab.
- **Rooms** — active rooms list: `●` tunnel active, `○` inactive; tap a room to
  close it; **Refresh** and **Menu** buttons included.
- **Help** — command help.
- **VK legacy / VK video / TM video** — legacy browser modes.
- Text: `/start`, `/help`, `/menu`, `/vk`, `/tm`, `/wb`, `/dion`, `/bitrix`,
  `/blink`, `/vk video`, `/vk dc`, `/list`, `/close <id>`.

Notes: join-link prompt expires after 5 minutes; commands are rate-limited to
one per 600 ms per user; long polling reconnects with backoff; after 5 failures
an error popup is shown. The bot token is stored encrypted (DPAPI) in
`secrets.json`, not in `localStorage`.

## 7. Cloudflare Worker

`cf-worker.js` is an independent transport (not wired into the app UI).

1. Create a Cloudflare Worker and paste `cf-worker.js`.
2. Set variables:

| Name | Required | Meaning |
|---|---|---|
| `TUNNEL_KEY` | yes | shared secret; without it the worker returns 503 |
| `DST_ALLOWLIST` | no | comma-separated host suffixes: `example.com,cdn.example.net` |
| `ALLOWED_PORTS` | no | comma-separated ports, default `443` |

3. Connect: `wss://<worker>/apiws?dst=example.com&port=443&key=<TUNNEL_KEY>`
   (or `Authorization: Bearer <TUNNEL_KEY>`). One message up to 256 KiB, TCP
   connect timeout 15 s.

## 8. Saved rooms and auto-connect

- The star next to a join link saves the room; **Saved** on the rail opens the
  list and **Join** starts it (if the room is already open, the existing tab is
  focused).
- With **Auto-connect to the last saved room** enabled, the app starts that room
  on launch. If platform cookies are missing, the login page opens.

## 9. Troubleshooting

- **Bot is silent** — check `Test token & group`, Long Poll enabled, your ID is
  in the admin list (or `Allow any user` is on), and `Bot: On`.
- **Platform asks to log in** — log in in the opened window, or use **Clear
  sessions** for that platform and log in again.
- **Android: "Another VPN is active"** — turn off the other VPN.
- **Android: "Port busy"** — change the SOCKS5 port in Proxy settings.
- **Tunnel lost** — relay restarts automatically (up to 5 attempts); check the
  relay log. For headless, **Close session** and create the room again.
- **A site does not open through the tunnel** — verify the creator PC opens it
  directly (look at `CONNECT` / `read error` in the log). The tunnel carries
  TCP; for services tied to QUIC/UDP (for example YouTube in Chrome), try
  disabling QUIC in the browser or check reachability from the PC.
- **Window disappeared** — it is hidden in the tray; click the tray icon.
- **Language** — Setup → Language.

## 10. Security

- A room link grants access to your internet egress: anyone in the call can
  route traffic through your PC. Do not publish the link.
- **LAN/loopback** access is off by default; enable only deliberately.
- Cookies and sessions live in `%APPDATA%\whitelist-bypass-creator`; the bot
  token and upstream proxy password are in `secrets.json` (DPAPI). DION/Bitrix
  passwords are still plaintext in their cookie files because the Go binaries
  read them directly.
- `TUNNEL_KEY` on the Worker is mandatory.

## 11. Credits

- Original project: <https://github.com/kulikov0/whitelist-bypass>
- Fork with source and the Android app: <https://github.com/Dastriz/whitelist-bypass>
- Android APK is built from `android-app/` of the fork (commit `234f050`, v0.5.3).
- This repository is the patch layer, replacement UI and build tooling (MIT).
