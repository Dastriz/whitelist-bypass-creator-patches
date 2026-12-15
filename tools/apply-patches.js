#!/usr/bin/env node
'use strict';

// Applies the 0.5.4 patch set to an extracted app.asar tree.
// Every replacement is asserted: if the upstream build changes, the build fails
// instead of silently shipping a half-patched app.
//
// Usage: node apply-patches.js <path-to-asar-src>

const fs = require('fs');
const path = require('path');

const root = process.argv[2];
if (!root) {
    console.error('usage: node apply-patches.js <asar-src>');
    process.exit(2);
}

const line = (...parts) => parts.join('\n');

/**
 * @param {string} file
 * @param {string[]} find
 * @param {string[]} replace
 */
function patch(file, find, replace) {
    const full = path.join(root, file);
    const before = fs.readFileSync(full, 'utf8');
    const lfNeedle = line(...find);
    const crlfNeedle = find.join('\r\n');
    const crlf = before.includes('\r\n') && before.includes(crlfNeedle) && !before.includes(lfNeedle);
    const needle = crlf ? crlfNeedle : lfNeedle;
    const count = before.split(needle).length - 1;
    if (count !== 1) {
        throw new Error(`${file}: expected exactly 1 match, got ${count}`);
    }
    const replacement = crlf ? replace.join('\r\n') : line(...replace);
    const after = before.replace(needle, replacement);
    fs.writeFileSync(full, after);
    console.log(`patched ${file}`);
}

// ---------------------------------------------------------------- main/window.js
patch('dist/main/window.js', [
    'function stripCSP(ses) {',
    '    ses.webRequest.onHeadersReceived((details, callback) => {',
    '        const headers = { ...details.responseHeaders };',
    "        delete headers['content-security-policy'];",
    "        delete headers['Content-Security-Policy'];",
    "        delete headers['content-security-policy-report-only'];",
    "        delete headers['Content-Security-Policy-Report-Only'];",
    '        callback({ responseHeaders: headers });',
    '    });',
    '}',
], [
    '// CSP is stripped only on the call hosts that need ws://127.0.0.1 for the hook.',
    '// Every other origin, login pages included, keeps its own policy.',
    'const CSP_TUNNEL_HOSTS = [',
    "    'vk.ru', 'vk.com', 'telemost.yandex.ru', 'stream.wb.ru', 'wb.ru',",
    "    'dion.vc', 'bitrix24.ru', 'bitrix24.com', 'bitrix24.net', 'blinkmap.com',",
    '];',
    'function isCspTunnelHost(url) {',
    '    try {',
    '        const host = new URL(url).hostname.toLowerCase();',
    '        return CSP_TUNNEL_HOSTS.some((d) => host === d || host.endsWith(\'.\' + d));',
    '    }',
    '    catch {',
    '        return false;',
    '    }',
    '}',
    'function stripCSP(ses) {',
    '    ses.webRequest.onHeadersReceived((details, callback) => {',
    '        if (!isCspTunnelHost(details.url)) {',
    '            callback({ responseHeaders: details.responseHeaders });',
    '            return;',
    '        }',
    '        const headers = { ...details.responseHeaders };',
    '        for (const name of Object.keys(headers)) {',
    '            const lower = name.toLowerCase();',
    "            if (lower === 'content-security-policy' || lower === 'content-security-policy-report-only') {",
    '                delete headers[name];',
    '            }',
    '        }',
    '        callback({ responseHeaders: headers });',
    '    });',
    '}',
]);

patch('dist/main/window.js', [
    "    win.loadFile('index.html');",
    "    win.on('closed', () => {",
], [
    "    // Guest pages are remote and untrusted: never give them Node, a preload",
    '    // script, or a way to navigate the shell window.',
    "    win.webContents.on('will-attach-webview', (_event, webPreferences) => {",
    '        delete webPreferences.preload;',
    '        webPreferences.nodeIntegration = false;',
    '        webPreferences.nodeIntegrationInSubFrames = false;',
    '        webPreferences.contextIsolation = true;',
    '        webPreferences.sandbox = true;',
    '        webPreferences.webSecurity = true;',
    '        webPreferences.allowRunningInsecureContent = false;',
    '    });',
    "    win.webContents.on('will-navigate', (event, url) => {",
    "        if (!url.startsWith('file://'))",
    '            event.preventDefault();',
    '    });',
    "    win.loadFile('index.html');",
    "    win.on('closed', () => {",
]);

// ---------------------------------------------------------------- main/index.js
patch('dist/main/index.js', [
    'electron_1.app.whenReady().then(() => {',
    "    electron_1.protocol.handle('wbstream', () => new Response(null, { status: 204 }));",
], [
    'electron_1.app.setAppUserModelId(\'com.whitelistbypass.creator\');',
    'electron_1.app.whenReady().then(() => {',
    '    electron_1.Menu.setApplicationMenu(null);',
    "    electron_1.protocol.handle('wbstream', () => new Response(null, { status: 204 }));",
]);

// ---------------------------------------------------------------- constants.js
patch('dist/constants.js', [
    "exports.USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +",
    "    'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36';",
], [
    '// Keep the advertised client hint in sync with the real Chromium build.',
    'exports.USER_AGENT = \'Mozilla/5.0 (Windows NT 10.0; Win64; x64) \' +',
    '    \'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/\' +',
    "    (process.versions.chrome || '130.0.0.0') + ' Safari/537.36';",
]);

// ---------------------------------------------------------------- main/ipc.js
patch('dist/main/ipc.js', [
    "    electron_1.ipcMain.handle(constants_1.IPC.GET_CALL_CREATOR_CODE, async (_e, scriptFile) => {",
    "        const filePath = path.join(__dirname, '..', '..', 'scripts', scriptFile || 'vk-call-creator.js');",
    "        return fs.readFile(filePath, 'utf8');",
    '    });',
], [
    "    const ALLOWED_CALL_SCRIPTS = new Set(['call-checker.js', 'vk-call-creator.js', 'tm-call-creator.js']);",
    "    electron_1.ipcMain.handle(constants_1.IPC.GET_CALL_CREATOR_CODE, async (_e, scriptFile) => {",
    "        const name = scriptFile || 'vk-call-creator.js';",
    '        if (!ALLOWED_CALL_SCRIPTS.has(name))',
    '            throw new Error(`Unknown call script: ${name}`);',
    "        const filePath = path.join(__dirname, '..', '..', 'scripts', name);",
    "        return fs.readFile(filePath, 'utf8');",
    '    });',
]);

// ---------------------------------------------------------------- main/tab-manager.js
patch('dist/main/tab-manager.js', [
    '    startHeadless(tabId, platform, args) {',
    '        return this.launcher.startHeadless(tabId, platform, args);',
    '    }',
], [
    '    startHeadless(tabId, platform, args) {',
    '        const tab = this.tabs.get(tabId);',
    '        if (tab)',
    '            tab.restartCount = 0;',
    '        return this.launcher.startHeadless(tabId, platform, args);',
    '    }',
]);

// ---------------------------------------------------------------- main/headless-launcher.js
patch('dist/main/headless-launcher.js', [
    'function parseAuthError(msg) {',
], [
    'const MAX_AUTO_RESTARTS = 5;',
    'const AUTO_RESTART_BASE_DELAY_MS = 1500;',
    'const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;',
    'const BLINK_LOGIN_TIMEOUT_MS = 5 * 60 * 1000;',
    '/**',
    ' * The Go binaries print TUNNEL CONNECTED / TUNNEL_LOST. Mirroring that into',
    ' * the tab state is what makes the badge and the bot tab list truthful.',
    ' */',
    'function tunnelStateFromLog(msg) {',
    "    if (msg.includes('TUNNEL CONNECTED'))",
    '        return true;',
    "    if (msg.includes('TUNNEL_LOST') || msg.includes('TUNNEL LOST'))",
    '        return false;',
    '    return null;',
    '}',
    'function withTimeout(promise, ms) {',
    '    return Promise.race([',
    '        promise,',
    '        new Promise((resolve) => setTimeout(() => resolve(null), ms)),',
    '    ]);',
    '}',
    'function parseAuthError(msg) {',
]);

patch('dist/main/headless-launcher.js', [
    '    killRelay(tabId, tab) {',
    '        if (tab.relay) {',
    '            console.log(`[${tabId}] killing process pid=${tab.relay.pid}`);',
], [
    '    killRelay(tabId, tab) {',
    '        if (tab.relay) {',
    '            tab.relay.__killRequested = true;',
    '            console.log(`[${tabId}] killing process pid=${tab.relay.pid}`);',
]);

patch('dist/main/headless-launcher.js', [
    '        const proc = (0, child_process_1.spawn)(this.relayPath, relayArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
], [
    '        const proc = (0, child_process_1.spawn)(this.relayPath, relayArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    "        proc.on('error', (err) => {",
    '            this.sendLog(tabId, `Failed to start the relay: ${err.message}`);',
    '            if (tab.relay === proc)',
    '                tab.relay = null;',
    '        });',
]);

patch('dist/main/headless-launcher.js', [
    '        tab.tunnelMode = config.tunnelMode;',
], [
    '        tab.tunnelMode = config.tunnelMode;',
    '        tab.headlessArgs = args;',
]);

patch('dist/main/headless-launcher.js', [
    '                await this.cookies.waitForCookies(config.loginWaitCookies);',
], [
    '                const loggedIn = await withTimeout(this.cookies.waitForCookies(config.loginWaitCookies), LOGIN_TIMEOUT_MS);',
    '                if (loggedIn === null) {',
    "                    this.sendLog(tabId, 'Login timed out. Start the session again when the account is ready.');",
    '                    return;',
    '                }',
]);

patch('dist/main/headless-launcher.js', [
    '                await this.cookies.waitForLogin(config.cookieDomains, config.authCookie);',
], [
    '                const loggedIn = await withTimeout(this.cookies.waitForLogin(config.cookieDomains, config.authCookie), LOGIN_TIMEOUT_MS);',
    '                if (loggedIn === null) {',
    "                    this.sendLog(tabId, 'Login timed out. Start the session again when the account is ready.');",
    '                    return;',
    '                }',
]);

