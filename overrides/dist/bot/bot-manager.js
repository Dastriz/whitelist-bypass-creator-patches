'use strict';

Object.defineProperty(exports, '__esModule', { value: true });
exports.BotManager = void 0;

const node_fetch_1 = require('node-fetch');

const types_1 = require('../types');
const constants_1 = require('../constants');
const keyboard_1 = require('./keyboard');

const JOIN_PROMPT_TTL_MS = 5 * 60 * 1000;
const COMMAND_GAP_MS = 600;
const MAX_POLL_BACKOFF_MS = 30000;

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

class BotManager {
    constructor(settings, onCreateTab, onGetTabs, onCloseTab) {
        this.settings = settings;
        this.lang = settings.lang === 'ru' ? 'ru' : 'en';
        keyboard_1.setLang(this.lang);
        this.onCreateTab = onCreateTab;
        this.onGetTabs = onGetTabs;
        this.onCloseTab = onCloseTab;
        this.ts = null;
        this.key = null;
        this.server = null;
        this.running = false;
        this.onError = null;
        this.joinPrompt = new Map();
        this.lastCommandAt = new Map();
        this.sendFailures = 0;
        this.errorReported = false;
    }

    t(en, ru) {
        return this.lang === 'ru' ? ru : en;
    }

    async api(method, params = {}) {
        params.v = constants_1.VK_API_VERSION;
        params.access_token = this.settings.token;
        const url = new URL(`${constants_1.VK_API_BASE_URL}/${method}`);
        Object.keys(params).forEach((k) => url.searchParams.set(k, String(params[k])));
        const res = await (0, node_fetch_1.default)(url.toString());
        const data = await res.json();
        if (data.error) {
            const err = data.error;
            throw new Error(`${method} code: ${err.error_code} msg: ${err.error_msg || 'VK API error'}`);
        }
        return data.response;
    }

    async getLongPollServer() {
        const data = await this.api('groups.getLongPollServer', {
            group_id: parseInt(this.settings.groupId, 10),
        });
        this.server = data.server;
        this.key = data.key;
        this.ts = data.ts;
    }

