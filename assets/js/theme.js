// theme.js — runs in <head> before the page paints, so there is no flash of the wrong theme.
// Choice: "light", "dark" or "system" (the default: follow the device). Saved in localStorage as rv-theme.
(function () {
    'use strict';
    var mode = 'system';
    try { mode = localStorage.getItem('rv-theme') || 'system'; } catch (e) { /* storage blocked */ }
    var query = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
    var dark = mode === 'dark' || (mode !== 'light' && !!(query && query.matches));
    var root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#1e222a' : '#e4e9f1');
    // While the choice is "system", follow the device when it changes
    if (query && query.addEventListener) {
        query.addEventListener('change', function (e) {
            var saved = 'system';
            try { saved = localStorage.getItem('rv-theme') || 'system'; } catch (x) { /* ignore */ }
            if (saved !== 'system') return;
            root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
            root.style.colorScheme = e.matches ? 'dark' : 'light';
            if (meta) meta.setAttribute('content', e.matches ? '#1e222a' : '#e4e9f1');
            document.dispatchEvent(new CustomEvent('rv:theme', { detail: e.matches ? 'dark' : 'light' }));
        });
    }
})();