patch('dist/main/headless-launcher.js', [
    '        const proc = (0, child_process_1.spawn)(this.binaryPaths.get(platform), spawnArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    '        let authError = null;',
], [
    '        const proc = (0, child_process_1.spawn)(this.binaryPaths.get(platform), spawnArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    "        proc.on('error', (err) => {",
    '            this.sendLog(tabId, `Failed to start ${config.platformName} headless: ${err.message}`);',
    '            if (tab.relay === proc)',
    '                tab.relay = null;',
    '        });',
    '        let authError = null;',
]);

patch('dist/main/headless-launcher.js', [
    "        proc.on('close', async (code) => {",
    '            this.sendLog(tabId, `Headless exited with code ${code}`);',
    "            if (authError === 'invalid') {",
    '                this.sendLog(tabId, `${config.platformName} rejected the email and password stored in ${cookiesPath}, fix them or clear cookies to log in through the browser.`);',
    '                return;',
    '            }',
    "            if (authError === 'expired') {",
    '                if (dionCookieFile)',
    '                    await dionCookieFile.clearTokens();',
    '                if (platform === types_1.Platform.WBStream)',
    '                    await fs.unlink(cookiesPath).catch(() => { });',
    '                await this.cookies.clearAuthCookies(config.cookieDomains, config.authCookie);',
    '                if (this.host.getTab(tabId) === tab)',
    '                    this.startHeadless(tabId, platform, args);',
    '            }',
    '        });',
], [
    "        proc.on('close', async (code) => {",
    '            this.sendLog(tabId, `Headless exited with code ${code}`);',
    "            if (authError === 'invalid') {",
    '                this.sendLog(tabId, `${config.platformName} rejected the email and password stored in ${cookiesPath}, fix them or clear cookies to log in through the browser.`);',
    '                return;',
    '            }',
    "            if (authError === 'expired') {",
    '                if (dionCookieFile)',
    '                    await dionCookieFile.clearTokens();',
    '                if (platform === types_1.Platform.WBStream)',
    '                    await fs.unlink(cookiesPath).catch(() => { });',
    '                await this.cookies.clearAuthCookies(config.cookieDomains, config.authCookie);',
    '                if (this.host.getTab(tabId) === tab)',
    '                    this.startHeadless(tabId, platform, args);',
    '                return;',
    '            }',
    '            if (proc.__killRequested || this.host.getTab(tabId) !== tab)',
    '                return;',
    '            if (code === 0)',
    '                return;',
    '            if ((tab.restartCount || 0) >= MAX_AUTO_RESTARTS) {',
    "                this.sendLog(tabId, 'Giving up after repeated failures. Fix the session and start it again.');",
    '                return;',
    '            }',
    '            tab.restartCount = (tab.restartCount || 0) + 1;',
    '            const delay = AUTO_RESTART_BASE_DELAY_MS * Math.pow(2, tab.restartCount - 1);',
    '            this.sendLog(tabId, `Restarting in ${delay} ms (attempt ${tab.restartCount}/${MAX_AUTO_RESTARTS})`);',
    '            setTimeout(() => {',
    '                if (!proc.__killRequested && this.host.getTab(tabId) === tab)',
    '                    this.startHeadless(tabId, platform, args);',
    '            }, delay);',
    '        });',
]);

// Bitrix and Blink spawns get the same error guard as the generic path.
patch('dist/main/headless-launcher.js', [
    '        const proc = (0, child_process_1.spawn)(this.bitrixPath, spawnArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
], [
    '        const proc = (0, child_process_1.spawn)(this.bitrixPath, spawnArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    "        proc.on('error', (err) => {",
    '            this.sendLog(tabId, `Failed to start the Bitrix headless: ${err.message}`);',
    '            if (tab.relay === proc)',
    '                tab.relay = null;',
    '        });',
]);

patch('dist/main/headless-launcher.js', [
    '        const proc = (0, child_process_1.spawn)(this.blinkPath, spawnArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    '        let authError = null;',
], [
    '        const proc = (0, child_process_1.spawn)(this.blinkPath, spawnArgs, {',
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    "        proc.on('error', (err) => {",
    '            this.sendLog(tabId, `Failed to start the Blink headless: ${err.message}`);',
    '            if (tab.relay === proc)',
    '                tab.relay = null;',
    '        });',
    '        let authError = null;',
]);

patch('dist/main/headless-launcher.js', [
    '            const loginProc = (0, child_process_1.spawn)(this.blinkPath, [\'--login\', \'--cookies\', cookiesPath], {',
    "                stdio: ['ignore', 'pipe', 'pipe'],",
    '            });',
    '            tab.relay = loginProc;',
], [
    '            const loginProc = (0, child_process_1.spawn)(this.blinkPath, [\'--login\', \'--cookies\', cookiesPath], {',
    "                stdio: ['ignore', 'pipe', 'pipe'],",
    '            });',
    '            tab.relay = loginProc;',
    "            loginProc.on('error', (err) => {",
    '                this.sendLog(tabId, `Failed to start the Blink login: ${err.message}`);',
    '            });',
]);

patch('dist/main/headless-launcher.js', [
    '            const code = await new Promise((resolve) => loginProc.on(\'close\', resolve));',
], [
    '            const code = await new Promise((resolve) => {',
    '                const timer = setTimeout(() => {',
    '                    try {',
    '                        loginProc.kill();',
    '                    }',
    '                    catch { }',
    '                }, BLINK_LOGIN_TIMEOUT_MS);',
    '                loginProc.on(\'close\', (value) => {',
    '                    clearTimeout(timer);',
    '                    resolve(value);',
    '                });',
    '            });',
]);

patch('dist/main/headless-launcher.js', [
    '                this.sendLog(tabId, msg);',
    '                if (inspect)',
    '                    inspect(msg);',
], [
    '                this.sendLog(tabId, msg);',
    '                const connected = tunnelStateFromLog(msg);',
    '                if (connected !== null) {',
    '                    const tab = this.host.getTab(tabId);',
    '                    if (tab) {',
    '                        tab.tunnelConnected = connected;',
    '                        if (connected)',
    '                            tab.restartCount = 0;',
    '                        this.host.setCallStatus(tabId, connected ? types_1.CallStatus.Active : types_1.CallStatus.Inactive);',
    '                    }',
    '                }',
    '                if (inspect)',
    '                    inspect(msg);',
]);

// ---------------------------------------------------------------- main/cookie-store.js
patch('dist/main/cookie-store.js', [
    'class CookieStore {',
], [
    'function domainMatches(domain, domains) {',
    '    if (!domain)',
    '        return false;',
    "    const host = (domain.startsWith('.') ? domain.slice(1) : domain).toLowerCase();",
    '    return domains.some((d) => {',
    '        const needle = d.toLowerCase();',
    "        return host === needle || host.endsWith('.' + needle);",
    '    });',
    '}',
    'class CookieStore {',
]);

patch('dist/main/cookie-store.js', [
    '            .filter((c) => c.domain != null && domains.some((d) => c.domain.includes(d)))',
], [
    '            .filter((c) => domainMatches(c.domain, domains))',
]);

patch('dist/main/cookie-store.js', [
    '                if (!cookie.domain || !cookieDomains.some((d) => cookie.domain.includes(d)))',
    '                    return;',
], [
    '                if (!domainMatches(cookie.domain, cookieDomains))',
    '                    return;',
]);

patch('dist/main/cookie-store.js', [
    '                if (found.some((c) => c.domain && cookieDomains.some((d) => c.domain.includes(d)))) {',
], [
    '                if (found.some((c) => domainMatches(c.domain, cookieDomains))) {',
]);

patch('dist/main/cookie-store.js', [
    '            if (!cookie.domain || !cookieDomains.some((d) => cookie.domain.includes(d)))',
    '                continue;',
], [
    '            if (!domainMatches(cookie.domain, cookieDomains))',
    '                continue;',
]);

patch('dist/main/cookie-store.js', [
    '            if (!cookie.domain || !domains.some((d) => cookie.domain.includes(d)))',
    '                continue;',
], [
    '            if (!domainMatches(cookie.domain, domains))',
    '                continue;',
]);

patch('dist/main/cookie-store.js', [
    '        const relevant = all.filter((c) => c.domain != null && constants_1.BITRIX_COOKIE_DOMAINS.some((d) => c.domain.includes(d)));',
], [
    '        const relevant = all.filter((c) => domainMatches(c.domain, constants_1.BITRIX_COOKIE_DOMAINS));',
]);

patch('dist/main/cookie-store.js', [
    '        const entries = platforms.map((p, i) => {',
    '            const content = p.platform === types_1.Platform.Dion && dionContent ? dionContent : cookies[i];',
    '            return { name: p.filename, data: Buffer.from(JSON.stringify(content, null, 2), \'utf8\') };',
    '        });',
    '        const bitrixContent = await new bitrix_cookie_file_1.BitrixCookieFile(this.cookieFilePath(types_1.Platform.Bitrix)).readRaw();',
    "        entries.push({ name: 'cookies-bitrix.json', data: Buffer.from(JSON.stringify(bitrixContent ?? {}, null, 2), 'utf8') });",
], [
    '        // Exported archives must never carry account passwords.',
    '        const entries = platforms.map((p, i) => {',
    '            const content = p.platform === types_1.Platform.Dion && dionContent',
    '                ? { cookies: dionContent.cookies || [] }',
    '                : cookies[i];',
    '            return { name: p.filename, data: Buffer.from(JSON.stringify(content, null, 2), \'utf8\') };',
    '        });',
    '        const bitrixContent = await new bitrix_cookie_file_1.BitrixCookieFile(this.cookieFilePath(types_1.Platform.Bitrix)).readRaw();',
    "        entries.push({ name: 'cookies-bitrix.json', data: Buffer.from(JSON.stringify({ portal: bitrixContent?.portal, cookies: bitrixContent?.cookies || [] }, null, 2), 'utf8') });",
]);

