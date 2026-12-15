// Functional probe: settings persistence, session close, no renderer errors.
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
        if (msg.method === 'Runtime.exceptionThrown') {
            errors.push(msg.params.exceptionDetails.text);
        }
    };
    await new Promise((r) => (ws.onopen = r));
    await send('Runtime.enable');
    const evaluate = async (expression, awaitPromise = false) => {
        const res = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
        if (res.result?.exceptionDetails)
            return { error: res.result.exceptionDetails.text };
        return res.result?.result?.value;
    };

    console.log('new session:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('welcomeNew').click();
        await new Promise(r => setTimeout(r, 300));
        return { tabs: document.querySelectorAll('[data-tab-id]').length };
    })()`, true)));

    console.log('settings save:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('btnSettings').click();
        await new Promise(r => setTimeout(r, 80));
        document.getElementById('vkToken').value = 'token-x';
        document.getElementById('vkGroupId').value = '123';
        document.getElementById('vkUserId').value = '10';
        document.getElementById('allowAllUsers').checked = true;
        document.getElementById('btnSettingsSave').click();
        await new Promise(r => setTimeout(r, 120));
        const saved = JSON.parse(localStorage.getItem('botSettings') || '{}');
        document.getElementById('btnSettings').click();
        await new Promise(r => setTimeout(r, 80));
        const reopened = document.getElementById('allowAllUsers').checked;
        document.getElementById('btnSettingsCancel').click();
        return { savedAll: saved.allowAllUsers === true, savedToken: saved.token, reopened };
    })()`, true)));

    console.log('bot empty validation:', JSON.stringify(await evaluate(`(async () => {
        document.getElementById('btnBotTest').click();
        await new Promise(r => setTimeout(r, 120));
        return { status: document.getElementById('botTestStatus').textContent };
    })()`, true)));

    console.log('close session:', JSON.stringify(await evaluate(`(async () => {
        const before = document.querySelectorAll('[data-tab-id]').length;
        document.getElementById('btnCloseSession').click();
        await new Promise(r => setTimeout(r, 200));
        return { before, after: document.querySelectorAll('[data-tab-id]').length, welcome: getComputedStyle(document.getElementById('welcome')).display };
    })()`, true)));

    await new Promise((r) => setTimeout(r, 400));
    console.log('runtime errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
