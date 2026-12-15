// Startup settings probe: auto-launch toggle and auto-connect to last favorite.
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);
const mode = process.argv[2] || 'settings';

function getJson(p) {
    return new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: PORT, path: p }, (res) => {
            let data = '';
            res.on('data', (c) => (data += c));
            res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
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
    };
    await new Promise((r) => (ws.onopen = r));
    const evaluate = async (expression, awaitPromise = false) => {
        const res = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
        if (res.result?.exceptionDetails)
            return { error: res.result.exceptionDetails.text + ' ' + (res.result.exceptionDetails.exception?.description || '') };
        return res.result?.result?.value;
    };

    if (mode === 'settings') {
        console.log('enable:', JSON.stringify(await evaluate(`(async () => {
            document.getElementById('btnSettings').click();
            await new Promise(r => setTimeout(r, 120));
            document.getElementById('autoLaunch').checked = true;
            document.getElementById('autoConnectLast').checked = true;
            document.getElementById('btnSettingsSave').click();
            await new Promise(r => setTimeout(r, 600));
            const launch = await window.bridge.setAutoLaunch(true);
            return {
                autoLaunch: localStorage.getItem('autoLaunch'),
                autoConnectLast: localStorage.getItem('autoConnectLast'),
                launch
            };
        })()`, true)));
        console.log('disable:', JSON.stringify(await evaluate(`(async () => {
            document.getElementById('btnSettings').click();
            await new Promise(r => setTimeout(r, 120));
            document.getElementById('autoLaunch').checked = false;
            document.getElementById('autoConnectLast').checked = false;
            document.getElementById('btnSettingsSave').click();
            await new Promise(r => setTimeout(r, 600));
            const launch = await window.bridge.setAutoLaunch(false);
            return {
                autoLaunch: localStorage.getItem('autoLaunch'),
                autoConnectLast: localStorage.getItem('autoConnectLast'),
                launch
            };
        })()`, true)));
    }
    else if (mode === 'seed') {
        console.log('seed:', JSON.stringify(await evaluate(`(() => {
            const call = {
                platform: 'telemost',
                target: 'https://telemost.yandex.ru/j/00000000000000',
                name: 'Telemost',
                savedAt: Date.now()
            };
            localStorage.setItem('savedCalls', JSON.stringify([call]));
            localStorage.setItem('lastFavorite', JSON.stringify({ platform: 'telemost', target: call.target }));
            localStorage.setItem('autoConnectLast', 'true');
            return { savedCalls: localStorage.getItem('savedCalls'), autoConnectLast: localStorage.getItem('autoConnectLast') };
        })()`)));
        await new Promise((r) => setTimeout(r, 300));
        await send('Browser.close');
        await new Promise((r) => setTimeout(r, 2500));
    }
    else {
        console.log('check:', JSON.stringify(await evaluate(`(async () => {
            await new Promise(r => setTimeout(r, 400));
            const wv = document.querySelector('#content webview');
            return {
                tabs: document.querySelectorAll('[data-tab-id]').length,
                activeTab: document.querySelector('.tab.active .tab-label')?.textContent || '',
                headlessTitle: document.getElementById('headlessTitle')?.textContent || '',
                headlessInfo: getComputedStyle(document.getElementById('headlessInfo')).display,
                webviewLogin: wv ? wv.getURL() : '',
                relayLog: (document.getElementById('relayLog')?.textContent || '').split('\\n').slice(0, 6).join('\\n')
            };
        })()`, true)));
    }
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