// ---------------------------------------------------------------- autoclick
patch('dist/autoclick/vk.js', [
    "        wvContents.on('destroyed', () => this.stop());",
], [
    "        wvContents.once('destroyed', () => this.stop());",
]);

patch('dist/autoclick/telemost.js', [
    "        wvContents.on('destroyed', () => this.stop());",
], [
    "        wvContents.once('destroyed', () => this.stop());",
]);

patch('dist/autoclick/telemost.js', [
    "              if (txt.indexOf('Впустить') !== -1) {",
], [
    "              if (['Впустить', 'Admit'].some(function (s) { return txt.indexOf(s) !== -1; })) {",
]);

// ---------------------------------------------------------------- renderer/tab-manager.js
patch('dist/renderer/tab-manager.js', [
    '        tab.headlessStarted = true;',
    "        tab.headlessStatus = 'Starting...';",
], [
    '        tab.headlessStarted = true;',
    '        tab.tunnelConnected = false;',
    "        tab.tunnelState = 'starting';",
    "        tab.headlessStatus = 'Starting...';",
]);

patch('dist/renderer/tab-manager.js', [
    '        if (trimmed === constants_1.HeadlessLogMarker.CALL_CREATED) {',
    '            tab.callInfo = {};',
    "            tab.headlessStatus = 'Call created';",
    '            changed = true;',
    '        }',
], [
    '        if (trimmed === constants_1.HeadlessLogMarker.CALL_CREATED) {',
    '            tab.callInfo = {};',
    '            tab.tunnelConnected = false;',
    "            tab.tunnelState = 'waiting';",
    "            tab.headlessStatus = 'Call created, waiting for the joiner';",
    '            changed = true;',
    '        }',
]);

patch('dist/renderer/tab-manager.js', [
    "        if (trimmed.includes('[FATAL]')) {",
], [
    "        if (trimmed.includes('TUNNEL CONNECTED')) {",
    '            tab.tunnelConnected = true;',
    "            tab.tunnelState = 'connected';",
    "            tab.headlessStatus = 'Tunnel connected';",
    '            changed = true;',
    '        }',
    "        if (trimmed.includes('TUNNEL_LOST') || trimmed.includes('TUNNEL LOST')) {",
    '            tab.tunnelConnected = false;',
    "            tab.tunnelState = 'lost';",
    "            tab.headlessStatus = 'Tunnel lost, waiting for a reconnect...';",
    '            changed = true;',
    '        }',
    "        if (trimmed.includes('[FATAL]')) {",
]);

patch('dist/renderer/tab-manager.js', [
    '        window.bridge.closeTab(tabId);',
    '        delete this.tabs[tabId];',
    '        if (this.activeTabId === tabId) {',
    '            const ids = Object.keys(this.tabs);',
    '            this.activeTabId = ids.length > 0 ? ids[ids.length - 1] : null;',
    '        }',
], [
    '        const orderBefore = Object.keys(this.tabs);',
    '        window.bridge.closeTab(tabId);',
    '        delete this.tabs[tabId];',
    '        if (this.activeTabId === tabId) {',
    '            const idx = orderBefore.indexOf(tabId);',
    '            const nextId = orderBefore.slice(idx + 1).find((id) => this.tabs[id])',
    '                || orderBefore.slice(0, idx).reverse().find((id) => this.tabs[id]);',
    '            const remaining = Object.keys(this.tabs);',
    '            this.activeTabId = nextId || (remaining.length > 0 ? remaining[remaining.length - 1] : null);',
    '        }',
]);

// ---------------------------------------------------------------- renderer/dom.js
patch('dist/renderer/dom.js', [
    "    webview.setAttribute('nodeintegration', '');",
    "    webview.setAttribute('nodeintegrationinsubframes', '');",
], []);

patch('dist/renderer/dom.js', [
    "            statusEl.textContent = activeTab.headlessStatus || 'Starting...';",
], [
    "            statusEl.textContent = activeTab.headlessStatus || 'Starting...';",
    '            renderTunnelBadge(activeTab);',
]);

patch('dist/renderer/dom.js', [
    '        toolbar.style.display = \'flex\';',
    "        headlessInfo.style.display = 'none';",
], [
    '        toolbar.style.display = \'flex\';',
    "        headlessInfo.style.display = 'none';",
    "        const badgeEl = document.getElementById('headlessBadge');",
    '        if (badgeEl)',
    "            badgeEl.style.display = 'none';",
]);

patch('dist/renderer/dom.js', [
    'function copyToClipboard(text) {',
    '    navigator.clipboard.writeText(text);',
    '}',
], [
    'function copyToClipboard(text) {',
    "    navigator.clipboard.writeText(text).then(() => showToast('Copied')).catch(() => showToast('Copy failed'));",
    '}',
    'function showToast(message) {',
    "    let el = document.getElementById('toast');",
    '    if (!el) {',
    "        el = document.createElement('div');",
    "        el.id = 'toast';",
    '        document.body.appendChild(el);',
    '    }',
    '    el.textContent = message;',
    "    el.classList.add('visible');",
    '    clearTimeout(showToast.timer);',
    "    showToast.timer = setTimeout(() => el.classList.remove('visible'), 1400);",
    '}',
    'function renderTunnelBadge(tab) {',
    "    const badge = document.getElementById('headlessBadge');",
    '    if (!badge)',
    '        return;',
    "    const state = tab.tunnelState || (tab.headlessStarted ? 'starting' : 'idle');",
    '    const map = {',
    "        idle: ['Not started', 'idle'],",
    "        starting: ['Starting...', 'pending'],",
    "        waiting: ['Waiting for joiner', 'pending'],",
    "        connected: ['Tunnel connected', 'ok'],",
    "        lost: ['Tunnel lost', 'bad'],",
    '    };',
    '    const entry = map[state] || map.starting;',
    '    badge.textContent = entry[0];',
    "    badge.className = 'headless-badge ' + entry[1];",
    "    badge.style.display = 'inline-flex';",
    '}',
]);

// ---------------------------------------------------------------- renderer/index.js
patch('dist/renderer/index.js', [
    "    document.getElementById('headlessInfo').addEventListener('click', (event) => {",
    '        const target = event.target;',
    '        const copyTarget = target.dataset.copy;',
], [
    "    document.getElementById('headlessInfo').addEventListener('click', (event) => {",
    '        const target = event.target;',
    "        if (target.classList && target.classList.contains('headless-link')) {",
    "            (0, dom_1.copyToClipboard)(target.textContent || '');",
    '            return;',
    '        }',
    '        const copyTarget = target.dataset.copy;',
]);

patch('dist/renderer/index.js', [
    'function init() {',
    '    bindTabBarEvents();',
], [
    'function bindKeyboardShortcuts() {',
    "    document.addEventListener('keydown', (event) => {",
    '        if (!event.ctrlKey || event.altKey)',
    '            return;',
    "        if (event.key === 't' || event.key === 'T') {",
    '            event.preventDefault();',
    '            tm.createTab();',
    '        }',
    "        if (event.key === 'w' || event.key === 'W') {",
    '            event.preventDefault();',
    '            if (tm.activeTabId)',
    '                tm.closeTab(tm.activeTabId);',
    '        }',
    '    });',
    '}',
    'function init() {',
    '    bindKeyboardShortcuts();',
    '    bindTabBarEvents();',
]);

// ---------------------------------------------------------------- index.html
patch('index.html', [
    '<link rel="stylesheet" href="styles/main.css">',
], [
    '<title>Whitelist Bypass - Creator</title>',
    '<link rel="stylesheet" href="styles/main.css">',
]);

patch('index.html', [
    '    <div class="headless-title" id="headlessTitle">Headless</div>',
], [
    '    <div class="headless-title" id="headlessTitle">Headless</div>',
    '    <div class="headless-badge idle" id="headlessBadge">Not started</div>',
]);

patch('index.html', [
    '<input type="text" id="dionPassword" placeholder="">',
], [
    '<input type="password" id="dionPassword" placeholder="" autocomplete="off">',
]);

patch('index.html', [
    '<input type="text" id="bitrixPassword" placeholder="">',
], [
    '<input type="password" id="bitrixPassword" placeholder="" autocomplete="off">',
]);

// ---------------------------------------------------------------- styles/main.css
patch('styles/main.css', [
    '  font-family: -apple-system, sans-serif;',
], [
    '  font-family: "Segoe UI", system-ui, -apple-system, sans-serif;',
]);

patch('styles/main.css', [
    'body.saved-calls-open #welcome,',
    'body.saved-calls-open #toolbar,',
    'body.saved-calls-open #headlessInfo,',
    'body.saved-calls-open #logsPanel,',
    'body.saved-calls-open webview {',
    '  display: none !important;',
    '}',
], [
    'body.saved-calls-open #welcome,',
    'body.saved-calls-open #toolbar,',
    'body.saved-calls-open #headlessInfo,',
    'body.saved-calls-open #logsPanel,',
    'body.saved-calls-open webview {',
    '  display: none !important;',
    '}',
    '',
    '.headless-badge {',
    '  display: none;',
    '  align-items: center;',
    '  gap: 6px;',
    '  margin: -8px 0 14px;',
    '  padding: 3px 10px;',
    '  border-radius: 999px;',
    '  font-size: 12px;',
    '  font-weight: 600;',
    '  width: fit-content;',
    '  background: #333;',
    '  color: #ccc;',
    '}',
    '',
    '.headless-badge::before {',
    '  content: "";',
    '  width: 8px;',
    '  height: 8px;',
    '  border-radius: 50%;',
    '  background: currentColor;',
    '}',
    '',
    '.headless-badge.ok {',
    '  background: rgba(76, 175, 80, 0.18);',
    '  color: #7bd389;',
    '}',
    '',
    '.headless-badge.pending {',
    '  background: rgba(255, 193, 7, 0.16);',
    '  color: #ffd166;',
    '}',
    '',
    '.headless-badge.bad {',
    '  background: rgba(239, 83, 80, 0.18);',
    '  color: #ff8a80;',
    '}',
    '',
    '.headless-badge.idle {',
    '  background: #2a2a2a;',
    '  color: #888;',
    '}',
    '',
    '#toast {',
    '  position: fixed;',
    '  left: 50%;',
    '  bottom: 24px;',
    '  transform: translate(-50%, 12px);',
    '  padding: 8px 16px;',
    '  border-radius: 8px;',
    '  background: #2f2f2f;',
    '  color: #e0e0e0;',
    '  font-size: 13px;',
    '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);',
    '  opacity: 0;',
    '  pointer-events: none;',
    '  transition: opacity 0.15s ease, transform 0.15s ease;',
    '  z-index: 2000;',
    '}',
    '',
    '#toast.visible {',
    '  opacity: 1;',
    '  transform: translate(-50%, 0);',
    '}',
]);

