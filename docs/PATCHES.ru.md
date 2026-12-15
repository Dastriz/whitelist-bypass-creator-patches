# Whitelist Bypass Creator — patched build

**English** | [Русский](PATCHES.ru.md)

Исходников в папке нет: только установщик `WhitelistBypass.Creator-0.5.3-x64.exe`,
который пользователь кладёт в корень репозитория сам (в поставку он не входит).
Патч-сборка собирается из него самого: распаковка NSIS → `app-64.7z` →
`app.asar`, точечные правки, обратная упаковка.

## Сборка

Нужны Node.js 20+, 7-Zip в `PATH` и один раз скачанные Electron 45.7.0, rcedit
и NSIS 3.11.

```powershell
# положить WhitelistBypass.Creator-0.5.3-x64.exe в корень репозитория
node tools\fetch-electron.js
node tools\build.js
```

`fetch-electron.js` кладёт `electron-v45.7.0-win32-x64.zip`, `rcedit-x64.exe` и
`nsis-3.11.zip` в `build\tools`; повторный запуск ничего не качает. Рантайм
собирается из Electron 45, `app.asar` — из оригинального установщика 0.5.3; exe
брендируется иконкой и версией через rcedit.

Если 7z не в `PATH`, путь задаётся через `SEVEN_ZIP`:

```powershell
$env:SEVEN_ZIP = 'C:\Program Files\7-Zip\7z.exe'
node tools\build.js
```

Результат:

```
dist\WhitelistBypass-Creator-0.5.4-patched\WhitelistBypass Creator.exe
dist\WhitelistBypass-Creator-0.5.4-patched.zip
dist\WhitelistBypass.Creator-0.5.4-patched-x64.exe   (инсталлятор)
```

Сборка падает, если якорь патча не найден ровно один раз. Это защита от
молчаливой сборки недопатченного приложения на другой версии установщика.

### Инсталлятор

```powershell
node tools\build-installer.js     # только exe, портативная сборка уже должна быть
node tools\build-all.js           # патчи + портатив + zip + exe
```

NSIS 3.x лежит в `build\tools\nsis-3.11` (скачивается один раз, в поставку не
входит). Другой путь задаётся через `NSIS_DIR`.

- Ставится без прав администратора в `%LOCALAPPDATA%\Programs\WhitelistBypass Creator`.
- Ярлыки: рабочий стол и меню «Пуск».
- Запись в «Установка и удаление программ»: HKCU, версия 0.5.4.
- Удаление: `Uninstall.exe` рядом с приложением или через «Установка и удаление».
- `%APPDATA%\whitelist-bypass-creator` (cookies и сессии) при удалении не стирается.

## Что изменено

### Безопасность

- `dist/main/window.js`: `will-attach-webview` снимает Node-интеграцию с гостевых
  страниц, включает `contextIsolation`, `sandbox`; `will-navigate` не даёт
  увести окно приложения на внешний URL.
- `dist/main/window.js`: CSP снимается только у доменов звонков (VK, Telemost,
  WB Stream, DION, Bitrix, Blink), логины и остальные страницы сохраняют политику.
- `dist/renderer/dom.js`: убраны атрибуты `nodeintegration` и
  `nodeintegrationinsubframes` у webview.
- `dist/main/cookie-store.js`: сравнение доменов по границе домена, а не по
  подстроке (`vk.ru` больше не матчит `evil-vk.ru`).
- `dist/main/cookie-store.js`: `cookies.zip` больше не содержит паролей DION и Bitrix.
- `dist/main/ipc.js`: `get-call-creator-code` принимает только три известных скрипта.
- `index.html`: пароли DION и Bitrix — `type="password"`.
- `security`: токен VK-бота и пароль upstream-прокси больше не лежат в
  `localStorage` — они шифруются через `safeStorage` (DPAPI) в
  `%APPDATA%\...\secrets.json`; старые значения мигрируют при первом запуске.
  Запись сериализована очередью, чтобы два сохранения не затирали друг друга.

