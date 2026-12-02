#!/usr/bin/env node
// Pre-merge safety checks for the RehabVerve single-page app (no dependencies).
//   1. every JS file parses
//   2. JSON files are valid
//   3. every screen the router knows has its page fragment, script and libraries
//   4. every local href/src in the HTML (pages and fragments) points at a file that exists
//   5. every file the service worker pre-caches exists
//   6. the sitemap only lists addresses that exist
//   7. assets/js/care-guide.js is in sync with functions/care.js
//   8. rehabroom/web/sw.js is in sync with the RehabRoom files
//   8. the search-engine pages (tools/seo) are valid and up to date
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
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const exists = p => fs.existsSync(path.join(root, p)) && fs.statSync(path.join(root, p)).isFile();

// 1. JS syntax
for (const f of files.filter(f => f.endsWith('.js'))) {
    try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
    catch (e) { errors.push(`JS syntax error in ${rel(f)}:\n${String(e.stderr).split('\n').slice(0, 4).join('\n')}`); }
}

// 2. JSON validity
for (const f of files.filter(f => f.endsWith('.json'))) {
    try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { errors.push(`Invalid JSON in ${rel(f)}: ${e.message}`); }
}

// 3. Router table: each route's fragment (pages/<file|name>.html), script and shared libraries
if (exists('assets/js/router.js')) {
    const src = read('assets/js/router.js');
    const table = src.slice(src.indexOf('const ROUTES = {'), src.indexOf('};', src.indexOf('const ROUTES = {')));
    let count = 0;
    for (const line of table.split('\n')) {
        const m = line.match(/^\s*(?:'([^']*)'|"([^"]*)"|([\w-]+)):\s*\{(.*)\},?\s*$/);
        if (!m) continue;
        count++;
        const name = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3];
        const body = m[4];
        const file = (body.match(/\bfile:\s*'([^']+)'/) || [])[1];
        const page = (body.match(/\bpage:\s*'([^']+)'/) || [])[1];
        const js = (body.match(/\bjs:\s*'([^']+)'/) || [])[1];
        const libs = ((body.match(/\blibs:\s*\[([^\]]*)\]/) || [])[1] || '').match(/'([^']+)'/g) || [];
        // the router loads pages/<file || route name>.html
        const fragment = `pages/${file || name}.html`;
        if (!exists(fragment)) errors.push(`router.js: route "${name || 'home'}" needs ${fragment}`);
        if (js && !exists(`assets/js/${js}.js`)) errors.push(`router.js: route "${name || 'home'}" needs assets/js/${js}.js`);
        libs.forEach(l => { const n = l.replace(/'/g, ''); if (!exists(`assets/js/${n}.js`)) errors.push(`router.js: route "${name || 'home'}" needs library assets/js/${n}.js`); });
        void page;
    }
    if (count < 10) errors.push(`router.js: only found ${count} routes: the route table could not be read`);
}

// 4. Local references in HTML. Fragments in pages/ are inserted into index.html, so their
//    relative paths resolve from the site root.
function refExists(fromFile, ref) {
    const target = ref.split('#')[0].split('?')[0];
    if (!target || target === '.' || target === './' || target === '/') return true;
    const inFragment = rel(fromFile).startsWith('pages' + path.sep);
    const base = target.startsWith('/') ? path.join(root, target) : path.join(inFragment ? root : path.dirname(fromFile), target);
    if (fs.existsSync(base) && fs.statSync(base).isFile()) return true;
    if (fs.existsSync(base + '.html')) return true;
    // a folder address such as /occupational-therapists/ is served from its index.html
    if (fs.existsSync(path.join(base, 'index.html'))) return true;
    return false;
}
const REF = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
for (const f of files.filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(f, 'utf8');
    let m;
    while ((m = REF.exec(html))) {
        const ref = m[1].trim();
        if (!ref || /^(https?:|\/\/|mailto:|tel:|data:|javascript:|#|\{|\$\{)/i.test(ref) || ref.includes('${')) continue;
        if (!refExists(f, ref)) errors.push(`${rel(f)}: missing local file "${ref}"`);
    }
}

// 5. Service worker pre-cache list
if (exists('sw.js')) {
    const sw = read('sw.js');
    const block = (sw.match(/STATIC_ASSETS\s*=\s*\[([\s\S]*?)\];/) || [])[1] || '';
    (block.match(/'([^']+)'/g) || []).map(s => s.replace(/'/g, '')).forEach(a => {
        if (a === './') return;
        if (!exists(a)) errors.push(`sw.js pre-caches a file that does not exist: ${a}`);
    });
}

// 6. Sitemap
if (exists('sitemap.xml')) {
    for (const m of read('sitemap.xml').matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)) {
        const p = m[1] === '/' ? 'index.html' : m[1].endsWith('/') ? m[1].replace(/^\//, '') + 'index.html' : m[1].replace(/^\//, '');
        if (!exists(p) && !exists(p + '.html')) errors.push(`sitemap.xml lists a page that does not exist: ${m[1]}`);
    }
}

// 8. Search-engine pages (tools/seo): every sitemap page has a unique title and description, one h1,
//    the right canonical address, valid structured data, and images with alt text
if (exists('sitemap.xml')) {
    const titles = new Map(), descs = new Map();
    for (const m of read('sitemap.xml').matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)) {
        const urlPath = m[1];
        if (urlPath === '/') continue;
        const file = urlPath.replace(/^\//, '') + (urlPath.endsWith('/') ? 'index.html' : '');
        if (!exists(file)) continue; // already reported by check 6
        const html = read(file);
        const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
        const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
        const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || '';
        if (!title || title.length > 75) errors.push(`${file}: title missing or longer than 75 characters`);
        if (desc.length < 50 || desc.length > 170) errors.push(`${file}: description should be 50-170 characters (is ${desc.length})`);
        if (canon !== 'https://www.rehabverve.com.ng' + urlPath) errors.push(`${file}: canonical is "${canon}", expected "https://www.rehabverve.com.ng${urlPath}"`);
        if ((html.match(/<h1[\s>]/g) || []).length !== 1) errors.push(`${file}: needs exactly one <h1>`);
        if (titles.has(title)) errors.push(`${file}: same title as ${titles.get(title)}`); else titles.set(title, file);
        if (descs.has(desc)) errors.push(`${file}: same description as ${descs.get(desc)}`); else descs.set(desc, file);
        for (const j of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
            try { JSON.parse(j[1]); } catch (e) { errors.push(`${file}: invalid JSON-LD (${e.message})`); }
        }
        for (const im of html.matchAll(/<img\b[^>]*>/g)) if (!/\balt=/.test(im[0])) errors.push(`${file}: image without alt text`);
    }
}
// The pages written by tools/seo from fixed content are up to date
if (exists('tools/seo/build-seo.js')) {
    try { execFileSync(process.execPath, ['tools/seo/build-seo.js', '--check'], { cwd: root, stdio: 'pipe' }); }
    catch (e) { errors.push(String(e.stderr || e.stdout || 'SEO pages out of date').split('\n').filter(Boolean).slice(0, 3).join(' ')); }
}

// 7. The browser-side copy of the care chat's instructions matches functions/care.js
if (exists('tools/sync-care-guide.js')) {
    try { execFileSync(process.execPath, ['tools/sync-care-guide.js', '--check'], { cwd: root, stdio: 'pipe' }); }
    catch (e) { errors.push('assets/js/care-guide.js is out of date: run `node tools/sync-care-guide.js`'); }
}

// 8. RehabRoom's offline file list (rehabroom/web/sw.js) matches the files in rehabroom/web
if (exists('rehabroom/tools/sync-sw.js')) {
    try { execFileSync(process.execPath, ['rehabroom/tools/sync-sw.js', '--check'], { cwd: root, stdio: 'pipe' }); }
    catch (e) { errors.push('rehabroom/web/sw.js is out of date: run `node rehabroom/tools/sync-sw.js`'); }
}

if (errors.length) {
    console.error(`\n${errors.length} problem(s) found:\n`);
    errors.forEach(e => console.error(' ✗ ' + e));
    process.exit(1);
}
console.log(`All checks passed (${files.filter(f => f.endsWith('.js')).length} JS files, ${files.filter(f => f.endsWith('.html')).length} HTML files).`);