// ---------------------------------------------------------------- 0.5.4 UI/logic addenda
// The shell markup and stylesheet ship from overrides/ and are copied over the
// extracted tree after these patches.

patch('dist/types.js', [
    '    BotCommand["Menu"] = "menu";',
], [
    '    BotCommand["Menu"] = "menu";',
    '    BotCommand["Help"] = "help";',
]);

patch('dist/renderer/tab-manager.js', [
    '        this.botSettings = saved',
    '            ? JSON.parse(saved)',
    "            : { token: '', groupId: '', userId: '' };",
], [
    '        this.botSettings = saved',
    '            ? JSON.parse(saved)',
    "            : { token: '', groupId: '', userId: '', allowAllUsers: false };",
    '        if (this.botSettings.allowAllUsers !== true)',
    '            this.botSettings.allowAllUsers = false;',
]);

patch('dist/renderer/tab-manager.js', [
    '    toggleBot() {',
    '        if (!this.botSettings.token || !this.botSettings.groupId)',
    '            return;',
], [
    '    toggleBot() {',
    '        if (!this.botSettings.token || !this.botSettings.groupId)',
    '            return;',
    "        if (this.botSettings.allowAllUsers !== true && !String(this.botSettings.userId || '').trim())",
    '            return;',
]);

patch('dist/renderer/tab-manager.js', [
    "        if (localStorage.getItem('botEnabled') === 'true' &&",
    '            this.botSettings.token &&',
    '            this.botSettings.groupId) {',
], [
    "        if (localStorage.getItem('botEnabled') === 'true' &&",
    '            this.botSettings.token &&',
    '            this.botSettings.groupId &&',
    "            (this.botSettings.allowAllUsers === true || !!String(this.botSettings.userId || '').trim())) {",
]);

patch('dist/renderer/index.js', [
    "    document.getElementById('clearCookiesStatus').textContent = '';",
], [
    "    document.getElementById('clearCookiesStatus').textContent = '';",
    "    document.getElementById('allowAllUsers').checked = tm.botSettings.allowAllUsers === true;",
    "    document.getElementById('botTestStatus').textContent = '';",
    "    document.getElementById('botTestStatus').className = 'test-status';",
]);

patch('dist/renderer/index.js', [
    "        tm.botSettings.userId = document.getElementById('vkUserId').value.trim();",
    '        tm.saveBotSettings();',
], [
    "        tm.botSettings.userId = document.getElementById('vkUserId').value.trim();",
    "        tm.botSettings.allowAllUsers = document.getElementById('allowAllUsers').checked;",
    '        tm.saveBotSettings();',
]);

patch('dist/renderer/index.js', [
    "    document.getElementById('tabBot').addEventListener('click', () => {",
    '        if (!tm.botSettings.token || !tm.botSettings.groupId) {',
    '            openSettings();',
    '            return;',
    '        }',
    '        tm.toggleBot();',
    '    });',
], [
    "    document.getElementById('tabBot').addEventListener('click', () => {",
    '        const hasAdmin = tm.botSettings.allowAllUsers === true || !!String(tm.botSettings.userId || \'\').trim();',
    '        if (!tm.botSettings.token || !tm.botSettings.groupId || !hasAdmin) {',
    "            (0, dom_1.showError)('Bot needs a community token, a group id and at least one admin user id (or Allow any user).');",
    '            openSettings();',
    '            return;',
    '        }',
    '        tm.toggleBot();',
    '    });',
]);

patch('dist/preload/index.js', [
    '    stopBot() {',
    '        return electron_1.ipcRenderer.invoke(constants_1.IPC.STOP_BOT);',
    '    },',
], [
    '    stopBot() {',
    '        return electron_1.ipcRenderer.invoke(constants_1.IPC.STOP_BOT);',
    '    },',
    '    testBot(settings) {',
    "        return electron_1.ipcRenderer.invoke('test-bot', settings);",
    '    },',
]);

patch('dist/main/ipc.js', [
    "    electron_1.ipcMain.handle(constants_1.IPC.EXPORT_COOKIES_ZIP, async () => {",
    '        return tabManager.buildCookiesZip();',
    '    });',
], [
    "    electron_1.ipcMain.handle(constants_1.IPC.EXPORT_COOKIES_ZIP, async () => {",
    '        return tabManager.buildCookiesZip();',
    '    });',
    "    electron_1.ipcMain.handle('test-bot', async (_e, settings) => {",
    '        const token = String(settings?.token || \'\').trim();',
    '        const groupId = String(settings?.groupId || \'\').trim();',
    "        if (!token || !groupId)",
    "            return { ok: false, error: 'token and group id are required' };",
    '        try {',
    "            const base = 'https://api.vk.ru/method';",
    "            const lp = new URL(`${base}/groups.getLongPollServer`);",
    "            lp.searchParams.set('group_id', groupId);",
    "            lp.searchParams.set('access_token', token);",
    "            lp.searchParams.set('v', '5.131');",
    '            const lpData = await (await fetch(lp.toString())).json();',
    '            if (lpData.error)',
    '                return { ok: false, error: `${lpData.error.error_code}: ${lpData.error.error_msg}` };',
    '            let name = \'\';',
    '            try {',
    "                const info = new URL(`${base}/groups.getById`);",
    "                info.searchParams.set('group_id', groupId);",
    "                info.searchParams.set('access_token', token);",
    "                info.searchParams.set('v', '5.131');",
    '                const infoData = await (await fetch(info.toString())).json();',
    '                const group = Array.isArray(infoData.response)',
    '                    ? infoData.response[0]',
    '                    : (infoData.response?.groups?.[0] || infoData.response?.[0]);',
    "                name = group?.name || '';",
    '            }',
    '            catch { }',
    '            return { ok: true, name, longPoll: !!lpData.response?.server };',
    '        }',
    '        catch (err) {',
    "            return { ok: false, error: String(err?.message || err) };",
    '        }',
    '    });',
]);

patch('dist/main/window.js', [
    '    const win = new electron_1.BrowserWindow({',
    '        width: constants_1.WINDOW_WIDTH,',
    '        height: constants_1.WINDOW_HEIGHT,',
    "        icon: path.join(__dirname, '..', '..', 'resources', 'icon.png'),",
], [
    '    const win = new electron_1.BrowserWindow({',
    '        width: constants_1.WINDOW_WIDTH,',
    '        height: constants_1.WINDOW_HEIGHT,',
    '        minWidth: 1024,',
    '        minHeight: 680,',
    '        show: false,',
    "        backgroundColor: '#080a0b',",
    "        titleBarStyle: 'hidden',",
    "        titleBarOverlay: { color: '#080a0b', symbolColor: '#c9d1d2', height: 34 },",
    "        icon: path.join(__dirname, '..', '..', 'resources', 'icon.png'),",
]);

patch('dist/main/window.js', [
    "    win.loadFile('index.html');",
], [
    '    win.once(\'ready-to-show\', () => win.show());',
    "    win.loadFile('index.html');",
]);

patch('dist/constants.js', [
    'exports.WINDOW_WIDTH = 1200;',
    'exports.WINDOW_HEIGHT = 800;',
], [
    'exports.WINDOW_WIDTH = 1280;',
    'exports.WINDOW_HEIGHT = 860;',
]);

patch('dist/main/window.js', [
    "        wvContents.on('console-message', (_e, _level, msg) => {",
    "            if (msg.includes('state: disconnected') || msg.includes('state: failed')) {",
], [
    "        wvContents.on('console-message', (_e, details) => {",
    "            const msg = typeof details === 'string' ? details : (details && details.message) || '';",
    "            if (msg.includes('state: disconnected') || msg.includes('state: failed')) {",
]);

patch('dist/main/window.js', [
    "    win.on('closed', () => {",
    '        tabManager.mainWindow = null;',
    '    });',
], [
    "    win.on('close', (event) => {",
    '        if (electron_1.app.isQuitting || !electron_1.app.hasTray)',
    '            return;',
    '        event.preventDefault();',
    '        win.hide();',
    '    });',
    "    win.on('closed', () => {",
    '        tabManager.mainWindow = null;',
    '    });',
]);

