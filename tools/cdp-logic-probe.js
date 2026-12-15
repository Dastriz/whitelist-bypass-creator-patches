// UI logic probe: shortcuts, tab close, Enter bindings, remembered bounds.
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

    console.log('logic:', JSON.stringify(await evaluate(`(async () => {
        const key = (k, opts = {}) => document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, ctrlKey: true, bubbles: true, cancelable: true }, opts)));
        const wait = (ms) => new Promise(r => setTimeout(r, ms));
        const count = () => document.querySelectorAll('.tab[data-tab-id]').length;

        key('t'); key('t'); key('t');
        await wait(200);
        const afterT = count();
        const activeBefore = document.querySelector('.tab.active')?.dataset.tabId;
        key('Tab'); await wait(80);
        const activeAfterTab = document.querySelector('.tab.active')?.dataset.tabId;
        key('1'); await wait(80);
        const activeAfter1 = document.querySelector('.tab.active')?.dataset.tabId;
        key('w'); await wait(120);
        const afterW = count();

        const firstTab = document.querySelector('.tab[data-tab-id]');
        if (firstTab) {
            firstTab.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
            await wait(120);
        }
        const afterMiddle = count();

        const target = document.getElementById('headlessStartTarget');
        target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        await wait(80);
        const enterError = document.getElementById('headlessStartError').textContent;

        return {
            afterT, activeBefore, activeAfterTab, activeAfter1, afterW, afterMiddle, enterError,
            bounds: { x: window.screenX, y: window.screenY, w: window.outerWidth, h: window.outerHeight }
        };
    })()`, true)));

    await new Promise((r) => setTimeout(r, 300));
    console.log('runtime errors:', errors.length ? errors.join(' | ') : 'none');
    await send('Browser.close');
    await new Promise((r) => setTimeout(r, 1500));
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
