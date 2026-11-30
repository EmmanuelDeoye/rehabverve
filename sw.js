// RehabVerve service worker.
// Goal: never serve a stale site. Same-origin files are always revalidated with the server
// (cheap 304s), and the offline cache is only a fallback. When this file changes, the page shows
// a "New version available" button (see assets/js/updater.js) and the update applies when tapped.
const CACHE_NAME = "rehabverve-v5-neo";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/offline.html",
  "/assets/css/styles.css",
  "/assets/css/styleload.css",
  "/assets/css/neo.css",
  "/assets/js/navmodal.js",
  "/assets/js/verve.js",
  "/assets/js/updater.js",
  "/assets/js/safe.js",
  "/assets/js/ai-image.js",
  "/assets/js/main.js",
  "/assets/js/auth.js",
  "/assets/js/mainload.js",
  "/assets/img/logo.png",
  "/assets/img/profile.png"
];

/* INSTALL — pre-cache the shell for offline use. Do NOT skipWaiting automatically:
   the page asks the visitor first (message below) so a running page is never swapped mid-use. */
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(STATIC_ASSETS.map(url =>
        fetch(url, { cache: "reload" }).then(res => res.ok && cache.put(url, res)).catch(() => {}))))
      .catch(() => {})
  );
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/* ACTIVATE — drop every older cache so no visitor keeps a stale design */
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

/* FETCH
   - Firebase / non-GET: bypass
   - Update probes from updater.js (cache: force-cache / reload): bypass, they need the real HTTP cache
   - Same-origin: network first, ALWAYS revalidated (cache: "no-cache"); cache only when offline
   - Cross-origin fonts / icon CSS: cache first */
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.url.includes("firebase") || request.url.includes("googleapis.com/v0")) return;
  if (request.cache === "force-cache" || request.cache === "reload" || request.cache === "only-if-cached") return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin) {
    event.respondWith(
      fetch(request, { cache: "no-cache" })
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then(res => {
            if (res) return res;
            const isPage = (request.headers.get("accept") || "").includes("text/html");
            return isPage ? caches.match("/offline.html") : Response.error();
          })
        )
    );
    return;
  }

  if (/fonts\.(googleapis|gstatic)\.com|unpkg\.com\/boxicons/.test(request.url)) {
    event.respondWith(
      caches.match(request).then(cached =>
        cached ||
        fetch(request).then(response => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          return response;
        })
      )
    );
  }
});
