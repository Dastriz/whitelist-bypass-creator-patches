#!/usr/bin/env node
'use strict';

// Downloads the Electron runtime and rcedit into build/tools.
// Cached: re-running is a no-op when the files are already there.
//
// Usage: node tools/fetch-electron.js

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TOOLS = path.join(ROOT, 'build', 'tools');
const VERSION = process.env.ELECTRON_VERSION || '45.7.0';
const ZIP = path.join(TOOLS, `electron-v${VERSION}-win32-x64.zip`);
const DIR = path.join(TOOLS, `electron-${VERSION}`);
const RCEDIT = path.join(TOOLS, 'rcedit-x64.exe');
const SEVEN_ZIP = process.env.SEVEN_ZIP || '7z';

const NSIS_ZIP = path.join(TOOLS, 'nsis-3.11.zip');
const NSIS_DIR = path.join(TOOLS, 'nsis-3.11');

function download(url, file) {
    console.log('download', url);
    execFileSync('curl.exe', ['-L', '--max-time', '900', '--retry', '2', '-sS', '-o', file, url], { stdio: 'inherit' });
    if (!fs.existsSync(file) || fs.statSync(file).size < 1000) {
        throw new Error('download failed: ' + url);
    }
}

function sevenZip(args) {
    try {
        execFileSync(SEVEN_ZIP, args, { stdio: 'inherit' });
    }
    catch (err) {
        if (err && err.code === 'ENOENT') {
            throw new Error('7z not found. Install 7-Zip and add it to PATH, or set SEVEN_ZIP to 7z.exe');
        }
        throw err;
    }
}

fs.mkdirSync(TOOLS, { recursive: true });

if (!fs.existsSync(ZIP) || fs.statSync(ZIP).size < 50 * 1024 * 1024) {
    download(`https://github.com/electron/electron/releases/download/v${VERSION}/electron-v${VERSION}-win32-x64.zip`, ZIP);
}

if (!fs.existsSync(DIR)) {
    sevenZip(['x', '-y', '-o' + DIR, ZIP]);
}

if (!fs.existsSync(RCEDIT)) {
    download('https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe', RCEDIT);
}

if (!fs.existsSync(path.join(NSIS_DIR, 'makensis.exe'))) {
    if (!fs.existsSync(NSIS_ZIP) || fs.statSync(NSIS_ZIP).size < 1000000) {
        download('https://downloads.sourceforge.net/project/nsis/NSIS%203/3.11/nsis-3.11.zip', NSIS_ZIP);
    }
    sevenZip(['x', '-y', '-o' + NSIS_DIR, NSIS_ZIP]);
    const nested = path.join(NSIS_DIR, 'nsis-3.11');
    if (fs.existsSync(path.join(nested, 'makensis.exe'))) {
        for (const entry of fs.readdirSync(nested)) {
            fs.renameSync(path.join(nested, entry), path.join(NSIS_DIR, entry));
        }
        fs.rmdirSync(nested);
    }
}

console.log('electron dir:', DIR);
console.log('rcedit      :', RCEDIT);
console.log('nsis        :', NSIS_DIR);
