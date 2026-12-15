// Verifies the Electron 45 console-message handler does not throw when a guest
// logs [CALL_STATUS]; the main process must stay alive.
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);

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
        await wv.executeJavaScript("console.log('[CALL_STATUS] probe-tab:active'); 1");
        await new Promise((r) => setTimeout(r, 400));
        wv.remove();
        return 'logged';
    })()`;
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    console.log('console-message probe:', JSON.stringify(res.result?.result?.value ?? res.result?.exceptionDetails?.text ?? null));
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
