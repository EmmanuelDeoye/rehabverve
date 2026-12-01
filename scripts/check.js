#!/usr/bin/env node
// Pre-merge safety checks for the static site (no dependencies).
//   1. every JS file parses
//   2. JSON files are valid
//   3. every local href/src in the HTML points at a file that exists
//   4. sitemap URLs exist
// Run: node scripts/check.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const errors = [];
const SKIP_DIRS = new Set(['.git', 'node_modules', '.github']);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = walk(root);
const rel = p => path.relative(root, p);

// 1. JS syntax
for (const f of files.filter(f => f.endsWith('.js'))) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { errors.push(`JS syntax error in ${rel(f)}:\n${String(e.stderr).split('\n').slice(0, 4).join('\n')}`); }
}

// 2. JSON validity
for (const f of files.filter(f => f.endsWith('.json'))) {
  try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { errors.push(`Invalid JSON in ${rel(f)}: ${e.message}`); }
}

// 3. Local references in HTML
function exists(fromFile, ref) {
  let target = ref.split('#')[0].split('?')[0];
  if (!target) return true;
  const base = target.startsWith('/') ? path.join(root, target) : path.join(path.dirname(fromFile), target);
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return true;
  if (fs.existsSync(base + '.html')) return true;                       // clean URLs
  if (target.endsWith('/') && fs.existsSync(path.join(base, 'index.html'))) return true;
  return false;
}
const REF = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
for (const f of files.filter(f => f.endsWith('.html'))) {
  const html = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = REF.exec(html))) {
    const ref = m[1].trim();
    if (!ref || /^(https?:|\/\/|mailto:|tel:|data:|javascript:|#|\{|\$\{)/i.test(ref) || ref.includes('${')) continue;
    if (!exists(f, ref)) errors.push(`${rel(f)}: missing local file "${ref}"`);
  }
}

// 4. Sitemap
const sm = path.join(root, 'sitemap.xml');
if (fs.existsSync(sm)) {
  for (const m of fs.readFileSync(sm, 'utf8').matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)) {
    const p = m[1] === '/' ? '/index.html' : m[1];
    if (!exists(sm, p)) errors.push(`sitemap.xml lists a page that does not exist: ${m[1]}`);
  }
}

if (errors.length) {
  console.error(`\n${errors.length} problem(s) found:\n`);
  errors.forEach(e => console.error(' ✗ ' + e));
  process.exit(1);
}
console.log(`All checks passed (${files.filter(f => f.endsWith('.js')).length} JS files, ${files.filter(f => f.endsWith('.html')).length} HTML pages).`);
