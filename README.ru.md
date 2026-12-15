# Whitelist Bypass Creator — patched build

[English](README.md) | **Русский**

Слой патчей, новая оболочка и сборочные инструменты для Windows-приложения
**Whitelist Bypass Creator 0.5.3**. На выходе — патченная сборка 0.5.4 на
Electron 45.7.0: усиленные webview, консольный интерфейс, языки English/Русский,
переработанный VK-бот, режим клиента (joiner), трей, автозапуск и шифрование
секретов через DPAPI.

Оригинальный установщик 0.5.3 и его Go-бинарники в репозиторий **не входят** —
см. [Лицензия и границы](#лицензия-и-границы).

**Скачать:** [Releases](https://github.com/Dastriz/whitelist-bypass-creator-patches/releases) —
установщик и портатив для Windows, Android joiner APK.
**Инструкция:** [docs/USAGE.ru.md](docs/USAGE.ru.md) (Русский) · [docs/USAGE.md](docs/USAGE.md) (English).
**Оригинальный проект:** [kulikov0/whitelist-bypass](https://github.com/kulikov0/whitelist-bypass).

![Лаунчер](docs/screenshots/launcher-en.png)

| Сессия headless | Настройки (RU) |
|---|---|
| ![Headless](docs/screenshots/headless-en.png) | ![Настройки](docs/screenshots/settings-ru.png) |

## Что это

ПК создаёт комнату в сервисе из белого списка (VK, Telemost, WB Stream, DION,
Bitrix, Blink) и работает шлюзом выхода: TCP-трафик идёт через WebRTC-медиа или
DataChannel звонка. Устройство в ограниченной сети входит в тот же звонок и
получает локальный SOCKS. Cloudflare Worker (WebSocket → TCP) — отдельный
транспорт.

## Возможности

- 6 headless-платформ, легаси-режимы VK/Telemost в браузере, **Client mode**
  (joiner) с локальным SOCKS.
- **English / Русский** в Settings: интерфейс и бот, применяется на лету,
  сохраняется.
- Трей (закрытие окна прячет, туннели живут), запуск с Windows (скрыто в трее),
  автоподключение к последней избранной комнате, запоминание размера/позиции окна.
- Настройки: проверка токена/группы VK, `Allow any user`, upstream SOCKS,
  LAN/loopback, очистка сессий по платформам.
- Горячие клавиши: `Ctrl+T`, `Ctrl+W`, `Ctrl+Tab`/`Ctrl+Shift+Tab`, `Ctrl+1..9`,
  закрытие средней кнопкой, прокрутка вкладок колесом, `Esc`, `Enter` в формах.
- Безопасность: webview без Node, `contextIsolation` + `sandbox`, CSP снимается
  только у доменов звонков, токен бота и пароль прокси шифруются `safeStorage`
  (DPAPI), бот fail-closed по списку админов.
- Надёжность: обработчики `error` у всех `spawn`, авто-рестарт с backoff,
  таймауты логина, статусы `TUNNEL CONNECTED`/`TUNNEL_LOST`, домены cookie по
  границе, экспорт `cookies.zip` без паролей DION/Bitrix.
- Бот: `/help`, статусы комнат, ссылки всех 6 платформ, TTL ожидания ссылки,
  rate limit, backoff long poll, локализация RU.
- Android joiner APK (`whitelist-bypass.apk`) собран из исходников upstream и
  приложен к Releases.
- Electron 45.7.0 (Chromium 156), брендированный exe 0.5.4.0, NSIS-инсталлятор
  per-user и uninstaller.

## Сборка

Нужны: Windows 10/11 x64, Node.js 20+, 7-Zip в `PATH` (или `SEVEN_ZIP`), а также
оригинальный установщик `WhitelistBypass.Creator-0.5.3-x64.exe` в корне
репозитория (не распространяется здесь).

```powershell
node tools/fetch-electron.js     # скачает Electron 45.7.0, rcedit, NSIS 3.11
node tools/build-all.js          # патчи -> портатив -> zip -> инсталлятор
```

Результат:

```
dist/WhitelistBypass-Creator-0.5.4-patched/WhitelistBypass Creator.exe
dist/WhitelistBypass-Creator-0.5.4-patched.zip
dist/WhitelistBypass.Creator-0.5.4-patched-x64.exe
```

`apply-patches.js` проверяет каждый якорь: на другой версии установщика сборка
упадёт, а не соберёт половинчатый патч. Упаковщик asar проходит round-trip
самопроверку до применения патчей.

## Тесты

```powershell
node tools/test-bot.js           # failures: 0
```

UI/рантайм-пробы запускаются против приложения с отдельным профилем:

```powershell
& '.\dist\WhitelistBypass-Creator-0.5.4-patched\WhitelistBypass Creator.exe' `
  --user-data-dir="$env:TEMP\wb-probe" --remote-debugging-port=9333
node tools/cdp-ui-probe.js
node tools/cdp-i18n-probe.js
node tools/cdp-joiner-probe.js
node tools/cdp-startup-probe.js
node tools/cdp-logic-probe.js
```

## Структура

- `cf-worker.js` — Cloudflare Worker.
- `installer/` — NSIS-скрипт и иконка.
- `overrides/` — новый `index.html`, `styles/main.css`, `i18n.js`, `ui.js`,
  `bot-manager.js`, `keyboard.js` (копируются поверх распакованного `app.asar`).
- `tools/` — загрузка Electron/NSIS, asar pack/unpack, патчи, сборка, тесты и пробы.
- `docs/PATCHES.md` — detailed maintenance notes (English), `docs/PATCHES.ru.md` — русская версия.
- `docs/USAGE.md` / `docs/USAGE.ru.md` — инструкция пользователя: creator, Android, client mode, VK-бот, worker.
- `CHANGELOG.md` / `CHANGELOG.ru.md` — история изменений на двух языках.

## Cloudflare Worker

Переменные: `TUNNEL_KEY` (обязателен, иначе 503), `DST_ALLOWLIST`, `ALLOWED_PORTS`
(по умолчанию `443`). Подключение:
`wss://<worker>/apiws?dst=example.com&port=443&key=<TUNNEL_KEY>` или заголовок
`Authorization: Bearer <TUNNEL_KEY>`.

## Лицензия и границы

- Оригинальный проект: <https://github.com/kulikov0/whitelist-bypass>.
  Этот репозиторий — слой патчей поверх его Windows-установщика 0.5.3.
- Android APK собран из `android-app/` форка <https://github.com/Dastriz/whitelist-bypass>
  (коммит `234f050`, v0.5.3) и опубликован в Releases.
- Код этого репозитория (патчи, оболочка, бот, воркер, установщик, тесты) —
  [MIT](LICENSE).
- Оригинальный `WhitelistBypass.Creator-0.5.3-x64.exe`, его Go-бинарники
  (`relay.exe`, `headless-*-creator.exe`) и Electron — стороннее ПО; в
  репозиторий не входят и лицензией MIT не покрываются. Сборка берёт `app.asar`
  и Go-бинарники из установщика, который пользователь кладёт сам.
- Пароли DION/Bitrix пока хранятся в plaintext в cookie-файлах: их читают
  Go-бинарники напрямую.
- Cookies сессий лежат в `%APPDATA%\whitelist-bypass-creator` — не делитесь папкой.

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
