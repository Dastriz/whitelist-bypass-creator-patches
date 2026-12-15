#!/usr/bin/env node
'use strict';

// Reproducible rebuild of the patched portable app on Electron 45:
//   original installer -> app.asar + hooks/binaries
//   Electron zip       -> runtime
//   patches + overrides -> app.asar -> runtime -> folder -> zip -> NSIS exe
//
// Usage: node tools/build.js [--skip-zip]

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const INSTALLER = path.join(ROOT, 'WhitelistBypass.Creator-0.5.3-x64.exe');
const OUT_NAME = 'WhitelistBypass-Creator-0.5.4-patched';
const WORK = path.join(ROOT, 'build', 'work');
const OUT = process.env.OUT_DIR ? path.resolve(process.env.OUT_DIR) : path.join(ROOT, 'dist', OUT_NAME);
const ZIP = path.join(path.dirname(OUT), path.basename(OUT) + '.zip');
const SEVEN_ZIP = process.env.SEVEN_ZIP || '7z';
const ELECTRON_DIR = process.env.ELECTRON_DIR || path.join(ROOT, 'build', 'tools', 'electron-45.7.0');
const RCEDIT = path.join(ROOT, 'build', 'tools', 'rcedit-x64.exe');
const APP_EXE = 'WhitelistBypass Creator.exe';
const APP_ICO = path.join(ROOT, 'installer', 'app.ico');
const NODE = process.execPath;
const skipZip = process.argv.includes('--skip-zip');

function log(msg) {
    console.log('\n== ' + msg);
}

function run(cmd, args, options = {}) {
    execFileSync(cmd, args, { stdio: 'inherit', ...options });
}

function sevenZip(args, options = {}) {
    try {
        run(SEVEN_ZIP, args, options);
    }
    catch (err) {
        if (err && err.code === 'ENOENT') {
            throw new Error('7z not found. Install 7-Zip and add it to PATH, or set SEVEN_ZIP to 7z.exe');
        }
        throw err;
    }
}

function hashFile(p) {
    return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function walk(dir, rel = '') {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const relPath = rel ? path.posix.join(rel, entry.name) : entry.name;
        if (entry.isDirectory()) {
            out.push(...walk(path.join(dir, entry.name), relPath));
        }
        else {
            out.push(relPath);
        }
    }
    return out;
}

function compareTrees(a, b) {
    const left = walk(a).sort();
    const right = walk(b).sort();
    if (left.length !== right.length) {
        throw new Error(`tree size mismatch: ${left.length} vs ${right.length}`);
    }
    for (let i = 0; i < left.length; i++) {
        if (left[i] !== right[i]) {
            throw new Error(`tree entry mismatch: ${left[i]} vs ${right[i]}`);
        }
        if (hashFile(path.join(a, left[i])) !== hashFile(path.join(b, left[i]))) {
            throw new Error(`content mismatch: ${left[i]}`);
        }
    }
    return left.length;
}

for (const required of [INSTALLER, ELECTRON_DIR, RCEDIT, APP_ICO]) {
    if (!fs.existsSync(required)) {
        if (required === INSTALLER) {
            throw new Error('missing original installer: ' + INSTALLER + ' — place WhitelistBypass.Creator-0.5.3-x64.exe in the repository root (it is not distributed here)');
        }
        throw new Error('missing build input: ' + required + ' (run node tools/fetch-electron.js first)');
    }
}

log('clean');
fs.rmSync(WORK, { recursive: true, force: true });
fs.rmSync(OUT, { recursive: true, force: true });
fs.rmSync(ZIP, { force: true });
fs.mkdirSync(WORK, { recursive: true });

log('unpack original NSIS installer');
const nsis = path.join(WORK, 'nsis');
sevenZip(['x', '-y', '-o' + nsis, INSTALLER]);

log('unpack original app-64.7z (asar, hooks, go binaries)');
const origDir = path.join(WORK, 'orig-app');
sevenZip(['x', '-y', '-o' + origDir, path.join(nsis, '$PLUGINSDIR', 'app-64.7z')]);

log('extract original app.asar');
const asarSrc = path.join(WORK, 'asar-src');
run(NODE, [path.join(__dirname, 'asar-extract.js'), path.join(origDir, 'resources', 'app.asar'), asarSrc]);

log('self-test: packer round-trip');
const pristine = path.join(WORK, 'pristine.asar');
run(NODE, [path.join(__dirname, 'asar-pack.js'), asarSrc, pristine]);
const pristineOut = path.join(WORK, 'pristine-verify');
run(NODE, [path.join(__dirname, 'asar-extract.js'), pristine, pristineOut]);
const fileCount = compareTrees(asarSrc, pristineOut);
console.log('round-trip ok,', fileCount, 'files');

log('apply patches');
run(NODE, [path.join(__dirname, 'apply-patches.js'), asarSrc]);

log('apply UI overrides');
fs.cpSync(path.join(ROOT, 'overrides'), asarSrc, { recursive: true });

log('pack patched app.asar');
const appAsar = path.join(WORK, 'app.asar');
run(NODE, [path.join(__dirname, 'asar-pack.js'), asarSrc, appAsar]);