patch('dist/main/index.js', [
    'electron_1.app.whenReady().then(() => {',
    '    electron_1.Menu.setApplicationMenu(null);',
    "    electron_1.protocol.handle('wbstream', () => new Response(null, { status: 204 }));",
    '    const win = (0, window_1.createWindow)(tabManager);',
    '    tabManager.mainWindow = win;',
    '});',
    "electron_1.app.on('window-all-closed', () => {",
    '    tabManager.killAllRelays();',
    '    electron_1.app.quit();',
    '});',
    "electron_1.app.on('before-quit', () => tabManager.killAllRelays());",
], [
    'electron_1.app.isQuitting = false;',
    'electron_1.app.hasTray = false;',
    'let tray = null;',
    'function setupTray(win) {',
    "    const path = require('path');",
    "    let icon = electron_1.nativeImage.createFromPath(path.join(__dirname, '..', '..', 'resources', 'icon.png'));",
    '    if (icon.isEmpty())',
    "        icon = electron_1.nativeImage.createFromPath(path.join(__dirname, '..', '..', 'resources', 'icon.ico'));",
    '    if (icon.isEmpty())',
    '        return;',
    '    icon = icon.resize({ width: 16, height: 16 });',
    '    tray = new electron_1.Tray(icon);',
    "    tray.setToolTip('Whitelist Bypass Creator');",
    '    tray.setContextMenu(electron_1.Menu.buildFromTemplate([',
    "        { label: 'Open Whitelist Bypass Creator', click: () => { win.show(); win.focus(); } },",
    "        { type: 'separator' },",
    "        { label: 'Quit and stop tunnels', click: () => { electron_1.app.isQuitting = true; electron_1.app.quit(); } },",
    '    ]));',
    "    tray.on('click', () => { if (win.isVisible()) win.hide(); else { win.show(); win.focus(); } });",
    '    electron_1.app.hasTray = true;',
    '}',
    'electron_1.app.whenReady().then(() => {',
    '    electron_1.Menu.setApplicationMenu(null);',
    "    electron_1.protocol.handle('wbstream', () => new Response(null, { status: 204 }));",
    '    const win = (0, window_1.createWindow)(tabManager);',
    '    tabManager.mainWindow = win;',
    '    try { setupTray(win); }',
    "    catch (err) { console.log('[TRAY] not available:', err.message); }",
    '});',
    "electron_1.app.on('window-all-closed', () => {",
    '    tabManager.killAllRelays();',
    '    electron_1.app.quit();',
    '});',
    "electron_1.app.on('before-quit', () => {",
    '    electron_1.app.isQuitting = true;',
    '    tabManager.killAllRelays();',
    '});',
]);

patch('dist/main/ipc.js', [
    "    electron_1.ipcMain.handle('test-bot', async (_e, settings) => {",
], [
    "    const secretsFile = () => path.join(electron_1.app.getPath('userData'), 'secrets.json');",
    '    const readSecrets = async () => {',
    "        try { return JSON.parse(await fs.readFile(secretsFile(), 'utf8')); }",
    '        catch { return {}; }',
    '    };',
    '    let secretQueue = Promise.resolve();',
    "    electron_1.ipcMain.handle('secret-get', async (_e, key) => {",
    '        await secretQueue;',
    "        if (typeof key !== 'string' || !key)",
    "            return '';",
    '        const store = await readSecrets();',
    '        const b64 = store[key];',
    '        if (!b64)',
    "            return '';",
    "        try { return electron_1.safeStorage.decryptString(Buffer.from(b64, 'base64')); }",
    "        catch { return ''; }",
    '    });',
    "    electron_1.ipcMain.handle('secret-set', async (_e, key, value) => {",
    '        const task = async () => {',
    "            if (typeof key !== 'string' || !key)",
    '                return false;',
    '            if (!electron_1.safeStorage.isEncryptionAvailable())',
    '                return false;',
    '            const store = await readSecrets();',
    '            if (value)',
    "                store[key] = electron_1.safeStorage.encryptString(String(value)).toString('base64');",
    '            else',
    '                delete store[key];',
    '            await fs.writeFile(secretsFile(), JSON.stringify(store));',
    '            return true;',
    '        };',
    '        const next = secretQueue.then(task, task);',
    '        secretQueue = next.catch(() => { });',
    '        return next;',
    '    });',
    "    electron_1.ipcMain.handle('test-bot', async (_e, settings) => {",
]);

patch('dist/preload/index.js', [
    '    testBot(settings) {',
    "        return electron_1.ipcRenderer.invoke('test-bot', settings);",
    '    },',
], [
    '    testBot(settings) {',
    "        return electron_1.ipcRenderer.invoke('test-bot', settings);",
    '    },',
    '    getSecret(key) {',
    "        return electron_1.ipcRenderer.invoke('secret-get', key);",
    '    },',
    '    setSecret(key, value) {',
    "        return electron_1.ipcRenderer.invoke('secret-set', key, value);",
    '    },',
]);

patch('dist/renderer/tab-manager.js', [
    '    saveBotSettings() {',
    "        localStorage.setItem('botSettings', JSON.stringify(this.botSettings));",
    '    }',
], [
    '    saveBotSettings() {',
    '        const { token, ...rest } = this.botSettings;',
    "        localStorage.setItem('botSettings', JSON.stringify(rest));",
    '        if (window.bridge && window.bridge.setSecret)',
    "            window.bridge.setSecret('botToken', token || '');",
    '    }',
]);

patch('dist/renderer/tab-manager.js', [
    '    saveUpstreamProxy() {',
    "        localStorage.setItem('upstreamProxy', JSON.stringify(this.upstreamProxy));",
    '        window.bridge.setUpstreamProxy(this.upstreamProxy);',
    '    }',
], [
    '    saveUpstreamProxy() {',
    '        const { pass, ...rest } = this.upstreamProxy;',
    "        localStorage.setItem('upstreamProxy', JSON.stringify(rest));",
    '        if (window.bridge && window.bridge.setSecret)',
    "            window.bridge.setSecret('upstreamPass', pass || '');",
    '        window.bridge.setUpstreamProxy(this.upstreamProxy);',
    '    }',
]);

patch('dist/renderer/index.js', [
    'function bindKeyboardShortcuts() {',
], [
    'async function loadSecretsAndStart() {',
    '    try {',
    "        const token = await window.bridge.getSecret('botToken');",
    "        const pass = await window.bridge.getSecret('upstreamPass');",
    "        const legacyToken = tm.botSettings.token || '';",
    "        const legacyPass = tm.upstreamProxy.pass || '';",
    '        if (token)',
    '            tm.botSettings.token = token;',
    '        else if (legacyToken)',
    "            await window.bridge.setSecret('botToken', legacyToken);",
    '        if (pass)',
    '            tm.upstreamProxy.pass = pass;',
    '        else if (legacyPass)',
    "            await window.bridge.setSecret('upstreamPass', legacyPass);",
    '        if (legacyToken || legacyPass) {',
    "            const bs = JSON.parse(localStorage.getItem('botSettings') || '{}');",
    '            delete bs.token;',
    "            localStorage.setItem('botSettings', JSON.stringify(bs));",
    "            const px = JSON.parse(localStorage.getItem('upstreamProxy') || '{}');",
    '            delete px.pass;',
    "            localStorage.setItem('upstreamProxy', JSON.stringify(px));",
    '        }',
    '        window.bridge.setUpstreamProxy(tm.upstreamProxy);',
    '        tm.autoStartBot();',
    '        (0, dom_1.renderBotButton)(tm);',
    '    }',
    '    catch (err) {',
    "        console.error('secret load failed', err);",
    '        tm.autoStartBot();',
    '    }',
    '}',
    'function bindKeyboardShortcuts() {',
]);

patch('dist/renderer/index.js', [
    '    (0, dom_1.startHookLogPoller)(tm);',
    '    tm.autoStartBot();',
    '    (0, dom_1.renderBotButton)(tm);',
    '}',
    'init();',
], [
    '    (0, dom_1.startHookLogPoller)(tm);',
    '    loadSecretsAndStart();',
    '    (0, dom_1.renderBotButton)(tm);',
    '}',
    'init();',
]);

// ---------------------------------------------------------------- client mode (joiner)
patch('dist/main/headless-launcher.js', [
    '    async startHeadless(tabId, platform, args) {',
], [
    '    async startJoiner(tabId, platform, link, socksPort) {',
    '        const tab = await this.host.getOrCreateTab(tabId);',
    '        tab.joiner = true;',
    "        tab.platform = platform === 'vk' ? types_1.Platform.VK : types_1.Platform.Telemost;",
    '        this.killRelay(tabId, tab);',
    "        const mode = platform === 'vk' ? 'vk-video-joiner' : 'telemost-video-joiner';",
    '        const args = [',
    "            '--mode', mode,",
    "            '--ws-port', String(tab.pionPort),",
    "            '--socks-host', '127.0.0.1',",
    "            '--socks-port', String(socksPort || 1080),",
    '        ];',
    '        if (this.debugLogging)',
    "            args.push('--debug');",
    "        const proc = (0, child_process_1.spawn)(this.relayPath, args, {",
    "            stdio: ['ignore', 'pipe', 'pipe'],",
    '        });',
    '        tab.relay = proc;',
    '        proc.on(\'error\', (err) => {',
    '            this.sendLog(tabId, `Failed to start the joiner relay: ${err.message}`);',
    '            if (tab.relay === proc)',
    '                tab.relay = null;',
    '        });',
    '        proc.on(\'close\', (code) => {',
    '            this.sendLog(tabId, `Joiner exited with code ${code}`);',
    '        });',
    '        this.attachProcessOutput(proc, tabId);',
    '        this.sendLog(tabId, `Joiner ready. Local SOCKS: 127.0.0.1:${socksPort || 1080}`);',
    '    }',
    '    async startHeadless(tabId, platform, args) {',
]);

patch('dist/main/headless-launcher.js', [
    '        const tab = await this.host.getOrCreateTab(tabId);',
    '        tab.platform = platform;',
], [
    '        const tab = await this.host.getOrCreateTab(tabId);',
    '        tab.platform = platform;',
    '        tab.joiner = false;',
]);

patch('dist/main/tab-manager.js', [
    '    startHeadless(tabId, platform, args) {',
    '        const tab = this.tabs.get(tabId);',
    '        if (tab)',
    '            tab.restartCount = 0;',
    '        return this.launcher.startHeadless(tabId, platform, args);',
    '    }',
], [
    '    startHeadless(tabId, platform, args) {',
    '        const tab = this.tabs.get(tabId);',
    '        if (tab)',
    '            tab.restartCount = 0;',
    '        return this.launcher.startHeadless(tabId, platform, args);',
    '    }',
    '    startJoiner(tabId, platform, link, socksPort) {',
    '        return this.launcher.startJoiner(tabId, platform, link, socksPort);',
    '    }',
]);

