#!/usr/bin/env node
'use strict';

// Runs the whole release pipeline: patches -> portable folder -> zip -> setup exe.

const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const NODE = process.execPath;

function step(script, args = []) {
    console.log('\n###', path.basename(script), args.join(' '));
    execFileSync(NODE, [path.join(__dirname, script), ...args], { stdio: 'inherit', cwd: ROOT });
}

step('build.js');
step('build-installer.js');
console.log('\nrelease ready');