log('header sanity');
{
    const packed = fs.readFileSync(appAsar);
    const jsonLen = packed.readUInt32LE(12);
    const headerJson = JSON.parse(packed.toString('utf8', 16, 16 + jsonLen));
    if (headerJson.files[''])
        throw new Error('asar header has an empty root key');
    for (const name of ['package.json', 'dist', 'index.html', 'resources', 'scripts', 'styles', 'node_modules']) {
        if (!headerJson.files[name])
            throw new Error('asar header is missing root entry ' + name);
    }
    console.log('header ok, root entries:', Object.keys(headerJson.files).length);
}

log('assemble Electron runtime');
const appDir = path.join(WORK, 'app');
fs.cpSync(ELECTRON_DIR, appDir, { recursive: true });
fs.rmSync(path.join(appDir, 'resources', 'default_app.asar'), { force: true });

const exePath = path.join(appDir, APP_EXE);
fs.renameSync(path.join(appDir, 'electron.exe'), exePath);

log('brand exe (icon + version)');
run(RCEDIT, [
    exePath,
    '--set-icon', APP_ICO,
    '--set-version-string', 'ProductName', 'Whitelist Bypass Creator',
    '--set-version-string', 'FileDescription', 'Whitelist Bypass Creator',
    '--set-version-string', 'CompanyName', 'Whitelist Bypass',
    '--set-version-string', 'OriginalFilename', APP_EXE,
    '--set-version-string', 'InternalName', 'WhitelistBypassCreator',
    '--set-version-string', 'LegalCopyright', 'Whitelist Bypass',
    '--set-file-version', '0.5.4.0',
    '--set-product-version', '0.5.4.0',
]);

log('copy app resources from original build');
const origResources = path.join(origDir, 'resources');
for (const entry of fs.readdirSync(origResources)) {
    if (entry === 'app.asar')
        continue;
    fs.cpSync(path.join(origResources, entry), path.join(appDir, 'resources', entry), { recursive: true });
}
fs.copyFileSync(appAsar, path.join(appDir, 'resources', 'app.asar'));

log('assemble portable folder');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.cpSync(appDir, OUT, { recursive: true });

log('smoke markers');
const check = (file, needles) => {
    const text = fs.readFileSync(path.join(asarSrc, file), 'utf8');
    for (const needle of needles) {
        if (!text.includes(needle)) {
            throw new Error(`${file} missing marker: ${needle}`);
        }
    }
    console.log('ok', file, '->', needles.join(', '));
};
check('dist/main/window.js', ['will-attach-webview', 'CSP_TUNNEL_HOSTS', 'console-message', 'app.hasTray', '--autostart']);
check('dist/main/headless-launcher.js', ['TUNNEL CONNECTED', 'MAX_AUTO_RESTARTS', 'Failed to start the relay', 'startJoiner']);
check('dist/main/cookie-store.js', ['domainMatches', '{ cookies: dionContent.cookies || [] }']);
check('dist/main/index.js', ['setupTray', 'Tray']);
check('dist/main/ipc.js', ['secret-get', 'secret-set', 'test-bot']);
check('dist/main/ipc.js', ['secret-get', 'secret-set', 'test-bot', 'set-auto-launch']);
check('dist/main/window.js', ['--autostart']);
check('dist/renderer/tab-manager.js', ['autoLaunch', 'autoConnectLast', 'setSecret']);
check('dist/renderer/index.js', ['maybeAutoConnect', 'lastFavorite']);
check('dist/renderer/dom.js', ['renderTunnelBadge', 'showToast', '__tr(']);
check('dist/renderer/ui.js', ['logsGrip', 'testBot', 'window.__t']);
check('dist/renderer/index.js', ['loadSecretsAndStart', '__startJoiner', 'langchange', '__goHome']);
check('dist/renderer/i18n.js', ['__setLang', 'НЕТ АКТИВНОЙ СЕССИИ']);
check('dist/main/tab-manager.js', ['startJoiner', 'IS_CREATOR=false']);
check('dist/bot/bot-manager.js', ['JOIN_PROMPT_TTL_MS', 'allowAll', 'showHelp', 'Подключаюсь']);
check('dist/bot/keyboard.js', ['Rooms', 'Refresh', 'Войти по ссылке']);
check('index.html', ['headlessBadge', 'welcomeNew', 'allowAllUsers', 'btnBotTest', 'joinerPopup', 'autoLaunch', 'autoConnectLast', 'uiLanguage', 'btnHome']);
check('styles/main.css', ['--amber', '.logs-grip', '.headless-badge.ok']);

if (!skipZip) {
    log('zip');
    sevenZip(['a', '-tzip', '-mx=3', ZIP, '.', '-r'], { cwd: OUT });
}

const builtExe = path.join(OUT, APP_EXE);
if (!fs.existsSync(builtExe)) {
    throw new Error('build produced no exe');
}
console.log('\nbuild ok');
console.log('electron:', ELECTRON_DIR);
console.log('folder:', OUT);
console.log('exe   :', builtExe);
if (!skipZip) {
    console.log('zip   :', ZIP, '(', fs.statSync(ZIP).size, 'bytes )');
}
