#!/usr/bin/env node
// Rewrites the PRECACHE list in rehabroom/web/sw.js from the files in rehabroom/web, and bumps the cache name when the list changes.
//   node rehabroom/tools/sync-sw.js          write
//   node rehabroom/tools/sync-sw.js --check  fail if sw.js is out of date (used by scripts/check.js)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const web = path.resolve(__dirname, '../web');
const SKIP = new Set(['sw.js', 'android-source.png', 'icon-1024.png', 'icon.ico']);

function walk(dir, out = []) {
    for (const name of fs.readdirSync(dir).sort()) {
        const p = path.join(dir, name);
        if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(path.relative(web, p).split(path.sep).join('/'));
    }
    return out;
}
const files = walk(web).filter(f => !SKIP.has(path.basename(f)));
const hash = crypto.createHash('sha1');
files.forEach(f => { hash.update(f); hash.update(fs.readFileSync(path.join(web, f))); });
const version = `rehabroom-${hash.digest('hex').slice(0, 8)}`;
const list = ['./', ...files];
const swPath = path.join(web, 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
const next = sw
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
    .replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = ${JSON.stringify(list, null, 4)};`);
if (process.argv.includes('--check')) {
    if (next !== sw) { console.error('rehabroom/web/sw.js is out of date. Run: node rehabroom/tools/sync-sw.js'); process.exit(1); }
    console.log('rehabroom sw.js is up to date');
} else {
    fs.writeFileSync(swPath, next);
    console.log(`sw.js: ${list.length} files, ${version}`);
}