    async start() {
        this.running = true;
        const admins = String(this.settings.userId || '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);
        console.log('[BOT] group:', this.settings.groupId, 'admins:', admins.length, 'allowAll:', this.settings.allowAllUsers === true || this.settings.allowAll === true);
        try {
            await this.getLongPollServer();
            console.log('[BOT] long poll ready');
            this.pollLoop();
        }
        catch (err) {
            console.error('[BOT] Failed to start:', err.message);
            this.running = false;
            if (this.onError)
                this.onError(this.t('Bot failed to start: ', 'Бот не запустился: ') + err.message);
        }
    }

    stop() {
        this.running = false;
        console.log('[BOT] stopped');
    }

    isAllowed(fromId) {
        if (this.settings.allowAllUsers === true || this.settings.allowAll === true)
            return true;
        const ids = String(this.settings.userId || '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);
        if (ids.length === 0) {
            console.log('[BOT] locked: no admin ids configured');
            return false;
        }
        return ids.includes(String(fromId));
    }

    isThrottled(peerId) {
        const now = Date.now();
        const last = this.lastCommandAt.get(peerId) || 0;
        if (now - last < COMMAND_GAP_MS)
            return true;
        this.lastCommandAt.set(peerId, now);
        if (this.lastCommandAt.size > 2000)
            this.lastCommandAt.clear();
        return false;
    }

    async pollLoop() {
        let failures = 0;
        while (this.running) {
            try {
                const url = `${this.server}?act=a_check&key=${this.key}&ts=${this.ts}&wait=${constants_1.BOT_POLL_WAIT_SECONDS}`;
                const res = await (0, node_fetch_1.default)(url);
                const data = await res.json();
                if (data.failed) {
                    console.log('[BOT] long poll failed:', data.failed);
                    await this.getLongPollServer();
                    failures = 0;
                    continue;
                }
                this.ts = data.ts || this.ts;
                failures = 0;
                for (const update of data.updates || []) {
                    await this.handleUpdate(update);
                }
            }
            catch (err) {
                failures++;
                const delay = Math.min(constants_1.BOT_POLL_RETRY_DELAY_MS * Math.pow(2, Math.min(failures - 1, 5)), MAX_POLL_BACKOFF_MS);
                console.error('[BOT] poll error:', err.message, 'retry in', delay);
                if (failures >= 5 && this.onError && !this.errorReported) {
                    this.errorReported = true;
                    this.onError('VK polling failed 5 times: ' + err.message);
                }
                await sleep(delay);
            }
        }
    }

    async handleUpdate(update) {
        if (update.type !== 'message_new')
            return;
        const message = update.object.message;
        const peerId = message.peer_id;
        const fromId = message.from_id;

        if (!this.isAllowed(fromId)) {
            console.log('[BOT] ignored message from', fromId);
            return;
        }
        if (this.isThrottled(peerId))
            return;

        let text = (message.text || '').trim();
        let payload = null;
        if (message.payload) {
            try {
                payload = JSON.parse(message.payload);
            }
            catch { }
        }

        const deadline = this.joinPrompt.get(peerId);
        const wasAwaiting = typeof deadline === 'number' && deadline > Date.now();
        if (deadline && !wasAwaiting)
            this.joinPrompt.delete(peerId);

        const lower = text.toLowerCase();
        if (lower === '/start' || lower === 'start' || lower === '/menu') {
            await this.showMenu(peerId);
            return;
        }
        if (lower === '/help' || lower === 'help') {
            await this.showHelp(peerId);
            return;
        }

        if (payload && payload.cmd) {
            const handled = await this.handlePayloadCommand(payload, peerId);
            if (handled)
                return;
            const prefix = {
                [types_1.BotCommand.VK]: '/vk',
                [types_1.BotCommand.TM]: '/tm',
                [types_1.BotCommand.WB]: '/wb',
                [types_1.BotCommand.Dion]: '/dion',
                [types_1.BotCommand.Bitrix]: '/bitrix',
                [types_1.BotCommand.Blink]: '/blink',
            }[payload.cmd];
            if (prefix && payload.mode)
                text = `${prefix} ${payload.mode}`;
        }

        const joinLink = this.detectJoinLink(text);
        if (joinLink) {
            this.joinPrompt.delete(peerId);
            console.log('[BOT] join link:', joinLink.platform, joinLink.target);
            this.onCreateTab({
                mode: this.headlessModeFor(joinLink.platform),
                peerId,
                platform: joinLink.platform,
                joinTarget: joinLink.target,
            });
            await this.sendMessage(peerId, this.t(`Joining ${this.platformLabel(joinLink.platform)}. The app will confirm when the tunnel is up.`, `Подключаюсь к ${this.platformLabel(joinLink.platform)}. Приложение подтвердит, когда туннель поднимется.`), keyboard_1.createMainKeyboard());
            return;
        }

        if (wasAwaiting) {
            this.joinPrompt.delete(peerId);
            await this.sendMessage(peerId, this.t("That doesn't look like a join link. Paste a VK / Telemost / WBStream / DION / Bitrix / Blink link, or press Back.", 'Это не похоже на ссылку входа. Вставьте ссылку VK / Telemost / WBStream / DION / Bitrix / Blink или нажмите «Назад».'), keyboard_1.createWaitingKeyboard());
            return;
        }

        await this.handleTextCommand(text, peerId);
    }

    detectJoinLink(text) {
        const trimmed = text.trim();
        if (!trimmed)
            return null;
        const lower = trimmed.toLowerCase();
        if (lower.startsWith('wbstream://') || lower.includes('stream.wb.ru'))
            return { platform: types_1.Platform.WBStream, target: trimmed };
        if (lower.includes('telemost.yandex'))
            return { platform: types_1.Platform.Telemost, target: trimmed };
        if (lower.startsWith('dion://') || lower.includes('dion.vc'))
            return { platform: types_1.Platform.Dion, target: trimmed };
        if (lower.includes('bitrix24') && lower.includes('/video/'))
            return { platform: types_1.Platform.Bitrix, target: trimmed };
        if (lower.startsWith('blink://') || (lower.includes('blinkmap.com') && lower.includes('/join/')))
            return { platform: types_1.Platform.Blink, target: trimmed };
        if (lower.includes('vk.ru/call/join') || lower.includes('vk.com/call/join') || lower.includes('vk.me/'))
            return { platform: types_1.Platform.VK, target: trimmed };
        return null;
    }

    headlessModeFor(platform) {
        switch (platform) {
            case types_1.Platform.Telemost: return types_1.TunnelMode.HeadlessTelemost;
            case types_1.Platform.WBStream: return types_1.TunnelMode.HeadlessWBStream;
            case types_1.Platform.Dion: return types_1.TunnelMode.HeadlessDion;
            case types_1.Platform.Bitrix: return types_1.TunnelMode.HeadlessBitrix;
            case types_1.Platform.Blink: return types_1.TunnelMode.HeadlessBlink;
            default: return types_1.TunnelMode.HeadlessVK;
        }
    }

    platformLabel(platform) {
        switch (platform) {
            case types_1.Platform.Telemost: return 'Telemost';
            case types_1.Platform.WBStream: return 'WB Stream';
            case types_1.Platform.Dion: return 'DION';
            case types_1.Platform.Bitrix: return 'Bitrix';
            case types_1.Platform.Blink: return 'Blink';
            default: return 'VK';
        }
    }

    async handlePayloadCommand(payload, peerId) {
        if (payload.cmd === types_1.BotCommand.Noop)
            return true;

        if (payload.cmd === types_1.BotCommand.JoinPrompt) {
            this.joinPrompt.set(peerId, Date.now() + JOIN_PROMPT_TTL_MS);
            await this.sendMessage(peerId, this.t('Paste a join link.', 'Вставьте ссылку входа.'), keyboard_1.createWaitingKeyboard());
            return true;
        }

        this.joinPrompt.delete(peerId);

        if (payload.cmd === types_1.BotCommand.List) {
            await this.showList(peerId);
            return true;
        }
        if (payload.cmd === types_1.BotCommand.Menu) {
            await this.showMenu(peerId);
            return true;
        }
        if (payload.cmd === types_1.BotCommand.Help) {
            await this.showHelp(peerId);
            return true;
        }
        if (payload.cmd === types_1.BotCommand.Close && payload.id) {
            const tab = this.onGetTabs().find((entry) => entry.id === payload.id);
            if (!tab) {
                await this.sendMessage(peerId, this.t('That room is already closed.', 'Эта комната уже закрыта.'), keyboard_1.createMainKeyboard());
                return true;
            }
            const shortId = (0, keyboard_1.padShortId)((0, keyboard_1.generateShortId)(tab.id));
            this.onCloseTab(tab.id);
            await this.sendMessage(peerId, this.t(`Closed ${tab.platform} ${shortId}.`, `Закрыл ${tab.platform} ${shortId}.`), keyboard_1.createMainKeyboard());
            return true;
        }
        return false;
    }

    parseTunnelMode(text, platform) {
        if (platform === types_1.Platform.WBStream)
            return types_1.TunnelMode.HeadlessWBStream;
        if (platform === types_1.Platform.Dion)
            return types_1.TunnelMode.HeadlessDion;
        if (platform === types_1.Platform.Bitrix)
            return types_1.TunnelMode.HeadlessBitrix;
        if (platform === types_1.Platform.Blink)
            return types_1.TunnelMode.HeadlessBlink;
        if (text.includes('headless'))
            return platform === types_1.Platform.VK ? types_1.TunnelMode.HeadlessVK : types_1.TunnelMode.HeadlessTelemost;
        if (text.includes('video'))
            return types_1.TunnelMode.PionVideo;
        return types_1.TunnelMode.DC;
    }

    tunnelModeLabel(mode) {
        switch (mode) {
            case types_1.TunnelMode.HeadlessVK:
            case types_1.TunnelMode.HeadlessTelemost:
            case types_1.TunnelMode.HeadlessWBStream:
            case types_1.TunnelMode.HeadlessDion:
            case types_1.TunnelMode.HeadlessBitrix:
            case types_1.TunnelMode.HeadlessBlink:
                return 'headless';
            case types_1.TunnelMode.PionVideo:
                return 'video';
            default:
                return 'dc';
        }
    }

    async handleTextCommand(text, peerId) {
        const commands = [
            ['/vk', types_1.Platform.VK],
            ['/tm', types_1.Platform.Telemost],
            ['/wb', types_1.Platform.WBStream],
            ['/dion', types_1.Platform.Dion],
            ['/bitrix', types_1.Platform.Bitrix],
            ['/blink', types_1.Platform.Blink],
        ];
        for (const [prefix, platform] of commands) {
            if (!text.startsWith(prefix))
                continue;
            const mode = this.parseTunnelMode(text, platform);
            this.onCreateTab({ mode, peerId, platform });
            await this.sendMessage(peerId, this.t(`Opening ${this.platformLabel(platform)} (${this.tunnelModeLabel(mode)}).`, `Открываю ${this.platformLabel(platform)} (${this.tunnelModeLabel(mode)}).`), keyboard_1.createMainKeyboard());
            return;
        }

        if (text === '/list') {
            await this.showList(peerId);
            return;
        }

        if (text.startsWith('/close ')) {
            const target = text.split(' ')[1];
            const tab = (0, keyboard_1.findTabByShortId)(this.onGetTabs(), target);
            if (!tab) {
                await this.sendMessage(peerId, this.t(`Room ${target} not found.`, `Комната ${target} не найдена.`), keyboard_1.createMainKeyboard());
                return;
            }
            this.onCloseTab(tab.id);
            await this.sendMessage(peerId, this.t(`Closed ${tab.platform} ${target}.`, `Закрыл ${tab.platform} ${target}.`), keyboard_1.createMainKeyboard());
            return;
        }

        await this.showHelp(peerId);
    }

    async sendMessage(peerId, text, keyboard) {
        try {
            const params = {
                peer_id: peerId,
                message: text,
                random_id: Math.floor(Math.random() * 1e9),
            };
            if (keyboard)
                params.keyboard = JSON.stringify(keyboard);
            await this.api('messages.send', params);
            this.sendFailures = 0;
            this.errorReported = false;
        }
        catch (err) {
            this.sendFailures++;
            console.error('[BOT] send message error:', err.message);
            if (this.sendFailures >= 5 && this.onError && !this.errorReported) {
                this.errorReported = true;
                this.onError('Bot cannot send messages: ' + err.message);
            }
        }
    }

    async showMenu(peerId) {
        await this.sendMessage(peerId, this.t('Create a room or join one by link.', 'Создайте комнату или войдите по ссылке.'), keyboard_1.createMainKeyboard());
    }

    async showHelp(peerId) {
        const text = this.lang === 'ru'
            ? [
                'Команды VK-бота:',
                '/vk /tm /wb /dion /bitrix /blink — открыть headless-комнату',
                '/vk dc, /vk video — старые браузерные режимы',
                '/list — активные комнаты, нажмите для закрытия',
                '/close <id> — закрыть комнату по короткому id',
                '/help — это сообщение',
                '',
                'Или нажмите «Войти по ссылке» и вставьте ссылку на конференцию.',
            ].join('\n')
            : [
                'VK bot commands:',
                '/vk /tm /wb /dion /bitrix /blink — open a headless room',
                '/vk dc, /vk video — legacy browser modes',
                '/list — active rooms, tap to close',
                '/close <id> — close a room by short id',
                '/help — this message',
                '',
                'Or press Join by link and paste a conference link.',
            ].join('\n');
        await this.sendMessage(peerId, text, keyboard_1.createHelpKeyboard());
    }

    async showList(peerId) {
        const tabs = this.onGetTabs();
        if (tabs.length === 0) {
            await this.sendMessage(peerId, this.t('No active rooms.', 'Нет активных комнат.'), keyboard_1.createMainKeyboard());
            return;
        }
        await this.sendMessage(peerId, this.t('Active rooms. Tap one to close it.', 'Активные комнаты. Нажмите на комнату, чтобы закрыть её.'), keyboard_1.createListKeyboard(tabs));
    }
}

exports.BotManager = BotManager;
