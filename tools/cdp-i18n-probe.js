// i18n probe: switches en -> ru and back, checks static + dynamic strings.
const http = require('http');

const PORT = Number(process.env.CDP_PORT || 9333);
const mode = process.argv[2] || 'toggle';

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

    if (mode === 'initial') {
        console.log('initial:', JSON.stringify(await evaluate(`({
            lang: window.__lang(),
            htmlLang: document.documentElement.lang,
            select: document.getElementById('uiLanguage').value,
            h1: document.querySelector('#welcome h1').textContent,
            rail: document.querySelector('#btnSavedCalls span').textContent,
            t: window.__t('Tunnel connected')
        })`)));
    }
    else {
        console.log('en before:', JSON.stringify(await evaluate(`({
            lang: window.__lang(),
            h1: document.querySelector('#welcome h1').textContent,
            rail: document.querySelector('#btnSavedCalls span').textContent
        })`)));

        console.log('switch ru:', JSON.stringify(await evaluate(`(async () => {
            const sel = document.getElementById('uiLanguage');
            sel.value = 'ru';
            sel.dispatchEvent(new Event('change'));
            await new Promise(r => setTimeout(r, 150));
            document.getElementById('btnSettings').click();
            await new Promise(r => setTimeout(r, 100));
            const tokenLabel = document.querySelector('label[for="vkToken"]').textContent;
            const setupTitle = document.querySelector('#settingsPopup h2').textContent;
            const setupFooter = document.getElementById('btnSettingsSave').textContent;
            document.getElementById('settingsPopup').classList.remove('visible');
            document.getElementById('welcomeNew').click();
            await new Promise(r => setTimeout(r, 250));
            document.getElementById('btnJoiner').click();
            await new Promise(r => setTimeout(r, 100));
            document.getElementById('btnJoinerStart').click();
            await new Promise(r => setTimeout(r, 100));
            const joinerStatus = document.getElementById('joinerStatus').textContent;
            document.getElementById('btnJoinerCancel').click();
            return {
                lang: window.__lang(),
                htmlLang: document.documentElement.lang,
                h1: document.querySelector('#welcome h1').textContent,
                rail: document.querySelector('#btnSavedCalls span').textContent,
                launcherHead: document.querySelector('.launcher-head .micro').textContent,
                platformSub: document.querySelector('.p-vk .p-sub').textContent,
                tokenLabel,
                setupTitle,
                setupFooter,
                startupLabel: document.querySelectorAll('#settingsPopup .section-label')[3]?.textContent,
                joinerTitle: document.querySelector('#joinerPopup h2').textContent,
                joinerStatus,
                t: window.__t('Tunnel connected', {}),
                stageNote: document.querySelector('.stage-note').textContent.slice(0, 40)
            };
        })()`, true)));

        console.log('switch en:', JSON.stringify(await evaluate(`(async () => {
            const sel = document.getElementById('uiLanguage');
            sel.value = 'en';
            sel.dispatchEvent(new Event('change'));
            await new Promise(r => setTimeout(r, 150));
            return {
                lang: window.__lang(),
                tokenLabel: document.querySelector('label[for="vkToken"]').textContent,
                setupTitle: document.querySelector('#settingsPopup h2').textContent,
                launcherHead: document.querySelector('.launcher-head .micro').textContent,
                platformSub: document.querySelector('.p-vk .p-sub').textContent,
                joinerTitle: document.querySelector('#joinerPopup h2').textContent
            };
        })()`, true)));
        // leave ru enabled for the restart check
        await evaluate(`(() => { const sel = document.getElementById('uiLanguage'); sel.value = 'ru'; sel.dispatchEvent(new Event('change')); return true; })()`);
        await new Promise((r) => setTimeout(r, 200));
        await send('Browser.close');
        await new Promise((r) => setTimeout(r, 2000));
    }

    await new Promise((r) => setTimeout(r, 400));
    console.log('runtime errors:', errors.length ? errors.join(' | ') : 'none');
    ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
