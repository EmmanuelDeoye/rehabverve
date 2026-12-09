// updater.js — "new version available" button + service-worker registration.
//
// A visitor may be looking at an old copy of the site (browser/CDN cache, an installed app,
// a tab left open for days). This script notices when the server has something newer and shows
// a "Refresh" pill. Tapping it clears the offline caches, re-downloads the page and its assets
// and reloads — so people never have to know how to hard-refresh.
//
// Two independent signals:
//   1. Service worker: a new sw.js was installed and is waiting.
//   2. Content: the copy of this page / its CSS / JS that the browser has cached no longer
//      matches the server (compared by ETag / Last-Modified). Needs no build step.
(function () {
    'use strict';

    const CHECK_EVERY = 15 * 60 * 1000;   // background check interval
    const MIN_GAP = 60 * 1000;            // never check more often than this
    const MAX_ASSETS = 90;

    let reg = null;
    let lastCheck = 0;
    let shown = false;
    let reloading = false;

    const store = {
        get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
    };

    /* ----------------------------- UI ----------------------------- */
    function showButton(signature) {
        if (shown || store.get('rv-update-dismissed') === signature) return;
        shown = true;
        const bar = document.createElement('div');
        bar.className = 'vv-update';
        bar.setAttribute('role', 'status');
        bar.setAttribute('aria-live', 'polite');
        bar.innerHTML =
            '<button type="button" class="vv-update-go"><i class="bx bx-refresh"></i>' +
            '<span><b><span class="u-long">New version available</span><span class="u-short">Update available</span></b><small>Tap to refresh</small></span></button>' +
            '<button type="button" class="vv-update-x" aria-label="Dismiss">&times;</button>';
        document.body.appendChild(bar);
        requestAnimationFrame(() => bar.classList.add('is-in'));

        bar.querySelector('.vv-update-go').addEventListener('click', () => applyUpdate(bar));
        bar.querySelector('.vv-update-x').addEventListener('click', () => {
            store.set('rv-update-dismissed', signature);
            bar.classList.remove('is-in');
            setTimeout(() => bar.remove(), 400);
            shown = false;
        });
    }

    // Files worth checking: the shell, plus every screen, script and style the app has loaded so far
    // (the router fetches screens and scripts itself, so they are found in the performance log).
    function sameOriginAssets() {
        const urls = new Set([location.origin + location.pathname + location.search]);
        const add = raw => {
            try {
                const u = new URL(raw, location.href);
                if (u.origin === location.origin && /\.(html|js|css|json)$/i.test(u.pathname)) urls.add(u.origin + u.pathname);
            } catch (e) { /* ignore */ }
        };
        document.querySelectorAll('link[rel="stylesheet"][href], script[src]').forEach(el => add(el.getAttribute('href') || el.getAttribute('src')));
        (performance.getEntriesByType ? performance.getEntriesByType('resource') : []).forEach(r => add(r.name));
        return Array.from(urls).slice(0, MAX_ASSETS);
    }

    async function applyUpdate(bar) {
        if (reloading) return;
        reloading = true;
        const label = bar && bar.querySelector('small');
        if (label) label.textContent = 'Updating…';

        try {
            // 1. Drop offline copies so nothing old can be served
            if (window.caches) {
                const keys = await caches.keys();
                await Promise.all(keys.map(k => caches.delete(k)));
            }
            // 2. Re-download this page and its assets, bypassing the HTTP cache
            await Promise.all(sameOriginAssets().map(u =>
                fetch(u, { cache: 'reload', credentials: 'same-origin' }).catch(() => null)));
            // 3. Let a waiting service worker take over (give it a moment, then carry on)
            if (reg && reg.waiting) {
                const took = new Promise(res => navigator.serviceWorker.addEventListener('controllerchange', res, { once: true }));
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                await Promise.race([took, new Promise(res => setTimeout(res, 1200))]);
            }
        } catch (e) { /* reload anyway */ }

        location.reload();
    }

    /* ------------------------ content check ------------------------ */
    function signature(res) {
        if (!res) return '';
        return (res.headers.get('etag') || '') + '|' + (res.headers.get('last-modified') || '');
    }

    async function contentChanged() {
        const urls = sameOriginAssets();
        const out = [];
        await Promise.all(urls.map(async url => {
            try {
                // What the browser currently has cached (not revalidated)…
                const cached = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
                // …versus what the server has right now.
                const fresh = await fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' });
                if (!cached.ok || !fresh.ok) return;
                const a = signature(cached), b = signature(fresh);
                if (a && b && a !== b) {
                    const ea = cached.headers.get('etag'), eb = fresh.headers.get('etag');
                    // Weak/strong ETag prefixes can differ between CDN nodes; compare the tag itself
                    const norm = t => (t || '').replace(/^W\//, '');
                    if (ea && eb && norm(ea) === norm(eb)) return;
                    out.push(url + '#' + b);
                }
            } catch (e) { /* offline or blocked — ignore */ }
        }));
        return out;
    }

    async function check(force) {
        const now = Date.now();
        if ((force !== true && now - lastCheck < MIN_GAP) || !navigator.onLine || document.visibilityState === 'hidden') return;
        lastCheck = now;

        if (reg) { try { await reg.update(); } catch (e) { /* ignore */ } }
        if (reg && reg.waiting && navigator.serviceWorker.controller) { showButton('sw:' + reg.waiting.scriptURL); return; }

        const changed = await contentChanged();
        if (changed.length) showButton(changed.sort().join(','));
    }

    /* ------------------------ service worker ------------------------ */
    function watchWorker(worker) {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) showButton('sw:' + worker.scriptURL);
        });
    }

    function registerWorker() {
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
            reg = r;
            if (r.waiting && navigator.serviceWorker.controller) showButton('sw:' + r.waiting.scriptURL);
            watchWorker(r.installing);
            r.addEventListener('updatefound', () => watchWorker(r.installing));
        }).catch(() => { /* registration is optional */ });
    }

    /* ---------------------------- start ---------------------------- */
    function start() {
        registerWorker();
        setTimeout(check, 4000);
        setInterval(check, CHECK_EVERY);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
        window.addEventListener('online', check);
        window.addEventListener('pageshow', e => { if (e.persisted) check(); });   // back/forward cache
    }

    window.rvCheckForUpdate = check;
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
})();