### Рантайм и окно

- Electron 33.4.11 → **45.7.0** (Chromium 130 → 156). `console-message`
  переведён на новый формат `(event, details)`, UA собирается из
  `process.versions.chrome`.
- **Трей**: закрытие окна прячет его в трей, туннели продолжают работать;
  клик по иконке показывает/прячет окно, в меню — Open и Quit (с остановкой
  туннелей). При отсутствии трея закрытие работает как раньше.
- exe брендируется иконкой и версией 0.5.4 через rcedit.

### Startup

- **Launch with Windows** (`Settings → Startup → autoLaunch`):
  `app.setLoginItemSettings({ openAtLogin, path: process.execPath, args: ['--autostart'] })`;
  пишется в `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`; при
  `--autostart` окно стартует скрытым в трее (`app.hasTray`).
- **Auto-connect to the last saved room** (`autoConnectLast`): через 900 мс после
  старта берёт `lastFavorite` (обновляется при сохранении звездой и при Join из
  Saved rooms), иначе самый свежий `savedCalls` по `savedAt`, и вызывает
  `startSavedCall()` — тот же путь, что кнопка Join.
- Обе настройки видны в попапе Setup и переживают перезапуск (`localStorage`).
  Автоподключение не запускается, если список избранного пуст.

### Client mode (joiner)
- Кнопка **Client** на рейле: платформа (Telemost / VK), join-ссылка, локальный
  SOCKS-порт (по умолчанию 1080).
- `relay.exe` запускается в режиме `telemost-video-joiner` / `vk-video-joiner`
  с `--ws-port` из свободного порта вкладки и `--socks-port` из формы.
- Вкладка открывает ссылку в webview с тем же хуком, но `IS_CREATOR=false`;
  signaling идёт в joiner-relay, страница остаётся видимой — в ней нужно нажать
  Join/Разрешить и держать её открытой.
- В логе relay видны `Joiner ready. Local SOCKS: 127.0.0.1:<port>` и
  `...-joiner: signaling on 127.0.0.1:<port>`.
- При закрытии вкладки или переключении на headless joiner-relay гасится,
  `tab.joiner` сбрасывается.

### Надёжность

- `dist/main/headless-launcher.js`: обработчики `error` у всех `spawn` — удалённый
  антивирусом бинарник больше не роняет main-процесс.
- `dist/main/headless-launcher.js`: авто-рестарт упавшего headless-процесса с
  экспоненциальной паузой, максимум 5 попыток, сброс счётчика при подключении.
- `dist/main/headless-launcher.js`: таймауты логина (10 минут) и Blink-логина
  (5 минут), плюс пометка `__killRequested`, чтобы ручная остановка не считалась
  падением.
- `dist/main/headless-launcher.js`: маркеры `TUNNEL CONNECTED` / `TUNNEL_LOST`
  обновляют состояние вкладки и статус для бота.
- `dist/main/tab-manager.js`: ручной запуск сессии сбрасывает счётчик рестартов.

### Интерфейс

- Новая оболочка: вертикальный рейл, верхняя панель с кастомным заголовком
  (`titleBarStyle: hidden` + нативная полоса управления), вкладки-чипы.
- Плитки транспорта VK / Telemost / WB Stream / DION / Bitrix / Blink;
  в режиме браузера они сжимаются в строку.
- Экран сессии: статус-бейдж, join link, TURN/протокол, QR-плита (светлые
  модули на тёмной карточке в цвет окна), комната и аптайм, кнопка Close session.
- Схема «device → call → egress» на пустой сцене.
- Логи с перетаскиваемой границей (90 px … 60vh).
- Настройки: sticky-футер, тест токена и группы VK, `Allow any user`,
  поля паролей закрыты, версия в шапке.
- `Ctrl+T` / `Ctrl+W`, Esc закрывает попапы, клик по фону закрывает настройки.
- `Ctrl+Tab` / `Ctrl+Shift+Tab`, `Ctrl+1..9`; закрытие вкладки средней кнопкой;
  прокрутка вкладок колесом; Enter отправляет формы join/client.
