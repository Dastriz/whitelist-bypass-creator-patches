// safeStorage probe. mode=set writes secrets through Settings, mode=read checks
// they come back after a restart. Never touches the real profile.
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);
const mode = process.argv[2] || 'read';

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
    const evaluate = async (expression, awaitPromise = false) => {
        const res = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
        if (res.result?.exceptionDetails)
            return { error: res.result.exceptionDetails.text + ' ' + (res.result.exceptionDetails.exception?.description || '') };
        return res.result?.result?.value;
    };

    if (mode === 'set') {
        console.log('set:', JSON.stringify(await evaluate(`(async () => {
            document.getElementById('btnSettings').click();
            await new Promise(r => setTimeout(r, 100));
            document.getElementById('vkToken').value = 'secret-test-123';
            document.getElementById('vkGroupId').value = '999';
            document.getElementById('vkUserId').value = '42';
            document.getElementById('upstreamPass').value = 'pass-xyz';
            document.getElementById('btnSettingsSave').click();
            await new Promise(r => setTimeout(r, 400));
            const ls = JSON.parse(localStorage.getItem('botSettings') || '{}');
            const px = JSON.parse(localStorage.getItem('upstreamProxy') || '{}');
            return {
                localHasToken: Object.prototype.hasOwnProperty.call(ls, 'token'),
                localHasPass: Object.prototype.hasOwnProperty.call(px, 'pass'),
                secretToken: await window.bridge.getSecret('botToken'),
                secretPass: await window.bridge.getSecret('upstreamPass')
            };
        })()`, true)));
        await send('Browser.close');
        await new Promise((r) => setTimeout(r, 2500));
    }
    else {
        console.log('read:', JSON.stringify(await evaluate(`(async () => {
            await new Promise(r => setTimeout(r, 300));
            const directToken = await window.bridge.getSecret('botToken');
            const directPass = await window.bridge.getSecret('upstreamPass');
            document.getElementById('btnSettings').click();
            await new Promise(r => setTimeout(r, 150));
            return {
                directToken,
                directPass,
                botSettingsRaw: localStorage.getItem('botSettings'),
                proxyRaw: localStorage.getItem('upstreamProxy'),
                tokenField: document.getElementById('vkToken').value,
                passField: document.getElementById('upstreamPass').value,
                groupField: document.getElementById('vkGroupId').value,
                bridgeSecret: typeof window.bridge.getSecret
            };
        })()`, true)));
    }
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