patch('dist/main/tab-manager.js', [
    "        const isDion = url.includes('dion.vc');",
    "        const isTelemost = url.includes('telemost.yandex');",
], [
    "        const isDion = url.includes('dion.vc');",
    "        const isTelemost = url.includes('telemost.yandex');",
    '        if (tab.joiner) {',
    '            tab.platform = isTelemost ? types_1.Platform.Telemost : types_1.Platform.VK;',
    "            const hookFile = isTelemost ? 'video-telemost.js' : 'video-vk.js';",
    "            const hook = await fs.readFile(path.join(this.hooksDir, hookFile), 'utf8');",
    '            return constants_1.LOG_CAPTURE_SNIPPET + `window.PION_PORT=${tab.pionPort};window.IS_CREATOR=false;` + hook;',
    '        }',
]);

patch('dist/main/ipc.js', [
    "    electron_1.ipcMain.handle('test-bot', async (_e, settings) => {",
], [
    "    electron_1.ipcMain.handle('start-joiner', async (_e, tabId, platform, link, socksPort) => {",
    '        await tabManager.startJoiner(tabId, platform, link, socksPort);',
    '    });',
    "    electron_1.ipcMain.handle('test-bot', async (_e, settings) => {",
]);

patch('dist/preload/index.js', [
    '    setSecret(key, value) {',
    "        return electron_1.ipcRenderer.invoke('secret-set', key, value);",
    '    },',
], [
    '    setSecret(key, value) {',
    "        return electron_1.ipcRenderer.invoke('secret-set', key, value);",
    '    },',
    '    startJoiner(tabId, platform, link, socksPort) {',
    "        return electron_1.ipcRenderer.invoke('start-joiner', tabId, platform, link, socksPort);",
    '    },',
]);

patch('dist/renderer/dom.js', [
    '    window.bridge.setTunnelMode(tm.activeTabId, activeTab.mode, activeTab.platform);',
], [
    '    if (!activeTab.joiner)',
    '        window.bridge.setTunnelMode(tm.activeTabId, activeTab.mode, activeTab.platform);',
]);

patch('dist/renderer/dom.js', [
    "        const isVK = activeTab.platform === types_1.Platform.VK && activeTab.url.includes('vk.ru');",
], [
    "        const isVK = !activeTab.joiner && activeTab.platform === types_1.Platform.VK && activeTab.url.includes('vk.ru');",
]);

patch('dist/renderer/tab-manager.js', [
    '        tab.headless = true;',
    '        tab.headlessStarted = false;',
], [
    '        tab.headless = true;',
    '        tab.joiner = false;',
    '        tab.headlessStarted = false;',
]);

patch('dist/renderer/index.js', [
    'function bindKeyboardShortcuts() {',
], [
    'window.__startJoiner = async (platform, link, socksPort) => {',
    '    const clean = String(link || \'\').trim();',
    '    if (!clean)',
    '        return false;',
    '    tm.createTab();',
    '    const tab = tm.getActiveTab();',
    '    if (!tab)',
    '        return false;',
    '    tab.joiner = true;',
    '    tab.headless = false;',
    '    tab.headlessStarted = false;',
    "    tab.platform = platform === 'vk' ? types_1.Platform.VK : types_1.Platform.Telemost;",
    '    tab.mode = types_1.TunnelMode.PionVideo;',
    "    tab.name = platform === 'vk' ? 'Client · VK' : 'Client · Telemost';",
    '    tab.relayLogs = \'\';',
    '    tab.callInfo = undefined;',
    '    await window.bridge.startJoiner(tm.activeTabId, platform, clean, Number(socksPort) || 1080);',
    '    (0, dom_1.loadURL)(tm, clean);',
    '    return true;',
    '};',
    'function bindKeyboardShortcuts() {',
]);

// ---------------------------------------------------------------- startup options
patch('dist/main/window.js', [
    "    win.once('ready-to-show', () => win.show());",
], [
    "    win.once('ready-to-show', () => {",
    "        if (!process.argv.includes('--autostart') || !electron_1.app.hasTray)",
    '            win.show();',
    '    });',
]);

patch('dist/main/ipc.js', [
    "    electron_1.ipcMain.handle('start-joiner', async (_e, tabId, platform, link, socksPort) => {",
], [
    "    electron_1.ipcMain.handle('set-auto-launch', (_e, enabled) => {",
    '        const exePath = process.execPath;',
    '        try {',
    "            electron_1.app.setLoginItemSettings({ openAtLogin: !!enabled, path: exePath, args: ['--autostart'] });",
    '        }',
    '        catch (err) {',
    '            return { ok: false, error: String(err?.message || err) };',
    '        }',
    "        const actual = electron_1.app.getLoginItemSettings({ path: exePath, args: ['--autostart'] });",
    '        return { ok: true, openAtLogin: !!actual.openAtLogin };',
    '    });',
    "    electron_1.ipcMain.handle('start-joiner', async (_e, tabId, platform, link, socksPort) => {",
]);

patch('dist/preload/index.js', [
    '    startJoiner(tabId, platform, link, socksPort) {',
    "        return electron_1.ipcRenderer.invoke('start-joiner', tabId, platform, link, socksPort);",
    '    },',
], [
    '    startJoiner(tabId, platform, link, socksPort) {',
    "        return electron_1.ipcRenderer.invoke('start-joiner', tabId, platform, link, socksPort);",
    '    },',
    '    setAutoLaunch(enabled) {',
    "        return electron_1.ipcRenderer.invoke('set-auto-launch', enabled);",
    '    },',
]);

patch('dist/renderer/tab-manager.js', [
    "        this.debugLogging = localStorage.getItem('debugLogging') === 'true';",
], [
    "        this.debugLogging = localStorage.getItem('debugLogging') === 'true';",
    "        this.autoLaunch = localStorage.getItem('autoLaunch') === 'true';",
    "        this.autoConnectLast = localStorage.getItem('autoConnectLast') === 'true';",
]);

patch('dist/renderer/tab-manager.js', [
    '    saveDebugLogging() {',
    "        localStorage.setItem('debugLogging', String(this.debugLogging));",
    '        window.bridge.setDebugLogging(this.debugLogging);',
    '    }',
], [
    '    saveDebugLogging() {',
    "        localStorage.setItem('debugLogging', String(this.debugLogging));",
    '        window.bridge.setDebugLogging(this.debugLogging);',
    '    }',
    '    saveAutoLaunch() {',
    "        localStorage.setItem('autoLaunch', String(this.autoLaunch));",
    '        window.bridge.setAutoLaunch(this.autoLaunch);',
    '    }',
    '    saveAutoConnectLast() {',
    "        localStorage.setItem('autoConnectLast', String(this.autoConnectLast));",
    '    }',
]);

patch('dist/renderer/index.js', [
    'const savedCalls = new saved_calls_1.SavedCallsView((call) => tm.startSavedCall(call));',
], [
    'const savedCalls = new saved_calls_1.SavedCallsView((call) => {',
    "    try { localStorage.setItem('lastFavorite', JSON.stringify({ platform: call.platform, target: call.target })); } catch { }",
    '    tm.startSavedCall(call);',
    '});',
]);

patch('dist/renderer/index.js', [
    '    else {',
    '        savedCalls.add(tab.platform, joinLink, tm.getTabLabel(tab));',
    '    }',
], [
    '    else {',
    '        savedCalls.add(tab.platform, joinLink, tm.getTabLabel(tab));',
    "        try { localStorage.setItem('lastFavorite', JSON.stringify({ platform: tab.platform, target: joinLink })); } catch { }",
    '    }',
]);

patch('dist/renderer/index.js', [
    "    document.getElementById('botTestStatus').className = 'test-status';",
], [
    "    document.getElementById('botTestStatus').className = 'test-status';",
    "    document.getElementById('autoLaunch').checked = tm.autoLaunch === true;",
    "    document.getElementById('autoConnectLast').checked = tm.autoConnectLast === true;",
]);

patch('dist/renderer/index.js', [
    '        tm.allowLoopbackDst = document.getElementById(\'allowLoopbackDst\').checked;',
    '        tm.saveAllowLoopbackDst();',
    '        closeSettings();',
], [
    '        tm.allowLoopbackDst = document.getElementById(\'allowLoopbackDst\').checked;',
    '        tm.saveAllowLoopbackDst();',
    '        tm.autoLaunch = document.getElementById(\'autoLaunch\').checked;',
    '        tm.saveAutoLaunch();',
    '        tm.autoConnectLast = document.getElementById(\'autoConnectLast\').checked;',
    '        tm.saveAutoConnectLast();',
    '        closeSettings();',
]);

patch('dist/renderer/index.js', [
    'async function loadSecretsAndStart() {',
], [
    'function maybeAutoConnect() {',
    '    if (!tm.autoConnectLast)',
    '        return;',
    '    let calls = [];',
    '    try {',
    '        const parsed = JSON.parse(localStorage.getItem(\'savedCalls\') || \'[]\');',
    '        calls = Array.isArray(parsed) ? parsed : [];',
    '    }',
    '    catch { return; }',
    '    if (calls.length === 0)',
    '        return;',
    '    let fav = null;',
    '    try { fav = JSON.parse(localStorage.getItem(\'lastFavorite\') || \'null\'); } catch { }',
    '    let call = null;',
    '    if (fav && fav.target)',
    '        call = calls.find((entry) => entry.target === fav.target) || null;',
    '    if (!call)',
    '        call = calls.slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];',
    '    if (!call)',
    '        return;',
    '    try { tm.startSavedCall(call); }',
    '    catch (err) { console.error(\'auto-connect failed\', err); }',
    '}',
    'async function loadSecretsAndStart() {',
]);