- Дубликат избранной комнаты переключает на существующую вкладку; аптайм теперь
  по комнате и не сбрасывается при переключении вкладок; стартовый экран headless
  скрывает пустые логи и строку сессии и показывает бейдж «Not started».
- Логотип на рейле — кнопка Home: снимает активную вкладку и показывает домашний
  лаунчер со схемой; вкладки и туннели продолжают работать, плитки с домашнего
  экрана создают новую вкладку.
- Позиция и размер окна запоминаются в `window-state.json` и проверяются по
  подключённым мониторам; максимизация восстанавливается.
- Шрифт Segoe UI + Bahnschrift + Cascadia Mono, убрано дефолтное меню Electron.

### Язык интерфейса (English / Русский)

- Settings → Language: переключатель `English` / `Русский`, сохраняется в
  `localStorage` (`uiLang`) и применяется сразу, без перезагрузки.
- Словарь `overrides/dist/renderer/i18n.js`: английские строки — ключи,
  `__t(text, vars)` для динамики, `__setLang()` для переключения.
- Статические узлы DOM переводятся по словарю, динамические — через `__tr` в
  `dom.js`, `tab-manager.js`, `index.js`, `saved-calls.js`, `ui.js`:
  статусы, бейдж туннеля, подписи платформ, тосты, Saved rooms, Client mode.
- На `langchange` перерисовываются вкладки, контент, бейдж и список комнат.
- Бот получает `lang` при старте: сообщения, `/help`, клавиатуры и список
  комнат переключаются на русский (`Войти по ссылке`, `Комнаты`, `Помощь`,
  `Обновить`, `Закрыл …`).
- Инсталлятор NSIS остаётся английским.

### Бот

- Доступ по списку админов, **fail-closed**: пустой список больше не открывает
  бота всем. Явный тумблер `Allow any user` для публичного режима.
- Кнопка «Test token & group» в настройках проверяет `groups.getLongPollServer`
  и имя сообщества.
- `/help`, подсказка на неизвестную команду, кнопки Rooms / Refresh / Menu.
- Статусы комнат в списке: ● активна, ○ нет; закрытие по кнопке.
- TTL ожидания ссылки 5 минут (раньше состояние висело вечно).
- Rate limit 600 мс на пользователя, backoff long poll до 30 секунд,
  уведомление в UI после 5 подряд ошибок.
- Понимает `vk.com/call/join` и `vk.me`, не только `vk.ru`.
- Клавиатура переработана: 6 платформ, join, rooms/help, legacy-режимы.
- Токен больше не пишется в лог при старте.

### Autoclick

- `once('destroyed')` вместо накопления слушателей.
- Telemost принимает и «Впустить», и «Admit».

## Cloudflare Worker

`cf-worker.js` переписан и закрыт ключом.

Переменные окружения воркера:

| Имя | Обязательно | Значение |
|---|---|---|
| `TUNNEL_KEY` | да | общий секрет; без него воркер отвечает 503 |
| `DST_ALLOWLIST` | нет | хосты через запятую: `example.com,cdn.example.net` |
| `ALLOWED_PORTS` | нет | порты через запятую, по умолчанию `443` |

Клиент подключается так:

```
wss://<worker>/apiws?dst=example.com&port=443&key=<TUNNEL_KEY>
```

Ключ также принимается заголовком `Authorization: Bearer <TUNNEL_KEY>`.
Ограничения: одно сообщение до 256 КиБ, таймаут TCP-подключения 15 секунд,
порт по умолчанию 443.

## Проверено

- `asar` round-trip: распаковка → упаковка → распаковка, все 309 файлов совпадают
  по SHA-256.
- Приложение запускается и остаётся живым; CDP-проба: `window.bridge` есть,
  `#headlessBadge` есть, ошибок рендерера нет.
