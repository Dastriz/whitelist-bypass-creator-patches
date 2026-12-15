#!/usr/bin/env node
'use strict';

// Minimal ASAR extractor (Chromium Pickle header + concatenated files).
// Usage: node asar-extract.js <app.asar> <out-dir>

const fs = require('fs');
const path = require('path');

const src = process.argv[2];
const dst = process.argv[3];
if (!src || !dst) {
    console.error('usage: node asar-extract.js <app.asar> <out-dir>');
    process.exit(2);
}

const buf = fs.readFileSync(src);
const headerPickleSize = buf.readUInt32LE(4);
const headerStringSize = buf.readUInt32LE(12);
const headerJson = buf.toString('utf8', 16, 16 + headerStringSize);
const dataStart = 8 + headerPickleSize;
const root = JSON.parse(headerJson);

function walk(node, rel) {
    for (const [name, entry] of Object.entries(node.files || {})) {
        const p = rel ? path.join(rel, name) : name;
        if (entry.files) {
            fs.mkdirSync(path.join(dst, p), { recursive: true });
            walk(entry, p);
        }
        else if (entry.link) {
            console.log('link', p, '->', entry.link);
        }
        else {
            const outPath = path.join(dst, p);
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            const start = dataStart + Number(entry.offset);
            fs.writeFileSync(outPath, buf.subarray(start, start + entry.size));
        }
    }
}

fs.mkdirSync(dst, { recursive: true });
walk(root, '');
console.log('extracted', src, '->', dst);
