// RehabVerve service worker.
// Goal: never serve a stale app. Same-origin files are always revalidated with the server
// (cheap 304s); the offline cache is only a fallback. Firebase data is never cached here.
// When this file changes, the app shows a "New version available" button (assets/js/updater.js)
// and the update applies when the visitor taps it.
const CACHE_NAME = 'rehabverve-v14-neo';
const STATIC_ASSETS = [
    './',
    'index.html',
    'offline.html',
    'manifest.json',
    'assets/css/app.css',
    'assets/css/admin.css',
    'assets/css/ui-core.css',
    'assets/css/ui-home.css',
    'assets/css/ui-directory.css',
    'assets/css/ui-tele.css',
    'assets/css/ui-article.css',
    'assets/css/ui-blogs.css',
    'assets/css/ui-profile.css',
    'assets/css/neo-ui.css',
    'assets/css/neo.css',
    'assets/js/theme.js',
    'assets/js/data.js',
    'assets/js/slug.js',
    'assets/js/seo-links.js',
    'assets/js/app.js',
    'assets/js/router.js',
    'assets/js/motion.js',
    'assets/js/care-guide.js',
    'assets/js/ai-direct.js',
    'assets/js/chat-local.js',
    'assets/js/chat.js',
    'assets/js/updater.js',
    'assets/js/firebase-init.js',
    'assets/js/cards.js',
    'assets/js/home.js',
    'pages/home.html',
    'assets/img/logo-96.png',
    'assets/img/profile.png',
    'assets/img/icon-192.png'
];

// Pre-cache the shell for offline use. No automatic skipWaiting: the page asks the visitor first
// (message below), so a screen that is open is never swapped from under them.
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => Promise.all(STATIC_ASSETS.map(url =>
                fetch(url, { cache: 'reload' }).then(res => res.ok && cache.put(url, res)).catch(() => {}))))
            .catch(() => {})
    );
});

self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Drop older caches so nobody keeps a previous design
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    // Update probes from updater.js need the real HTTP cache, not this worker
    if (request.cache === 'force-cache' || request.cache === 'reload' || request.cache === 'only-if-cached') return;
    const url = new URL(request.url);

    if (url.origin === self.location.origin) {
        event.respondWith(
            fetch(request, { cache: 'no-cache' })
                .then(response => {
                    if (response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => caches.match(request).then(hit => {
                    if (hit) return hit;
                    const isPage = (request.headers.get('accept') || '').includes('text/html');
                    return isPage ? caches.match('offline.html') : Response.error();
                }))
        );
        return;
    }

    // Icon font and the pinned Firebase SDK files never change for a given URL
    if (/unpkg\.com\/boxicons@|gstatic\.com\/firebasejs\//.test(request.url)) {
        event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => {
            if (response.ok) {
                const copy = response.clone();
                caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
            }
            return response;
        })));
    }
});
