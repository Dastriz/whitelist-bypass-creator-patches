'use strict';

// Bot logic tests against the patched tree. No network: node-fetch is stubbed.
// Usage: node tools/test-bot.js [asar-src]

const path = require('path');
const Module = require('module');

const root = process.argv[2] || path.join(__dirname, '..', 'build', 'work', 'asar-src');
const botPath = path.join(root, 'dist', 'bot', 'bot-manager.js');
const keyboardPath = path.join(root, 'dist', 'bot', 'keyboard.js');

const calls = [];
const fakeFetch = async (url) => {
    calls.push(String(url));
    return {
        json: async () => ({
            response: {
                server: 'https://lp.vk.test',
                key: 'k',
                ts: '1',
            },
        }),
    };
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
    if (request === 'node-fetch') {
        return { default: fakeFetch, __esModule: true };
    }
    return originalLoad.call(this, request, parent, isMain);
};

const { BotManager } = require(botPath);
const keyboard = require(keyboardPath);
const types = require(path.join(root, 'dist', 'types.js'));

let failures = 0;
function check(name, condition, detail) {
    if (condition) {
        console.log('ok   ', name);
    }
    else {
        failures++;
        console.log('FAIL ', name, detail === undefined ? '' : detail);
    }
}

const created = [];
const closed = [];
const tabs = [];

const settings = { token: 't', groupId: '1', userId: '10, 20', allowAllUsers: false };
const bot = new BotManager(
    settings,
    (tab) => created.push(tab),
    () => tabs.slice(),
    (id) => closed.push(id)
);

check('admin 10 allowed', bot.isAllowed(10) === true);
check('admin 20 allowed as string', bot.isAllowed('20') === true);
check('stranger blocked', bot.isAllowed(30) === false);
check('empty admin list locks bot', new BotManager({ token: 't', groupId: '1', userId: '' }, () => { }, () => [], () => { }).isAllowed(10) === false);
check('allowAll opens it', new BotManager({ token: 't', groupId: '1', userId: '', allowAllUsers: true }, () => { }, () => [], () => { }).isAllowed(999) === true);

const links = [
    ['https://vk.ru/call/join/abc', types.Platform.VK],
    ['https://vk.com/call/join/abc', types.Platform.VK],
    ['https://vk.me/join/abc', types.Platform.VK],
    ['https://telemost.yandex.ru/j/123', types.Platform.Telemost],
    ['https://stream.wb.ru/room/42', types.Platform.WBStream],
    ['dion://room-1', types.Platform.Dion],
    ['https://dion.vc/event/abc', types.Platform.Dion],
    ['https://acme.bitrix24.ru/video/abc', types.Platform.Bitrix],
    ['https://blinkmap.com/join/xyz', types.Platform.Blink],
];
for (const [link, platform] of links) {
    const detected = bot.detectJoinLink(link);
    check('link ' + link, detected && detected.platform === platform, detected && detected.platform);
}
check('plain text is not a link', bot.detectJoinLink('hello there') === null);

check('vk headless mode', bot.headlessModeFor(types.Platform.VK) === types.TunnelMode.HeadlessVK);
check('tm headless mode', bot.headlessModeFor(types.Platform.Telemost) === types.TunnelMode.HeadlessTelemost);
check('legacy dc mode', bot.parseTunnelMode('/vk dc', types.Platform.VK) === types.TunnelMode.DC);
check('legacy video mode', bot.parseTunnelMode('/vk video', types.Platform.VK) === types.TunnelMode.PionVideo);
check('wb always headless', bot.parseTunnelMode('/wb', types.Platform.WBStream) === types.TunnelMode.HeadlessWBStream);

const mainKeyboard = keyboard.createMainKeyboard();
const payloads = mainKeyboard.buttons.flat().map((b) => JSON.parse(b.action.payload));
check('keyboard has 6 platform buttons', payloads.filter((p) => p.mode === 'headless').length === 6);
check('keyboard has help', payloads.some((p) => p.cmd === types.BotCommand.Help));
check('keyboard has join prompt', payloads.some((p) => p.cmd === types.BotCommand.JoinPrompt));
check('keyboard rows <= 10', mainKeyboard.buttons.length <= 10);

(async () => {
    calls.length = 0;
    bot.lastCommandAt.clear();
    await bot.handleUpdate({ type: 'message_new', object: { message: { peer_id: 10, from_id: 10, text: '/help' } } });
    check('help replies once', calls.length === 1, calls.length);
    check('help call is messages.send', calls[0].includes('messages.send'));

    calls.length = 0;
    bot.lastCommandAt.clear();
    await bot.handleUpdate({ type: 'message_new', object: { message: { peer_id: 30, from_id: 30, text: '/help' } } });
    check('stranger gets no reply', calls.length === 0, calls.length);

    calls.length = 0;
    created.length = 0;
    bot.lastCommandAt.clear();
    await bot.handleUpdate({ type: 'message_new', object: { message: { peer_id: 10, from_id: 10, text: 'https://telemost.yandex.ru/j/999' } } });
    check('join link creates a tab', created.length === 1 && created[0].platform === types.Platform.Telemost, JSON.stringify(created));
    check('join link replies', calls.length === 1);

    calls.length = 0;
    created.length = 0;
    bot.lastCommandAt.clear();
    await bot.handleUpdate({ type: 'message_new', object: { message: { peer_id: 10, from_id: 10, payload: JSON.stringify({ cmd: 'vk', mode: 'headless' }) } } });
    check('payload vk creates a tab', created.length === 1 && created[0].platform === types.Platform.VK, JSON.stringify(created));

    const listKeyboard = keyboard.createListKeyboard([
        { id: 'bot-tab-1', platform: 'vk', mode: 'headless-vk', isBot: true, callStatus: 'active' },
        { id: 'bot-tab-2', platform: 'telemost', mode: 'headless-telemost', isBot: true, callStatus: 'inactive' },
    ]);
    const rows = listKeyboard.buttons.flat().map((b) => b.action.label);
    check('list shows active marker', rows.some((r) => r.includes('●')), rows.join(' | '));
    check('list has refresh', rows.some((r) => r === 'Refresh'));

    const ruBot = new BotManager({ token: 't', groupId: '1', userId: '10', allowAllUsers: false, lang: 'ru' }, () => { }, () => [], () => { });
    calls.length = 0;
    await ruBot.handleUpdate({ type: 'message_new', object: { message: { peer_id: 10, from_id: 10, text: '/help' } } });
    const ruMsg = calls.length ? decodeURIComponent(calls[0].split('message=')[1].split('&')[0].replace(/\+/g, ' ')) : '';
    check('ru help message', ruMsg.includes('Команды VK-бота'), ruMsg.slice(0, 60));
    const ruLabels = keyboard.createMainKeyboard().buttons.flat().map((b) => b.action.label);
    check('ru keyboard labels', ruLabels.includes('Комнаты') && ruLabels.includes('Войти по ссылке'), ruLabels.join(' | '));
    const ruList = keyboard.createListKeyboard([{ id: 'x', platform: 'vk', mode: 'dc', isBot: true, callStatus: 'active' }]);
    check('ru list labels', ruList.buttons[0][0].action.label.includes('бот'), ruList.buttons[0][0].action.label);

    console.log('\nfailures:', failures);
    process.exit(failures ? 1 : 0);
})().catch((err) => {
    console.error('test crashed:', err);
    process.exit(1);
});