patch('dist/renderer/index.js', [
    '    (0, dom_1.startHookLogPoller)(tm);',
    '    loadSecretsAndStart();',
    '    (0, dom_1.renderBotButton)(tm);',
], [
    '    (0, dom_1.startHookLogPoller)(tm);',
    '    loadSecretsAndStart();',
    '    window.bridge.setAutoLaunch(tm.autoLaunch);',
    '    setTimeout(maybeAutoConnect, 900);',
    '    (0, dom_1.renderBotButton)(tm);',
]);

// ---------------------------------------------------------------- i18n (en/ru)
patch('dist/renderer/dom.js', [
    '"use strict";',
], [
    '"use strict";',
    "const __tr = (s, v) => (typeof window !== 'undefined' && typeof window.__t === 'function' ? window.__t(s, v) : s);",
]);

patch('dist/renderer/dom.js', [
    "    html += '<div class=\"tab-add\" data-action=\"add-tab\" title=\"New tab\">+</div>';",
], [
    "    html += '<div class=\"tab-add\" data-action=\"add-tab\" title=\"' + __tr('New tab') + '\">+</div>';",
]);

patch('dist/renderer/dom.js', [
    "                targetLabel.textContent = 'Paste a room id or stream.wb.ru/room/<id> link.';",
    "                targetInput.placeholder = 'https://stream.wb.ru/room/<id>';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Dion) {',
    "                targetLabel.textContent = 'Paste a room id or dion.vc event link.';",
    "                targetInput.placeholder = 'abc-def-ghi';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Bitrix) {',
    "                targetLabel.textContent = 'Paste a portal /video/ link, or leave empty to create a new room.';",
    "                targetInput.placeholder = 'https://your-portal.bitrix24.ru/video/CODE';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Blink) {',
    "                targetLabel.textContent = 'Paste a chat id, blink:// link or group invite link.';",
    "                targetInput.placeholder = 'https://blinkmap.com/join/<key>';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Telemost) {',
    "                targetLabel.textContent = 'Paste a Telemost conference link.';",
    "                targetInput.placeholder = 'https://telemost.yandex.ru/j/...';",
    '            }',
    '            else {',
    "                targetLabel.textContent = 'Paste a VK call link.';",
    "                targetInput.placeholder = 'https://vk.ru/call/join/...';",
    '            }',
], [
    "                targetLabel.textContent = __tr('Paste a room id or stream.wb.ru/room/<id> link.');",
    "                targetInput.placeholder = 'https://stream.wb.ru/room/<id>';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Dion) {',
    "                targetLabel.textContent = __tr('Paste a room id or dion.vc event link.');",
    "                targetInput.placeholder = 'abc-def-ghi';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Bitrix) {',
    "                targetLabel.textContent = __tr('Paste a portal /video/ link, or leave empty to create a new room.');",
    "                targetInput.placeholder = 'https://your-portal.bitrix24.ru/video/CODE';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Blink) {',
    "                targetLabel.textContent = __tr('Paste a chat id, blink:// link or group invite link.');",
    "                targetInput.placeholder = 'https://blinkmap.com/join/<key>';",
    '            }',
    '            else if (activeTab.platform === types_1.Platform.Telemost) {',
    "                targetLabel.textContent = __tr('Paste a Telemost conference link.');",
    "                targetInput.placeholder = 'https://telemost.yandex.ru/j/...';",
    '            }',
    '            else {',
    "                targetLabel.textContent = __tr('Paste a VK call link.');",
    "                targetInput.placeholder = 'https://vk.ru/call/join/...';",
    '            }',
]);

patch('dist/renderer/dom.js', [
    "            statusEl.textContent = activeTab.headlessStatus || 'Starting...';",
], [
    "            statusEl.textContent = __tr(activeTab.headlessStatus || 'Starting...');",
]);

patch('dist/renderer/dom.js', [
    '            renderHeadlessQr(activeTab.loginLink, `Scan with the ${title} app`);',
], [
    "            renderHeadlessQr(activeTab.loginLink, __tr('Scan with the {app} app', { app: title }));",
]);

patch('dist/renderer/dom.js', [
    "            renderHeadlessQr(callInfo.joinLink || '', 'Scan in the Android app');",
], [
    "            renderHeadlessQr(callInfo.joinLink || '', __tr('Scan in the Android app'));",
]);

patch('dist/renderer/dom.js', [
    "    btn.textContent = tm.botRunning ? 'Bot: On' : 'Bot: Off';",
], [
    "    btn.textContent = __tr(tm.botRunning ? 'Bot: On' : 'Bot: Off');",
]);

patch('dist/renderer/dom.js', [
    "    navigator.clipboard.writeText(text).then(() => showToast('Copied')).catch(() => showToast('Copy failed'));",
], [
    "    navigator.clipboard.writeText(text).then(() => showToast(__tr('Copied'))).catch(() => showToast(__tr('Copy failed')));",
]);

patch('dist/renderer/dom.js', [
    "        idle: ['Not started', 'idle'],",
    "        starting: ['Starting...', 'pending'],",
    "        waiting: ['Waiting for joiner', 'pending'],",
    "        connected: ['Tunnel connected', 'ok'],",
    "        lost: ['Tunnel lost', 'bad'],",
], [
    "        idle: [__tr('Not started'), 'idle'],",
    "        starting: [__tr('Starting...'), 'pending'],",
    "        waiting: [__tr('Waiting for joiner'), 'pending'],",
    "        connected: [__tr('Tunnel connected'), 'ok'],",
    "        lost: [__tr('Tunnel lost'), 'bad'],",
]);

// renderer/tab-manager.js
patch('dist/renderer/tab-manager.js', [
    '"use strict";',
], [
    '"use strict";',
    "const __tr = (s, v) => (typeof window !== 'undefined' && typeof window.__t === 'function' ? window.__t(s, v) : s);",
]);

patch('dist/renderer/tab-manager.js', [
    '            if (tab.url.includes(\'vk.ru\'))',
    "                return 'VK (legacy)';",
    '            if (tab.url.includes(\'telemost\'))',
    "                return 'Telemost (legacy)';",
    '            if (tab.url.includes(\'dion.vc\'))',
    "                return 'DION';",
    '        }',
    "        return 'New';",
], [
    '            if (tab.url.includes(\'vk.ru\'))',
    "                return __tr('VK (legacy)');",
    '            if (tab.url.includes(\'telemost\'))',
    "                return __tr('Telemost (legacy)');",
    '            if (tab.url.includes(\'dion.vc\'))',
    "                return 'DION';",
    '        }',
    "        return __tr('New');",
]);

patch('dist/renderer/tab-manager.js', [
    "                const reply = tab.joinedByLink ? 'Joined successfully' : tab.callInfo.joinLink;",
], [
    "                const reply = tab.joinedByLink ? __tr('Joined successfully') : tab.callInfo.joinLink;",
]);

patch('dist/renderer/tab-manager.js', [
    '        if (this.botRunning) {',
    '            window.bridge.startBot(this.botSettings);',
    '        }',
], [
    '        if (this.botRunning) {',
    "            window.bridge.startBot(Object.assign({}, this.botSettings, { lang: window.__lang ? window.__lang() : 'en' }));",
    '        }',
]);

patch('dist/renderer/tab-manager.js', [
    '            this.botRunning = true;',
    '            window.bridge.startBot(this.botSettings);',
], [
    '            this.botRunning = true;',
    "            window.bridge.startBot(Object.assign({}, this.botSettings, { lang: window.__lang ? window.__lang() : 'en' }));",
]);

// renderer/index.js
patch('dist/renderer/index.js', [
    '"use strict";',
], [
    '"use strict";',
    "const __tr = (s, v) => (typeof window !== 'undefined' && typeof window.__t === 'function' ? window.__t(s, v) : s);",
]);

patch('dist/renderer/index.js', [
    "            (0, dom_1.showError)('Bot needs a community token, a group id and at least one admin user id (or Allow any user).');",
], [
    "            (0, dom_1.showError)(__tr('Bot needs a community token, a group id and at least one admin user id (or Allow any user).'));",
]);

patch('dist/renderer/index.js', [
    '    window.bridge.setAutoLaunch(tm.autoLaunch);',
    '    setTimeout(maybeAutoConnect, 900);',
    '    (0, dom_1.renderBotButton)(tm);',
    '}',
], [
    '    window.bridge.setAutoLaunch(tm.autoLaunch);',
    '    setTimeout(maybeAutoConnect, 900);',
    '    (0, dom_1.renderBotButton)(tm);',
    "    window.addEventListener('langchange', () => {",
    '        (0, dom_1.renderTabs)(tm);',
    '        (0, dom_1.renderContent)(tm);',
    '        (0, dom_1.renderBotButton)(tm);',
    '        renderSaveStars();',
    '        savedCalls.render();',
    '    });',
    '}',
]);

// renderer/saved-calls.js
patch('dist/renderer/saved-calls.js', [
    '"use strict";',
], [
    '"use strict";',
    "const __tr = (s, v) => (typeof window !== 'undefined' && typeof window.__t === 'function' ? window.__t(s, v) : s);",
]);

patch('dist/renderer/saved-calls.js', [
    '                `<button class="saved-call-join" data-action="join-saved">Join</button>` +',
    '                `<span class="saved-call-remove" data-action="remove-saved" title="Forget this call">&#x2715;</span>` +',
], [
    '                `<button class="saved-call-join" data-action="join-saved">${__tr(\'Join\')}</button>` +',
    '                `<span class="saved-call-remove" data-action="remove-saved" title="${__tr(\'Forget this call\')}">&#x2715;</span>` +',
]);

patch('dist/renderer/index.js', [
    "            showHeadlessJoinError('Enter a room or link to join.');",
], [
    "            showHeadlessJoinError(__tr('Enter a room or link to join.'));",
]);

