'use strict';

// UI language: English (source strings) and Russian. English strings are the
// dictionary keys, so dynamic renderer code can call __t('source', vars)
// without separate key files.

(() => {
    const RU = {
        // rail / topbar
        'Saved': 'Избранное',
        'Cookies': 'Куки',
        'Home': 'Домой',
        'Client': 'Клиент',
        'Setup': 'Настройки',
        'Saved rooms': 'Избранные комнаты',
        'Export cookies for headless mode': 'Экспорт куки для headless',
        'Join a call as a client (local SOCKS)': 'Подключиться к звонку как клиент (локальный SOCKS)',
        'VK bot': 'VK-бот',
        'Settings': 'Настройки',
        'New session': 'Новая сессия',
        'New tab': 'Новая вкладка',
        'Clear': 'Очистить',
        'Save logs': 'Сохранить логи',
        'Drag to resize': 'Потяните, чтобы изменить размер',
        'Copy': 'Копировать',
        'Save this room': 'Сохранить комнату',
        'Forget this call': 'Убрать из избранного',
        'Bot: On': 'Бот: вкл',
        'Bot: Off': 'Бот: выкл',

        // welcome
        'NO ACTIVE SESSION': 'НЕТ АКТИВНОЙ СЕССИИ',
        'Open a session, pick a platform, hand the join link to the device that needs internet.':
            'Откройте сессию, выберите платформу и передайте ссылку устройству, которому нужен интернет.',
        '+ New session': '+ Новая сессия',
        'new session': 'новая сессия',
        'pick platform': 'выбор платформы',
        'create room → share link': 'создать комнату → отправить ссылку',

        // launcher
        'new session · select transport': 'новая сессия · выберите транспорт',
        'headless runs without a browser': 'headless работает без браузера',
        'calls · headless': 'звонки · headless',
        'yandex · headless': 'яндекс · headless',
        'wildberries · headless': 'wildberries · headless',
        'rooms · headless': 'комнаты · headless',
        'video · headless': 'видео · headless',
        'join · headless': 'вход · headless',
        'in-browser': 'в браузере',
        'VK web': 'VK в браузере',
        'Telemost web': 'Telemost в браузере',
        'Tunnel': 'Туннель',
        'Video': 'Видео',

        // stage
        'device': 'устройство',
        'joiner · socks': 'клиент · socks',
        'call': 'звонок',
        'egress': 'выход',
        'this machine': 'эта машина',
        'Pick a transport above. Headless creates the room without a browser; in-browser opens the site with the tunnel hook attached.':
            'Выберите транспорт выше. Headless создаёт комнату без браузера; «в браузере» открывает сайт с подключённым хуком туннеля.',

        // headless stage
        'Not started': 'Не запущено',
        'Starting...': 'Запуск...',
        'Waiting for joiner': 'Ждём джойнера',
        'Tunnel connected': 'Туннель подключён',
        'Tunnel lost': 'Туннель потерян',
        'Tunnel lost, waiting for a reconnect...': 'Туннель потерян, ждём переподключения...',
        'Call created, waiting for the joiner': 'Комната создана, ждём джойнера',
        'Waiting for login...': 'Ждём входа...',
        'Joined successfully': 'Подключение выполнено',
        'create': 'создать',
        'New room': 'Новая комната',
        'Open a fresh conference and get a shareable link.': 'Открыть новую конференцию и получить ссылку.',
        'Create room': 'Создать комнату',
        'join': 'войти',
        'Existing room': 'Существующая комната',
        'Paste a room id or link.': 'Вставьте ID комнаты или ссылку.',
        'Join room': 'Войти в комнату',
        'dion account': 'аккаунт DION',
        'Store email and password so the session renews without a browser login.':
            'Хранить email и пароль, чтобы сессия продлевалась без входа через браузер.',
        'Edit credentials': 'Изменить данные',
        'bitrix account · optional': 'аккаунт Bitrix · необязательно',
        'Portal, email and password let the session renew itself. Without them the app captures cookies from the Bitrix login.':
            'Портал, email и пароль позволяют сессии продлеваться самой. Без них приложение забирает куки из входа Bitrix.',
        'Join link': 'Ссылка входа',
        'Protocol': 'Протокол',
        'Login link': 'Ссылка на вход',
        'room': 'комната',
        'uptime': 'аптайм',
        'Close session': 'Закрыть сессию',
        'Scan in the Android app': 'Сканируйте в Android-приложении',
        'Scan with the {app} app': 'Сканируйте в приложении {app}',
        'All tunneled traffic leaves from this machine. Keep the room link private.':
            'Весь трафик туннеля выходит с этой машины. Не делитесь ссылкой на комнату.',
        'Paste a room id or stream.wb.ru/room/<id> link.': 'Вставьте ID комнаты или ссылку stream.wb.ru/room/<id>.',
        'Paste a room id or dion.vc event link.': 'Вставьте ID комнаты или ссылку события dion.vc.',
        'Paste a portal /video/ link, or leave empty to create a new room.':
            'Вставьте ссылку портала /video/ или оставьте пустым, чтобы создать комнату.',
        'Paste a chat id, blink:// link or group invite link.': 'Вставьте ID чата, ссылку blink:// или приглашение в группу.',
        'Paste a Telemost conference link.': 'Вставьте ссылку на конференцию Telemost.',
        'Paste a VK call link.': 'Вставьте ссылку на звонок VK.',
        'Enter a room or link to join.': 'Введите комнату или ссылку для входа.',

        // statuses / toasts / tabs
        'Copied': 'Скопировано',
        'Copy failed': 'Не удалось скопировать',
        'VK (legacy)': 'VK (старый)',
        'Telemost (legacy)': 'Telemost (старый)',
        'New': 'Новая',
        'Disconnected: ': 'Отключено: ',

        // saved rooms
        'click join to open a session': 'нажмите «Войти», чтобы открыть сессию',
        'No saved rooms yet. Start a call and press the star next to its join link.':
            'Сохранённых комнат пока нет. Запустите звонок и нажмите звезду рядом со ссылкой входа.',
        'Join': 'Войти',

        // logs
        'clear': 'очистить',

        // settings
        '0.5.4 · patched': '0.5.4 · patched',
        'Language': 'Язык',
        'Community token': 'Токен сообщества',
        'Group id': 'ID группы',
        'Admin user ids': 'ID админов',
        'Comma separated. Only these users can control the bot.': 'Через запятую. Только эти пользователи управляют ботом.',
        'Allow any user': 'Разрешить всем',
        'the bot is public, anyone in the community can open rooms':
            'бот публичный: любые участники сообщества могут открывать комнаты',
        'Test token & group': 'Проверить токен и группу',
        'Upstream proxy': 'Upstream-прокси',
        'SOCKS5 host:port': 'SOCKS5 host:port',
        'Route the tunnel egress through a local VPN or proxy.': 'Направлять выход туннеля через локальный VPN или прокси.',
        'Username': 'Логин',
        'Password': 'Пароль',
        'optional': 'необязательно',
        'Runtime': 'Поведение',
        'Startup': 'Запуск',
        'Debug logging': 'Отладочный лог',
        'Let the joiner reach this local network': 'Разрешить джойнеру доступ к локальной сети',
        'Let the joiner reach 127.0.0.1 on this machine': 'Разрешить джойнеру доступ к 127.0.0.1 на этой машине',
        'Launch with Windows': 'Запускать с Windows',
        'starts hidden in the tray': 'стартует скрыто в трее',
        'Auto-connect to the last saved room': 'Автоподключение к последней избранной комнате',
        'opens the favorite tunnel on launch': 'открывает избранный туннель при запуске',
        'Clear sessions': 'Очистить сессии',
        'Cancel': 'Отмена',
        'Save': 'Сохранить',

        // account popups
        'DION account': 'Аккаунт DION',
        'stored locally': 'хранится локально',
        'Bitrix account': 'Аккаунт Bitrix',
        'Portal': 'Портал',
        'Bot error': 'Ошибка бота',
        'Close': 'Закрыть',

        // client popup
        'Client mode': 'Режим клиента',
        'local socks': 'локальный SOCKS',
        'Platform': 'Платформа',
        'Local SOCKS port': 'Локальный порт SOCKS',
        'Point the device or app at 127.0.0.1:<port>. Keep the call page open in the tab.':
            'Укажите в устройстве или приложении 127.0.0.1:<порт>. Держите страницу звонка открытой.',
        'Start client': 'Запустить клиента',

        // ui.js dynamic
        'token and group id are required': 'нужны токен и ID группы',
        'checking...': 'проверка...',
        'ok · {name} · long poll ready': 'ок · {name} · long poll готов',
        'ok · {name} · long poll unavailable': 'ок · {name} · long poll недоступен',
        'check failed': 'проверка не прошла',
        'Paste a join link.': 'Вставьте ссылку входа.',
        'That does not look like a {platform} link.': 'Не похоже на ссылку {platform}.',
        'Port must be between 1024 and 65535.': 'Порт должен быть от 1024 до 65535.',
        'Renderer is not ready yet.': 'Интерфейс ещё не готов.',
        'Could not open the client tab.': 'Не удалось открыть вкладку клиента.',
        'SOCKS 127.0.0.1:{port} · join the call in the page':
            'SOCKS 127.0.0.1:{port} · нажмите Join в открывшейся странице',
        'Bot needs a community token, a group id and at least one admin user id (or Allow any user).':
            'Боту нужны токен сообщества, ID группы и хотя бы один ID админа (или «Разрешить всем»).',
    };

    const EXCLUDE = '#relayLog, #hookLog, #errorText, #savedCallsList, #uiLanguage, .headless-link, .tab-label, .log-content, script, style, textarea';
    const ATTRS = ['placeholder', 'title'];

    let lang = localStorage.getItem('uiLang') === 'ru' ? 'ru' : 'en';
    const texts = [];
    const attrs = [];

    function format(text, vars) {
        let out = text;
        if (vars) {
            for (const key of Object.keys(vars)) {
                out = out.split('{' + key + '}').join(String(vars[key]));
            }
        }
        return out;
    }

    function t(text, vars) {
        if (text === undefined || text === null)
            return text;
        let source = String(text);
        if (lang === 'ru') {
            if (Object.prototype.hasOwnProperty.call(RU, source)) {
                source = RU[source];
            }
            else if (source.startsWith('Disconnected: ')) {
                source = 'Отключено: ' + t(source.slice('Disconnected: '.length));
            }
            else {
                let translated = source;
                for (const key of Object.keys(RU)) {
                    if (key.includes('{') && source.startsWith(key.slice(0, key.indexOf('{')))) {
                        const prefix = key.slice(0, key.indexOf('{'));
                        const suffix = key.slice(key.lastIndexOf('}') + 1);
                        if (source.endsWith(suffix)) {
                            const middle = source.slice(prefix.length, source.length - suffix.length);
                            translated = RU[key].split('{' + key.slice(key.indexOf('{') + 1, key.indexOf('}')) + '}').join(middle);
                            break;
                        }
                    }
                }
                source = translated;
            }
        }
        return format(source, vars);
    }

    function collect() {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                if (!node.nodeValue || !node.nodeValue.trim())
                    return NodeFilter.FILTER_REJECT;
                const parent = node.parentElement;
                if (!parent || parent.closest(EXCLUDE))
                    return NodeFilter.FILTER_REJECT;
                return NodeFilter.FILTER_ACCEPT;
            },
        });
        let node;
        while ((node = walker.nextNode())) {
            texts.push({ node, orig: node.nodeValue });
        }
        document.querySelectorAll('[placeholder], [title]').forEach((el) => {
            if (el.closest(EXCLUDE))
                return;
            for (const attr of ATTRS) {
                if (el.hasAttribute(attr)) {
                    const value = el.getAttribute(attr);
                    if (value && value.trim()) {
                        attrs.push({ el, attr, orig: value });
                    }
                }
            }
        });
    }

    function apply() {
        for (const item of texts) {
            if (!item.node.isConnected)
                continue;
            const match = item.orig.match(/^(\s*)([\s\S]*?)(\s*)$/);
            item.node.nodeValue = match[1] + t(match[2]) + match[3];
        }
        for (const item of attrs) {
            if (!item.el.isConnected)
                continue;
            item.el.setAttribute(item.attr, t(item.orig));
        }
    }

    function setLang(next) {
        lang = next === 'ru' ? 'ru' : 'en';
        localStorage.setItem('uiLang', lang);
        document.documentElement.lang = lang;
        apply();
        const select = document.getElementById('uiLanguage');
        if (select)
            select.value = lang;
        window.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
    }

    window.__t = t;
    window.__lang = () => lang;
    window.__setLang = setLang;

    document.documentElement.lang = lang;
    collect();
    apply();

    const select = document.getElementById('uiLanguage');
    if (select) {
        select.value = lang;
        select.addEventListener('change', () => setLang(select.value));
    }
})();
