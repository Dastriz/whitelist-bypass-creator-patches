'use strict';

Object.defineProperty(exports, '__esModule', { value: true });
exports.generateShortId = generateShortId;
exports.padShortId = padShortId;
exports.findTabByShortId = findTabByShortId;
exports.createMainKeyboard = createMainKeyboard;
exports.createWaitingKeyboard = createWaitingKeyboard;
exports.createHelpKeyboard = createHelpKeyboard;
exports.createListKeyboard = createListKeyboard;
exports.setLang = setLang;

const types_1 = require('../types');

let lang = 'en';
function setLang(value) {
    lang = value === 'ru' ? 'ru' : 'en';
}
function t(en, ru) {
    return lang === 'ru' ? ru : en;
}

function generateShortId(tabId) {
    let hash = 0;
    for (let i = 0; i < tabId.length; i++) {
        hash = ((hash << 5) - hash) + tabId.charCodeAt(i);
        hash = hash & hash;
    }
    return Math.abs(hash) % 10000;
}

function padShortId(id) {
    return ('000' + id).slice(-4);
}

function findTabByShortId(tabsList, shortId) {
    const target = parseInt(shortId, 10);
    for (const tab of tabsList) {
        if (generateShortId(tab.id) === target)
            return tab;
    }
    return null;
}

function button(label, payload) {
    return { action: { type: 'text', label, payload: JSON.stringify(payload) } };
}

function createMainKeyboard() {
    return {
        one_time: false,
        buttons: [
            [
                button('VK', { cmd: types_1.BotCommand.VK, mode: 'headless' }),
                button('Telemost', { cmd: types_1.BotCommand.TM, mode: 'headless' }),
            ],
            [
                button('WB Stream', { cmd: types_1.BotCommand.WB, mode: 'headless' }),
                button('DION', { cmd: types_1.BotCommand.Dion, mode: 'headless' }),
            ],
            [
                button('Bitrix', { cmd: types_1.BotCommand.Bitrix, mode: 'headless' }),
                button('Blink', { cmd: types_1.BotCommand.Blink, mode: 'headless' }),
            ],
            [
                button(t('Join by link', 'Войти по ссылке'), { cmd: types_1.BotCommand.JoinPrompt }),
            ],
            [
                button(t('Rooms', 'Комнаты'), { cmd: types_1.BotCommand.List }),
                button(t('Help', 'Помощь'), { cmd: types_1.BotCommand.Help }),
            ],
            [
                button(t('VK legacy', 'VK (старый)'), { cmd: types_1.BotCommand.VK, mode: 'dc' }),
                button(t('VK video', 'VK видео'), { cmd: types_1.BotCommand.VK, mode: 'video' }),
                button(t('TM video', 'TM видео'), { cmd: types_1.BotCommand.TM, mode: 'video' }),
            ],
        ],
    };
}

function createWaitingKeyboard() {
    return {
        one_time: false,
        buttons: [
            [
                button(t('Back', 'Назад'), { cmd: types_1.BotCommand.Menu }),
            ],
        ],
    };
}

function createHelpKeyboard() {
    return createMainKeyboard();
}

function createListKeyboard(tabsList) {
    const rows = tabsList.slice(0, 8).map((entry) => {
        const shortId = padShortId(generateShortId(entry.id));
        const prefix = entry.isBot ? t('bot', 'бот') : t('me', 'я');
        const state = entry.callStatus === types_1.CallStatus.Active ? '●' : '○';
        return [
            {
                action: {
                    type: 'text',
                    label: `${state} ${prefix} ${entry.platform} ${entry.mode} ${shortId}`,
                    payload: JSON.stringify({ cmd: types_1.BotCommand.Close, id: entry.id }),
                },
            },
        ];
    });
    rows.push([
        button(t('Refresh', 'Обновить'), { cmd: types_1.BotCommand.List }),
        button(t('Menu', 'Меню'), { cmd: types_1.BotCommand.Menu }),
    ]);
    return { one_time: false, buttons: rows };
}
