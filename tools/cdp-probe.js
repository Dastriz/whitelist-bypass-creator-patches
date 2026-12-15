// CDP probe: verify the patched renderer booted and the new UI hooks exist.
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
        console.log('no page target', JSON.stringify(targets, null, 2));
        process.exit(1);
    }
    console.log('page:', page.url, '|', page.title);
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    const pending = new Map();
    let id = 0;
    const send = (method, params = {}) => new Promise((resolve) => {
        const msgId = ++id;
        pending.set(msgId, resolve);
        ws.send(JSON.stringify({ id: msgId, method, params }));
    });
    const errors = [];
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
    const evals = [
        ['title', 'document.title'],
        ['badge', '!!document.getElementById("headlessBadge")'],
        ['toastFn', 'typeof document.getElementById("headlessBadge") !== "undefined"'],
        ['bridge', 'typeof window.bridge'],
        ['tabs', 'document.querySelectorAll("[data-tab-id]").length'],
        ['addButton', '!!document.querySelector("[data-action=add-tab]")'],
        ['welcome', 'getComputedStyle(document.getElementById("welcome")).display'],
        ['menuHint', 'document.body.innerText.slice(0, 120)'],
    ];
    for (const [name, expr] of evals) {
        const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
        console.log(name, '=', JSON.stringify(res.result?.result?.value ?? res.result?.exceptionDetails?.text ?? null));
    }
    await new Promise((r) => setTimeout(r, 1500));
    console.log('runtime errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
}

main().catch((err) => {
    console.error('probe failed', err);
    process.exit(1);
});
