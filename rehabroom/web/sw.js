// RehabRoom service worker: the app opens instantly and works offline (calls themselves need the internet).
// PRECACHE is generated: run `node rehabroom/tools/sync-sw.js` after adding or removing files.
const VERSION = 'rehabroom-59f4bb0b';
const PRECACHE = [
    "./",
    "assets/fonts/boxicons.woff2",
    "assets/fonts/inter-latin-400-normal.woff2",
    "assets/fonts/inter-latin-500-normal.woff2",
    "assets/fonts/inter-latin-600-normal.woff2",
    "assets/fonts/inter-latin-700-normal.woff2",
    "assets/fonts/sora-latin-600-normal.woff2",
    "assets/fonts/sora-latin-700-normal.woff2",
    "assets/fonts/sora-latin-800-normal.woff2",
    "assets/icons/apple-touch-icon.png",
    "assets/icons/favicon-32.png",
    "assets/icons/favicon-64.png",
    "assets/icons/icon-192.png",
    "assets/icons/icon-512.png",
    "assets/icons/icon-maskable-512.png",
    "css/base.css",
    "css/icons.css",
    "css/room.css",
    "css/tokens.css",
    "index.html",
    "js/call.js",
    "js/config.js",
    "js/main.js",
    "js/media.js",
    "js/session.js",
    "js/signaling/firebase.js",
    "js/signaling/index.js",
    "js/signaling/local.js",
    "js/store.js",
    "js/theme.js",
    "js/tools/board.js",
    "js/tools/captions.js",
    "js/tools/moment.js",
    "js/tools/scales.js",
    "js/ui/check.js",
    "js/ui/forms.js",
    "js/ui/home.js",
    "js/ui/panels.js",
    "js/ui/room.js",
    "js/ui/settings.js",
    "js/ui/summary.js",
    "js/ui/waiting.js",
    "js/util.js",
    "manifest.webmanifest"
];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== location.origin) return;           // connection service, fonts from elsewhere: always live
    if (req.mode === 'navigate') {
        // the app shell: network first, cached copy when offline
        event.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('index.html', copy)); return res; }).catch(() => caches.match('index.html')));
        return;
    }
    // everything else: cached copy now, fresh copy for next time
    event.respondWith(caches.match(req).then(hit => {
        const fresh = fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
        return hit || fresh;
    }));
});
