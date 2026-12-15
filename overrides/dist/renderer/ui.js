'use strict';

// Extra shell behaviour that does not belong to the original renderer:
// welcome action, resizable log drawer, bot token probe, popup ergonomics.

(() => {
    const bridge = window.bridge;
    const t = (text, vars) => (typeof window.__t === 'function' ? window.__t(text, vars) : text);

    const welcomeNew = document.getElementById('welcomeNew');
    if (welcomeNew) {
        welcomeNew.addEventListener('click', () => {
            const add = document.querySelector('#tabBar [data-action="add-tab"]');
            if (add)
                add.click();
        });
    }

    document.getElementById('btnHome')?.addEventListener('click', () => {
        if (typeof window.__goHome === 'function')
            window.__goHome();
    });

    const logs = document.getElementById('logsPanel');
    const grip = document.getElementById('logsGrip');
    if (logs && grip) {
        let dragging = false;
        let startY = 0;
        let startH = 0;

        grip.addEventListener('pointerdown', (event) => {
            dragging = true;
            startY = event.clientY;
            startH = logs.getBoundingClientRect().height;
            try {
                grip.setPointerCapture(event.pointerId);
            }
            catch { }
            document.body.classList.add('resizing');
        });

        grip.addEventListener('pointermove', (event) => {
            if (!dragging)
                return;
            const next = Math.max(90, Math.min(window.innerHeight * 0.6, startH + (startY - event.clientY)));
            logs.style.height = next + 'px';
        });

        const end = (event) => {
            dragging = false;
            try {
                grip.releasePointerCapture(event.pointerId);
            }
            catch { }
            document.body.classList.remove('resizing');
        };
        grip.addEventListener('pointerup', end);
        grip.addEventListener('pointercancel', end);
    }

    const badge = document.getElementById('headlessBadge');
    const uptimeEl = document.getElementById('sessionUptime');
    const roomEl = document.getElementById('sessionRoom');
    const sessionLinks = [
        'headlessJoinLink',
        'headlessTMJoinLink',
        'headlessWBJoinLink',
        'headlessDionJoinLink',
        'headlessBitrixJoinLink',
        'headlessBlinkJoinLink',
    ];
    const connectedSince = new Map();
    let currentLink = '';

    const roomFromLink = (text) => {
        try {
            const url = new URL(text);
            const parts = url.pathname.split('/').filter(Boolean);
            const id = parts[parts.length - 1] || url.hostname;
            return id.length > 18 ? id.slice(0, 16) + '…' : id;
        }
        catch {
            return text.slice(0, 20);
        }
    };

    const updateUptime = () => {
        if (!uptimeEl)
            return;
        const since = connectedSince.get(currentLink);
        if (!since) {
            uptimeEl.textContent = '—';
            return;
        }
        const total = Math.max(0, Math.floor((Date.now() - since) / 1000));
        const h = String(Math.floor(total / 3600)).padStart(2, '0');
        const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
        const s = String(total % 60).padStart(2, '0');
        uptimeEl.textContent = `${h}:${m}:${s}`;
    };

    const syncSession = () => {
        const link = sessionLinks
            .map((id) => document.getElementById(id))
            .map((el) => (el ? el.textContent.trim() : ''))
            .find(Boolean) || '';
        currentLink = link || 'default';
        if (roomEl)
            roomEl.textContent = link ? roomFromLink(link) : '—';
        const classes = badge ? badge.className : '';
        if (classes.includes('ok')) {
            if (!connectedSince.has(currentLink))
                connectedSince.set(currentLink, Date.now());
        }
        else if (classes.includes('bad') || classes.includes('idle')) {
            connectedSince.delete(currentLink);
        }
        updateUptime();
    };

    if (badge) {
        new MutationObserver(syncSession).observe(badge, { attributes: true, childList: true, subtree: true });
    }
    for (const id of sessionLinks) {
        const el = document.getElementById(id);
        if (el)
            new MutationObserver(syncSession).observe(el, { childList: true, characterData: true, subtree: true });
    }
    const tabBar = document.getElementById('tabBar');
    if (tabBar) {
        new MutationObserver(syncSession).observe(tabBar, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
        tabBar.addEventListener('auxclick', (event) => {
            if (event.button !== 1)
                return;
            const tabEl = event.target.closest('[data-tab-id]');
            if (!tabEl)
                return;
            event.preventDefault();
            const close = tabEl.querySelector('[data-action="close"]');
            if (close)
                close.click();
        });
        tabBar.addEventListener('wheel', (event) => {
            if (Math.abs(event.deltaY) <= Math.abs(event.deltaX))
                return;
            tabBar.scrollLeft += event.deltaY;
            event.preventDefault();
        }, { passive: false });
    }
    const headlessTarget = document.getElementById('headlessStartTarget');
    if (headlessTarget) {
        headlessTarget.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                document.getElementById('btnHeadlessJoin').click();
            }
        });
    }
    setInterval(updateUptime, 1000);
    syncSession();

    document.getElementById('btnCloseSession')?.addEventListener('click', () => {
        const close = document.querySelector('.tab.active .close');
        if (close)
            close.click();
    });

    const botTest = document.getElementById('btnBotTest');    const botTestStatus = document.getElementById('botTestStatus');
    if (botTest && botTestStatus && bridge) {
        botTest.addEventListener('click', async () => {
            const token = document.getElementById('vkToken').value.trim();
            const groupId = document.getElementById('vkGroupId').value.trim();
            botTestStatus.className = 'test-status';
            if (!token || !groupId) {
                botTestStatus.textContent = t('token and group id are required');
                botTestStatus.classList.add('bad');
                return;
            }
            botTestStatus.textContent = t('checking...');
            botTest.disabled = true;
            try {
                const result = await bridge.testBot({ token, groupId });
                if (result && result.ok) {
                    botTestStatus.textContent = t(result.longPoll ? 'ok · {name} · long poll ready' : 'ok · {name} · long poll unavailable', { name: result.name || 'group' });
                    botTestStatus.classList.add('ok');
                }
                else {
                    botTestStatus.textContent = (result && result.error) || t('check failed');
                    botTestStatus.classList.add('bad');
                }
            }
            catch (err) {
                botTestStatus.textContent = String((err && err.message) || err);
                botTestStatus.classList.add('bad');
            }
            finally {
                botTest.disabled = false;
            }
        });
    }

    const showLocalToast = (message) => {
        let el = document.getElementById('toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'toast';
            document.body.appendChild(el);
        }
        el.textContent = message;
        el.classList.add('visible');
        clearTimeout(showLocalToast.timer);
        showLocalToast.timer = setTimeout(() => el.classList.remove('visible'), 2600);
    };

    const joinerPopup = document.getElementById('joinerPopup');
    const joinerStatus = document.getElementById('joinerStatus');
    const joinerLink = document.getElementById('joinerLink');
    const joinerPlatform = document.getElementById('joinerPlatform');
    const joinerPort = document.getElementById('joinerSocksPort');
    const joinerStart = document.getElementById('btnJoinerStart');
    const openJoiner = () => {
        if (!joinerPopup)
            return;
        joinerStatus.textContent = '';
        joinerStatus.className = 'test-status';
        joinerPopup.classList.add('visible');
        joinerLink.focus();
    };
    document.getElementById('btnJoiner')?.addEventListener('click', openJoiner);
    document.getElementById('btnJoinerCancel')?.addEventListener('click', () => joinerPopup.classList.remove('visible'));
    for (const el of [joinerLink, joinerPort, joinerPlatform]) {
        if (!el)
            continue;
        el.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                joinerStart?.click();
            }
        });
    }
    joinerStart?.addEventListener('click', async () => {
        const platform = joinerPlatform.value;
        const link = joinerLink.value.trim();
        const port = Number(joinerPort.value) || 1080;
        joinerStatus.className = 'test-status';
        if (!link) {
            joinerStatus.textContent = t('Paste a join link.');
            joinerStatus.classList.add('bad');
            return;
        }
        const linkOk = platform === 'telemost'
            ? /telemost\.yandex/i.test(link)
            : /(vk\.(ru|com)|vk\.me)/i.test(link);
        if (!linkOk) {
            joinerStatus.textContent = t('That does not look like a {platform} link.', { platform: platform === 'vk' ? 'VK' : 'Telemost' });
            joinerStatus.classList.add('bad');
            return;
        }
        if (!(port >= 1024 && port <= 65535)) {
            joinerStatus.textContent = t('Port must be between 1024 and 65535.');
            joinerStatus.classList.add('bad');
            return;
        }
        if (typeof window.__startJoiner !== 'function') {
            joinerStatus.textContent = t('Renderer is not ready yet.');
            joinerStatus.classList.add('bad');
            return;
        }
        joinerStart.disabled = true;
        try {
            const ok = await window.__startJoiner(platform, link, port);
            if (!ok) {
                joinerStatus.textContent = t('Could not open the client tab.');
                joinerStatus.classList.add('bad');
                return;
            }
            joinerPopup.classList.remove('visible');
            showLocalToast(t('SOCKS 127.0.0.1:{port} · join the call in the page', { port }));
        }
        catch (err) {
            joinerStatus.textContent = String((err && err.message) || err);
            joinerStatus.classList.add('bad');
        }
        finally {
            joinerStart.disabled = false;
        }
    });

    document.querySelectorAll('.popup-overlay').forEach((overlay) => {
        if (overlay.id === 'errorPopup')
            return;
        overlay.addEventListener('mousedown', (event) => {
            if (event.target === overlay)
                overlay.classList.remove('visible');
        });
    });

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape')
            return;
        document.querySelectorAll('.popup-overlay.visible').forEach((overlay) => {
            overlay.classList.remove('visible');
        });
    });
})();
