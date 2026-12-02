// seo-page.js — the light/dark toggle on the crawlable pages (the app has its own in app.js).
// The saved choice is shared with the app (localStorage rv-theme); assets/js/theme.js applies it before paint.
(function () {
    'use strict';
    var root = document.documentElement;
    function sync() {
        var dark = root.getAttribute('data-theme') === 'dark';
        document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
            var i = b.querySelector('i');
            if (i) i.className = 'bx ' + (dark ? 'bx-sun' : 'bx-moon');
            var l = b.querySelector('.theme-label');
            if (l) l.textContent = dark ? 'Light mode' : 'Dark mode';
            b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
            b.setAttribute('title', dark ? 'Light mode' : 'Dark mode');
        });
    }
    document.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('[data-theme-toggle]') : null;
        if (!t) return;
        var dark = root.getAttribute('data-theme') !== 'dark';
        try { localStorage.setItem('rv-theme', dark ? 'dark' : 'light'); } catch (x) { /* storage blocked */ }
        root.setAttribute('data-theme', dark ? 'dark' : 'light');
        root.style.colorScheme = dark ? 'dark' : 'light';
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', dark ? '#1e222a' : '#e4e9f1');
        sync();
    });
    document.addEventListener('rv:theme', sync);
    sync();
})();
