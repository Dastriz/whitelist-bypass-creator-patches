// CDP probe #2: guest webview must have no Node and still accept executeJavaScript.
const http = require('http');

const PORT = 9333;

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
    await new Promise((resolve) => (ws.onopen = resolve));
    await send('Runtime.enable');

    const expression = `(async () => {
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
        const probe = await wv.executeJavaScript('({ requireType: typeof require, processType: typeof process, two: 1 + 1 })');
        wv.remove();
        return probe;
    })()`;

    const res = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
    });
    if (res.result?.exceptionDetails) {
        console.log('probe error:', res.result.exceptionDetails.text, res.result.exceptionDetails.exception?.description || '');
        process.exit(1);
    }
    console.log('guest probe:', JSON.stringify(res.result.result.value));
    const info = await send('Runtime.evaluate', {
        expression: '({ badge: !!document.getElementById("headlessBadge"), title: document.title, font: getComputedStyle(document.body).fontFamily })',
        returnByValue: true,
    });
    console.log('shell:', JSON.stringify(info.result.result.value));
    ws.close();
}

main().catch((err) => {
    console.error('probe failed', err);
    process.exit(1);
});
