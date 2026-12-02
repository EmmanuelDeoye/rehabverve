// theme.js: light / dark / follow the device. The small inline script in index.html applies the saved choice
// before first paint; this module keeps it in sync afterwards.
import { settings } from './store.js';

const query = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const bgFor = dark => (dark ? '#1e222a' : '#e4e9f1');

export function isDark() {
    const t = document.documentElement.dataset.theme;
    if (t === 'dark') return true;
    if (t === 'light') return false;
    return !!(query && query.matches);
}

export function applyTheme(mode = settings.get('theme')) {
    const root = document.documentElement;
    if (mode === 'light' || mode === 'dark') root.dataset.theme = mode; else delete root.dataset.theme;
    const motion = settings.get('motion');
    if (motion === 'reduce') root.dataset.motion = 'reduce'; else delete root.dataset.motion;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', bgFor(isDark()));
}

export function initTheme() {
    applyTheme();
    if (query && query.addEventListener) query.addEventListener('change', () => applyTheme());
    settings.subscribe((next, patch) => { if ('theme' in patch || 'motion' in patch) applyTheme(); });
}
