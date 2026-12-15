// CDP screenshots for visual review.
const fs = require('fs');
const path = require('path');
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);
const OUT = process.argv[2] || path.join(require('os').tmpdir(), 'ui-shots');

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
    fs.mkdirSync(OUT, { recursive: true });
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
    const evaluate = (expression, awaitPromise = false) => send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (process.env.UI_LANG) {
        await evaluate(`(() => { const sel = document.getElementById('uiLanguage'); sel.value = ${JSON.stringify(process.env.UI_LANG)}; sel.dispatchEvent(new Event('change')); return true; })()`);
        await new Promise((r) => setTimeout(r, 150));
    }

    const shot = async (name) => {
        const res = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
        const file = path.join(OUT, name + '.png');
        fs.writeFileSync(file, Buffer.from(res.result.data, 'base64'));
        console.log('shot', file);
    };

    await shot('01-empty');

    await evaluate(`document.querySelector('#tabBar [data-action="add-tab"]').click()`);
    await new Promise((r) => setTimeout(r, 400));
    await shot('02-launcher');

    await evaluate(`document.getElementById('btnSettings').click()`);
    await new Promise((r) => setTimeout(r, 150));
    await shot('03-settings');
    await evaluate(`document.getElementById('settingsPopup').classList.remove('visible')`);

    await evaluate(`(async () => {
        document.getElementById('welcome').style.display = 'none';
        document.getElementById('toolbar').style.display = 'none';
        const info = document.getElementById('headlessInfo');
        info.style.display = 'block';
        document.getElementById('headlessTitle').textContent = 'Telemost';
        document.getElementById('headlessStatus').textContent = 'Tunnel connected · 24 fps · VP8';
        const badge = document.getElementById('headlessBadge');
        badge.className = 'headless-badge ok';
        badge.textContent = 'Tunnel connected';
        badge.style.display = 'inline-flex';
        document.getElementById('headlessStart').classList.remove('visible');
        const ci = document.getElementById('headlessCallInfoTM');
        ci.style.display = 'block';
        document.getElementById('headlessTMJoinLink').textContent = 'https://telemost.yandex.ru/j/91739546502955';
        document.getElementById('headlessTMProtocol').textContent = 'sdk 5.28.0 · app 3.11.3';
        const qr = await window.bridge.renderQr('https://telemost.yandex.ru/j/91739546502955');
        const img = document.getElementById('headlessQr');
        img.src = qr;
        document.getElementById('headlessQrWrap').style.display = 'block';
        document.getElementById('logsPanel').style.display = 'flex';
        document.getElementById('relayLog').textContent = [
            '[tm-ws] Connected',
            '[relay] pub+sub PCs created (4 ICE servers)',
            '[pub] connection state: connected',
            '[relay] starting VP8 publish tunnel on pub PC connected',
            'Participant joined: Hello (855f0e9d) total=1',
            '[bind] BOUND slot=1 pid=855f0e9d mid=video_AA',
            '[relay] auto-detected active tunnel',
            'TUNNEL CONNECTED',
            'relay: CONNECT 52 -> 157.240.x.x:443',
            'relay: CONNECTED 52 -> 157.240.x.x:443',
            'relay: conn 52 first read 1114B'
        ].join('\\n');
        const hook = document.getElementById('hookLog');
        hook.textContent = '[HOOK] Hook installed\\n[HOOK] New PeerConnection created';
        document.getElementById('hookPanel').style.display = 'none';
        document.getElementById('logsPanel').classList.add('relay-only');
        return true;
    })()`, true);
    await new Promise((r) => setTimeout(r, 500));
    await shot('04-headless');

    await evaluate(`document.getElementById('btnSavedCalls').click()`);
    await new Promise((r) => setTimeout(r, 200));
    await shot('05-saved');
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
