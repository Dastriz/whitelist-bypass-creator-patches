// Client-mode probe: opens the popup, starts a Telemost joiner with a dummy
// link, checks that the relay process is spawned and the webview is attached.
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);
const LINK = process.env.JOINER_LINK || 'https://telemost.yandex.ru/j/00000000000000';
const SOCKS = process.env.JOINER_PORT || '1085';

function getJson(p) {
    return new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: PORT, path: p }, (res) => {
            let data = '';
            res.on('data', (c) => (data += c));
            res.on('end', () => {
                try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
            });
        }).on('error', reject);
    });
}

async function main() {
    let targets = [];
    for (let i = 0; i < 40; i++) {
        try {
            targets = await getJson('/json/list');
            if (targets.length) break;
        }
        catch { }
        await new Promise((r) => setTimeout(r, 250));
    }
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    const pending = new Map();
    let id = 0;
    const errors = [];
    const send = (method, params = {}) => new Promise((resolve) => {
        const msgId = ++id;
        pending.set(msgId, resolve);
        ws.send(JSON.stringify({ id: msgId, method, params }));
    });
    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && pending.has(msg.id)) {
            pending.get(msg.id)(msg);
            pending.delete(msg.id);
        }
        if (msg.method === 'Runtime.exceptionThrown')
            errors.push(msg.params.exceptionDetails.text + ': ' + (msg.params.exceptionDetails.exception?.description || ''));
    };
    await new Promise((r) => (ws.onopen = r));
    await send('Runtime.enable');
    const evaluate = async (expression, awaitPromise = false) => {
        const res = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
        if (res.result?.exceptionDetails)
            return { error: res.result.exceptionDetails.text + ' ' + (res.result.exceptionDetails.exception?.description || '') };
        return res.result?.result?.value;
    };

    console.log('popup:', JSON.stringify(await evaluate(`(() => {
        document.getElementById('btnJoiner').click();
        const popup = document.getElementById('joinerPopup');
        return {
            open: popup.classList.contains('visible'),
            platform: document.getElementById('joinerPlatform').value,
            port: document.getElementById('joinerSocksPort').value,
            hasStart: typeof window.__startJoiner
        };
    })()`)));

    console.log('validation:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('btnJoinerStart').click();
        await new Promise(r => setTimeout(r, 100));
        return document.getElementById('joinerStatus').textContent;
    })()`, true)));

    console.log('start:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('joinerPlatform').value = 'telemost';
        document.getElementById('joinerLink').value = ${JSON.stringify(LINK)};
        document.getElementById('joinerSocksPort').value = ${JSON.stringify(SOCKS)};
        document.getElementById('btnJoinerStart').click();
        await new Promise(r => setTimeout(r, 7000));
        const wv = document.querySelector('#content webview');
        return {
            popupOpen: document.getElementById('joinerPopup').classList.contains('visible'),
            tabs: document.querySelectorAll('[data-tab-id]').length,
            activeTab: document.querySelector('.tab.active .tab-label')?.textContent,
            webview: !!wv,
            webviewUrl: wv ? wv.getURL() : '',
            joinerFlag: !!(window.__startJoiner),
            modeSelect: getComputedStyle(document.getElementById('modeSelect')).display,
            relayLog: (document.getElementById('relayLog')?.textContent || '').split('\\n').slice(0, 12).join('\\n')
        };
    })()`, true)));

    await new Promise((r) => setTimeout(r, 500));
    console.log('runtime errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
