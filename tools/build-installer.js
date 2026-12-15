#!/usr/bin/env node
'use strict';

// Builds the NSIS setup exe from the portable build.
// Requires: portable build in dist/ (node tools/build.js) and NSIS 3.x.
//
// Usage: node tools/build-installer.js
// NSIS_DIR can override the bundled location.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const NSIS_DIR = process.env.NSIS_DIR || path.join(ROOT, 'build', 'tools', 'nsis-3.11');
const MAKENSIS = path.join(NSIS_DIR, 'makensis.exe');
const SCRIPT = path.join(ROOT, 'installer', 'installer.nsi');
const APP_DIR = process.env.APP_DIR ? path.resolve(process.env.APP_DIR) : path.join(ROOT, 'dist', 'WhitelistBypass-Creator-0.5.4-patched');
const OUT = process.env.INSTALLER_OUT ? path.resolve(process.env.INSTALLER_OUT) : path.join(ROOT, 'dist', 'WhitelistBypass.Creator-0.5.4-patched-x64.exe');

if (!fs.existsSync(MAKENSIS)) {
    throw new Error('makensis not found at ' + MAKENSIS + '; set NSIS_DIR to an NSIS 3.x folder');
}
if (!fs.existsSync(path.join(APP_DIR, 'WhitelistBypass Creator.exe'))) {
    throw new Error('portable build missing; run node tools/build.js first');
}
if (!fs.existsSync(path.join(ROOT, 'installer', 'app.ico'))) {
    throw new Error('installer icon missing: installer/app.ico');
}

console.log('makensis:', MAKENSIS);
const nsisArgs = ['/V3', '/NOCD'];
if (process.env.APP_DIR)
    nsisArgs.push('/DAPP_DIR=' + APP_DIR);
if (process.env.INSTALLER_OUT)
    nsisArgs.push('/DOUT_FILE=' + OUT);
nsisArgs.push(SCRIPT);
execFileSync(MAKENSIS, nsisArgs, { stdio: 'inherit' });

if (!fs.existsSync(OUT)) {
    throw new Error('installer was not produced: ' + OUT);
}
const size = fs.statSync(OUT).size;
console.log('\ninstaller ok');
console.log('exe:', OUT);
console.log('size:', (size / (1024 * 1024)).toFixed(1), 'MiB');
