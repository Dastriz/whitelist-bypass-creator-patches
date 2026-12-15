// CDP probe for the 0.5.4 shell: layout, ids, guest sandbox, console errors.
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);

function getJson(path) {
    return new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: PORT, path }, (res) => {
            let data = '';
            res.on('data', (c) => (data += c));
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                }
                catch (err) {
                    reject(err);
                }
            });
        }).on('error', reject);
    });
}

async function main() {
    let targets = [];
    for (let i = 0; i < 40; i++) {
        try {
            targets = await getJson('/json/list');
            if (targets.length)
                break;
        }
        catch { }
        await new Promise((r) => setTimeout(r, 250));
    }
    const page = targets.find((t) => t.type === 'page');
    if (!page) {
        console.log('no page target');
        process.exit(1);
    }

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
        if (msg.method === 'Runtime.exceptionThrown') {
            errors.push(msg.params.exceptionDetails.text + ': ' + (msg.params.exceptionDetails.exception?.description || ''));
        }
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
            errors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '));
        }
    };
    await new Promise((resolve) => (ws.onopen = resolve));
    await send('Runtime.enable');

    const evaluate = async (expression, awaitPromise = false) => {
        const res = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
        if (res.result?.exceptionDetails)
            return { error: res.result.exceptionDetails.text + ' ' + (res.result.exceptionDetails.exception?.description || '') };
        return res.result?.result?.value;
    };

    console.log('boot:', JSON.stringify(await evaluate(`({
        bridge: typeof window.bridge,
        testBot: typeof (window.bridge && window.bridge.testBot),
        welcome: getComputedStyle(document.getElementById('welcome')).display,
        font: getComputedStyle(document.body).fontFamily,
        rail: !!document.querySelector('.rail'),
        ua: 'Chrome/' + (navigator.userAgent.split('Chrome/')[1] || '').split(' ')[0],
        title: document.title
    })`)));

    console.log('new tab:', JSON.stringify(await evaluate(`(async () => {
        const add = document.querySelector('#tabBar [data-action="add-tab"]');
        add.click();
        await new Promise(r => setTimeout(r, 350));
        return {
            tabs: document.querySelectorAll('[data-tab-id]').length,
            toolbar: getComputedStyle(document.getElementById('toolbar')).display,
            platforms: document.querySelectorAll('.platform').length,
            welcome: getComputedStyle(document.getElementById('welcome')).display,
            active: !!document.querySelector('.tab.active')
        };
    })()`, true)));

    console.log('settings:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('btnSettings').click();
        await new Promise(r => setTimeout(r, 120));
        const popup = document.getElementById('settingsPopup');
        const fields = ['vkToken','vkGroupId','vkUserId','allowAllUsers','upstreamSocks','debugLogging'];
        return {
            open: popup.classList.contains('visible'),
            fields: fields.filter(id => !!document.getElementById(id)).length,
            allFields: fields.length,
            botTest: !!document.getElementById('btnBotTest')
        };
    })()`, true)));

    console.log('guest:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('settingsPopup').classList.remove('visible');
        const wv = document.createElement('webview');
        wv.setAttribute('src', 'about:blank');
        wv.setAttribute('partition', 'persist:creator');
        wv.style.width = '10px';
        wv.style.height = '10px';
        document.getElementById('content').appendChild(wv);
        await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('webview timeout')), 8000);
            wv.addEventListener('dom-ready', () => { clearTimeout(timer); resolve(); });
        });
        const probe = await wv.executeJavaScript('({ requireType: typeof require, processType: typeof process, math: 1 + 1 })');
        wv.remove();
        return probe;
    })()`, true)));

    await new Promise((r) => setTimeout(r, 600));
    console.log('runtime errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
}

main().catch((err) => {
    console.error('probe failed', err);
    process.exit(1);
});