- Новая оболочка: рейл, 6 плиток транспорта, стадия, настройки с `Allow any user`
  и тестом бота, закрытие сессии, сохранение настроек — без ошибок рендерера.
- Гостевой webview: `typeof require === "undefined"`, `typeof process === "undefined"`,
  `executeJavaScript` при этом работает (`1 + 1 === 2`).
- Бот: `node tools/test-bot.js` — 0 падений; проверены allowlist, allow-all,
  ссылки всех шести платформ, режимы, клавиатуры, help, rate limit и создание
  вкладки по ссылке.
- Инсталлятор: silent install → запуск установленного exe → те же CDP-пробы →
  silent uninstall; папка, ярлыки (рабочий стол, меню «Пуск») и ключ HKCU удалены.
- Electron 45: `Chrome/156`, webview-гость без `require`/`process`,
  `console-message` с `[CALL_STATUS]` не роняет main.
- Трей: `window.close()` → окно скрыто (`MainWindowHandle = 0`), процесс жив.
- Секреты: сохранение токена и пароля → `secrets.json` без plaintext,
  `localStorage` без `token`/`pass`; после перезапуска поля заполняются из DPAPI.
- Client mode: попап, валидация ссылки, вкладка `Client · Telemost`, webview на
  ссылке, relay с `--mode telemost-video-joiner --ws-port 10001 --socks-port 1085`,
  `modeSelect` скрыт, ошибок рендерера нет.
- Signaling joiner-релея проверен напрямую: на `ice-servers` + `create-offer`
  отвечает SDP (`{"type":"response","data":{"type":"offer",...}}`) в режимах
  `telemost-video-joiner` и `vk-video-joiner`.
- Язык: `en → ru`: htmlLang=ru, «НЕТ АКТИВНОЙ СЕССИИ», «Избранное»,
  «Токен сообщества», «Настройки», «Сохранить», «Режим клиента»,
  «Вставьте ссылку входа.», `__t('Tunnel connected') = Туннель подключён`;
  `ru → en` возвращает английские строки; после перезапуска язык остаётся `ru`.
- Бот RU: `/help` → «Команды VK-бота», клавиатура «Комнаты» / «Войти по ссылке»,
  список комнат с префиксом «бот»; `node tools/test-bot.js` — failures: 0.
- Startup: `autoLaunch=true` → `getLoginItemSettings.openAtLogin=true`, ключ в
  HKCU Run; `autoLaunch=false` → ключ удалён. `--autostart`: процесс жив,
  `MainWindowHandle=0`. Auto-connect: после перезапуска с избранным Telemost
  создаётся вкладка `Telemost`, идёт join, при отсутствии сессии открывается
  логин (`No Yandex session found, opening login.`).
- UX-аудит: welcome → лаунчер → VK create/login webview → legacy VK web с хуком
  и relay → client mode → saved → RU settings, ошибок рендерера нет. Горячие
  клавиши: Ctrl+T/Ctrl+W, Ctrl+Tab по кругу, закрытие средней кнопкой, Enter на
  пустом поле join показывает валидацию; окно восстанавливает размер из state-файла.
- Интерфейс и документация дублированы на EN/RU: README, CHANGELOG, PATCHES,
  переключатель языка в шапке каждого документа.

Пробы гонять с отдельным профилем, чтобы не трогать реальные настройки:

```powershell
& '...\WhitelistBypass Creator.exe' --user-data-dir="$env:TEMP\wb-probe" --remote-debugging-port=9333
```

## Не сделано (следующая волна)

- Живой тест client mode creator↔joiner: нужна реальная комната и клик Join в
  странице звонка; проверены signaling и запуск relay, медиа-плоскость — нет.
- Один Go-бинарник с подкомандами вместо семи (сейчас ~105 МБ payload).
- Шифрование cookie-файлов DION/Bitrix (их читают Go-бинарники) — пароли там
  пока в plaintext.
- Автообновление, подпись, `WebContentsView` вместо `<webview>`.