// ---------------------------------------------------------------- UI logic polish
// Window bounds are remembered across launches.
patch('dist/main/window.js', [
    '    const win = new electron_1.BrowserWindow({',
], [
    "    const stateFile = path.join(electron_1.app.getPath('userData'), 'window-state.json');",
    '    let winState = null;',
    '    try {',
    "        const parsed = JSON.parse(require('fs').readFileSync(stateFile, 'utf8'));",
    '        if (parsed && Number.isFinite(parsed.width) && Number.isFinite(parsed.height) && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {',
    '            const visible = electron_1.screen.getAllDisplays().some((d) => {',
    '                const b = d.workArea;',
    '                return parsed.x < b.x + b.width - 80 && parsed.x + parsed.width > b.x + 80 && parsed.y >= b.y - 20 && parsed.y < b.y + b.height - 80;',
    '            });',
    '            if (visible)',
    '                winState = parsed;',
    '        }',
    '    }',
    '    catch { }',
    '    const win = new electron_1.BrowserWindow({',
]);

patch('dist/main/window.js', [
    '        width: constants_1.WINDOW_WIDTH,',
    '        height: constants_1.WINDOW_HEIGHT,',
], [
    '        width: winState ? Math.max(1024, winState.width) : constants_1.WINDOW_WIDTH,',
    '        height: winState ? Math.max(680, winState.height) : constants_1.WINDOW_HEIGHT,',
    '        ...(winState ? { x: winState.x, y: winState.y } : {}),',
]);

patch('dist/main/window.js', [
    "    win.on('closed', () => {",
    '        tabManager.mainWindow = null;',
    '    });',
], [
    "    win.on('closed', () => {",
    '        tabManager.mainWindow = null;',
    '    });',
    '    let stateTimer = null;',
    '    const saveWindowState = () => {',
    '        if (win.isDestroyed() || win.isMinimized())',
    '            return;',
    '        try {',
    '            const b = win.getNormalBounds();',
    "            require('fs').writeFileSync(stateFile, JSON.stringify({ x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() }));",
    '        }',
    '        catch { }',
    '    };',
    '    const queueWindowState = () => {',
    '        clearTimeout(stateTimer);',
    '        stateTimer = setTimeout(saveWindowState, 350);',
    '    };',
    "    win.on('resize', queueWindowState);",
    "    win.on('move', queueWindowState);",
    "    win.on('maximize', queueWindowState);",
    "    win.on('unmaximize', queueWindowState);",
    "    win.on('closed', saveWindowState);",
    '    if (winState && winState.maximized)',
    '        win.maximize();',
]);

// Ctrl+Tab / Ctrl+Shift+Tab cycle tabs, Ctrl+1..9 jump to a tab.
patch('dist/renderer/index.js', [
    'function bindKeyboardShortcuts() {',
    '    document.addEventListener(\'keydown\', (event) => {',
    '        if (!event.ctrlKey || event.altKey)',
    '            return;',
    "        if (event.key === 't' || event.key === 'T') {",
    '            event.preventDefault();',
    '            tm.createTab();',
    '        }',
    "        if (event.key === 'w' || event.key === 'W') {",
    '            event.preventDefault();',
    '            if (tm.activeTabId)',
    '                tm.closeTab(tm.activeTabId);',
    '        }',
    '    });',
    '}',
], [
    'function bindKeyboardShortcuts() {',
    '    document.addEventListener(\'keydown\', (event) => {',
    '        if (!event.ctrlKey || event.altKey)',
    '            return;',
    "        if (event.key === 'Tab') {",
    '            event.preventDefault();',
    '            const ids = Object.keys(tm.tabs);',
    '            if (ids.length < 2)',
    '                return;',
    '            const idx = ids.indexOf(tm.activeTabId);',
    '            const next = ids[(idx + (event.shiftKey ? ids.length - 1 : 1)) % ids.length];',
    '            tm.selectTab(next);',
    '            return;',
    '        }',
    "        if (event.key >= '1' && event.key <= '9') {",
    '            const target = Object.keys(tm.tabs)[Number(event.key) - 1];',
    '            if (target) {',
    '                event.preventDefault();',
    '                tm.selectTab(target);',
    '            }',
    '            return;',
    '        }',
    "        if (event.key === 't' || event.key === 'T') {",
    '            event.preventDefault();',
    '            tm.createTab();',
    '        }',
    "        if (event.key === 'w' || event.key === 'W') {",
    '            event.preventDefault();',
    '            if (tm.activeTabId)',
    '                tm.closeTab(tm.activeTabId);',
    '        }',
    '    });',
    '}',
]);

// Opening a saved room that is already open selects the existing tab.
patch('dist/renderer/tab-manager.js', [
    '    startSavedCall(call) {',
    '        this.createTab();',
], [
    '    startSavedCall(call) {',
    '        const existing = Object.keys(this.tabs).find((id) => {',
    '            const tab = this.tabs[id];',
    '            return tab && (tab.callInfo?.joinLink === call.target || tab.headlessStartTarget === call.target || tab.url === call.target);',
    '        });',
    '        if (existing) {',
    '            this.selectTab(existing);',
    '            return;',
    '        }',
    '        this.createTab();',
]);

patch('dist/renderer/dom.js', [
    '        if (!activeTab.headlessStarted) {',
    "            startEl.classList.add('visible');",
    "            statusEl.style.display = 'none';",
], [
    '        if (!activeTab.headlessStarted) {',
    "            startEl.classList.add('visible');",
    "            statusEl.style.display = 'none';",
    '            renderTunnelBadge(activeTab);',
]);

// QR code: dark plate matching the window with light modules.
patch('dist/main/ipc.js', [
    "            return await QRCode.toDataURL(text, {",
    "                errorCorrectionLevel: 'M',",
    '                margin: 1,',
    '                scale: 6,',
    '            });',
], [
    "            return await QRCode.toDataURL(text, {",
    "                errorCorrectionLevel: 'M',",
    '                margin: 1,',
    '                scale: 6,',
    "                color: { dark: '#e7ebeb', light: '#0b0e0f' },",
    '            });',
]);

// ---------------------------------------------------------------- home button + home launcher
patch('dist/renderer/dom.js', [
    '    if (!tm.activeTabId || !tm.tabs[tm.activeTabId]) {',
    "        welcome.style.display = 'flex';",
    "        toolbar.style.display = 'none';",
    "        logsPanel.style.display = 'none';",
    '        return;',
    '    }',
], [
    '    if (!tm.activeTabId || !tm.tabs[tm.activeTabId]) {',
    '        const hasTabs = Object.keys(tm.tabs).length > 0;',
    "        welcome.style.display = hasTabs ? 'none' : 'flex';",
    "        toolbar.style.display = hasTabs ? 'flex' : 'none';",
    "        logsPanel.style.display = 'none';",
    "        const headlessEl = document.getElementById('headlessInfo');",
    '        if (headlessEl)',
    "            headlessEl.style.display = 'none';",
    '        return;',
    '    }',
]);

patch('dist/renderer/index.js', [
    'function bindToolbarEvents() {',
    "    document.getElementById('btnVk').addEventListener('click', () => (0, dom_1.loadURL)(tm, constants_1.VK_IM_URL));",
    "    document.getElementById('btnTelemost').addEventListener('click', () => (0, dom_1.loadURL)(tm, constants_1.TELEMOST_URL));",
    "    document.getElementById('btnHeadlessVK').addEventListener('click', () => tm.switchToHeadless(types_1.Platform.VK));",
    "    document.getElementById('btnHeadlessTM').addEventListener('click', () => tm.switchToHeadless(types_1.Platform.Telemost));",
    "    document.getElementById('btnHeadlessWB').addEventListener('click', () => tm.switchToHeadless(types_1.Platform.WBStream));",
    "    document.getElementById('btnHeadlessDion').addEventListener('click', () => tm.switchToHeadless(types_1.Platform.Dion));",
    "    document.getElementById('btnHeadlessBitrix').addEventListener('click', () => tm.switchToHeadless(types_1.Platform.Bitrix));",
    "    document.getElementById('btnHeadlessBlink').addEventListener('click', () => tm.switchToHeadless(types_1.Platform.Blink));",
], [
    'function bindToolbarEvents() {',
    '    const ensureTab = () => {',
    '        if (!tm.activeTabId)',
    '            tm.createTab();',
    '    };',
    "    document.getElementById('btnVk').addEventListener('click', () => { ensureTab(); (0, dom_1.loadURL)(tm, constants_1.VK_IM_URL); });",
    "    document.getElementById('btnTelemost').addEventListener('click', () => { ensureTab(); (0, dom_1.loadURL)(tm, constants_1.TELEMOST_URL); });",
    "    document.getElementById('btnHeadlessVK').addEventListener('click', () => { ensureTab(); tm.switchToHeadless(types_1.Platform.VK); });",
    "    document.getElementById('btnHeadlessTM').addEventListener('click', () => { ensureTab(); tm.switchToHeadless(types_1.Platform.Telemost); });",
    "    document.getElementById('btnHeadlessWB').addEventListener('click', () => { ensureTab(); tm.switchToHeadless(types_1.Platform.WBStream); });",
    "    document.getElementById('btnHeadlessDion').addEventListener('click', () => { ensureTab(); tm.switchToHeadless(types_1.Platform.Dion); });",
    "    document.getElementById('btnHeadlessBitrix').addEventListener('click', () => { ensureTab(); tm.switchToHeadless(types_1.Platform.Bitrix); });",
    "    document.getElementById('btnHeadlessBlink').addEventListener('click', () => { ensureTab(); tm.switchToHeadless(types_1.Platform.Blink); });",
]);

patch('dist/renderer/index.js', [
    'window.__startJoiner = async (platform, link, socksPort) => {',
], [
    'window.__goHome = () => {',
    '    try { savedCalls.hide(); } catch { }',
    "    document.querySelectorAll('.popup-overlay.visible').forEach((el) => el.classList.remove('visible'));",
    '    if (tm.activeTabId) {',
    '        tm.saveCurrentTabLogs();',
    '        tm.activeTabId = null;',
    '    }',
    '    tm.onRender();',
    '    return true;',
    '};',
    'window.__startJoiner = async (platform, link, socksPort) => {',
]);

console.log('all patches applied');
