#!/usr/bin/env node
'use strict';

// Minimal ASAR packer matching @electron/asar layout:
//   [u32 4][u32 headerSize][u32 payloadSize][u32 jsonSize][json][padding][files]
// Per-file SHA256 integrity is included because Electron 33 can validate it.
//
// Usage: node asar-pack.js <src-dir> <out.asar>

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const src = process.argv[2];
const out = process.argv[3];
if (!src || !out) {
    console.error('usage: node asar-pack.js <src-dir> <out.asar>');
    process.exit(2);
}

const BLOCK_SIZE = 4 * 1024 * 1024;

function listFiles(dir, rel = '') {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    const result = [];
    for (const entry of entries) {
        const abs = path.join(dir, entry.name);
        const relPath = rel ? path.posix.join(rel, entry.name) : entry.name;
        if (entry.isDirectory()) {
            result.push({ abs, rel: relPath, dir: true });
            result.push(...listFiles(abs, relPath));
        }
        else {
            result.push({ abs, rel: relPath, dir: false });
        }
    }
    return result;
}

const entries = listFiles(src);
const files = entries.filter((e) => !e.dir);
const dirs = entries.filter((e) => e.dir);

// Header tree (directories + files with offsets), same shape as @electron/asar.
const tree = { files: {} };
function ensureDir(rel) {
    if (!rel)
        return tree;
    const parts = rel.split('/');
    let node = tree;
    for (const part of parts) {
        if (!part)
            continue;
        if (!node.files[part]) {
            node.files[part] = { files: {} };
        }
        node = node.files[part];
    }
    return node;
}
for (const d of dirs) {
    ensureDir(d.rel);
}

const chunks = [];
let offset = 0;
for (const file of files) {
    const data = fs.readFileSync(file.abs);
    const hash = crypto.createHash('sha256').update(data).digest('hex');
    const blocks = [];
    for (let i = 0; i < data.length; i += BLOCK_SIZE) {
        blocks.push(crypto.createHash('sha256').update(data.subarray(i, i + BLOCK_SIZE)).digest('hex'));
    }
    const parent = ensureDir(path.posix.dirname(file.rel) === '.' ? '' : path.posix.dirname(file.rel));
    const name = path.posix.basename(file.rel);
    parent.files[name] = {
        size: data.length,
        integrity: { algorithm: 'SHA256', hash, blockSize: BLOCK_SIZE, blocks: blocks.length ? blocks : [hash] },
        offset: String(offset),
    };
    chunks.push(data);
    offset += data.length;
}

const json = JSON.stringify(tree);
const jsonLen = Buffer.byteLength(json, 'utf8');
const paddedJsonLen = Math.ceil(jsonLen / 4) * 4;
const payloadSize = 4 + paddedJsonLen;
const headerSize = 4 + payloadSize;
const dataStart = 8 + headerSize;

const header = Buffer.alloc(16);
header.writeUInt32LE(4, 0);
header.writeUInt32LE(headerSize, 4);
header.writeUInt32LE(payloadSize, 8);
header.writeUInt32LE(jsonLen, 12);

const jsonBuf = Buffer.alloc(paddedJsonLen);
jsonBuf.write(json, 0, 'utf8');

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.concat([header, jsonBuf, ...chunks]));
console.log('packed', files.length, 'files ->', out, '(', fs.statSync(out).size, 'bytes )');
console.log('dataStart', dataStart, 'jsonLen', jsonLen, 'headerSize', headerSize);
