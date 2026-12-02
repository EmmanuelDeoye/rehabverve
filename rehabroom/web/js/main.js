// main.js: starts the app, connects the screens, and moves between them.
import { h, icon, toast, isWrapped, mount } from './util.js';
import { settings, recent } from './store.js';
import { initTheme, applyTheme, isDark } from './theme.js';
import { CONFIG } from './config.js';
import { Session } from './session.js';
import { stopStream } from './media.js';
import { homeView } from './ui/home.js';
import { startView, joinView } from './ui/forms.js';
import { checkView } from './ui/check.js';
import { waitingView } from './ui/waiting.js';
import { roomView } from './ui/room.js';
import { summaryView } from './ui/summary.js';
import { settingsView } from './ui/settings.js';
import { normalizeRoomId } from './util.js';

const VERSION = '1.0.0';
const root = document.getElementById('app');
const app = { pending: null, session: null, arrival: null, view: null, installEvent: null };
window.__rr = app; // handy for support and tests

initTheme();

/* ---------- shell ---------- */
const themeBtn = h('button', { class: 'btn btn--icon btn--ghost', 'aria-label': 'Switch light or dark', title: 'Light / dark', onclick: () => {
    const next = isDark() ? 'light' : 'dark';
    settings.set({ theme: next });
    syncThemeBtn();
} }, icon('moon'));
function syncThemeBtn() { themeBtn.querySelector('i').className = `bx bx-${isDark() ? 'sun' : 'moon'}`; }
document.addEventListener('rr:theme', syncThemeBtn);
settings.subscribe((_, patch) => { if ('theme' in patch) setTimeout(syncThemeBtn, 0); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(syncThemeBtn, 0));

const topbar = h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/', 'aria-label': 'RehabRoom home' }, h('img', { src: 'assets/icons/favicon-64.png', alt: '', width: 38, height: 38 }), h('span', null, 'Rehab', h('b', null, 'Room'))),
    h('span', { class: 'grow' }), themeBtn,
    h('a', { class: 'btn btn--icon btn--ghost', href: '#/settings', 'aria-label': 'Settings' }, icon('cog')));
const main = h('main', { class: 'page', id: 'main' });
const foot = h('footer', { class: 'foot' }, 'RehabRoom · private video sessions by ', h('a', { href: CONFIG.homeUrl, target: '_blank', rel: 'noopener' }, 'RehabVerve'), ' · In an emergency call your local emergency number.');
root.append(topbar, main, foot);
syncThemeBtn();

function show(view, { chrome = true, narrow = false } = {}) {
    if (app.view && app.view.destroy) { try { app.view.destroy(); } catch (e) { /* ignore */ } }
    app.view = view;
    document.body.classList.toggle('in-room', !chrome);
    topbar.hidden = !chrome; foot.hidden = !chrome;
    main.className = `page${narrow ? ' narrow' : ''}`;
    main.hidden = false;
    mount(main, view.el);
    window.scrollTo(0, 0);
}
export const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };

/* ---------- install (PWA) ---------- */
let installBtn = null;
window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    app.installEvent = e;
    installBtn = h('button', { class: 'btn', onclick: async () => { app.installEvent.prompt(); await app.installEvent.userChoice; app.installEvent = null; installBtn.remove(); } }, icon('download'), 'Install RehabRoom');
    if (location.hash === '' || location.hash === '#/') route();
});
const installNode = () => (isWrapped() ? null : installBtn);

/* ---------- starting a session ---------- */
async function begin({ stream, hasVideo, dataSaver }) {
    const p = app.pending;
    const session = new Session({ roomId: p.roomId, role: p.role, name: p.name, minutes: p.minutes || 50 });
    session.setStream(stream, hasVideo);
    session.profile = dataSaver ? 'saver' : 'normal';
    app.session = session;
    app.arrival = null;
    const note = h('div', { class: 'card pad-lg stack center' }, h('div', { class: 'spinner', style: { margin: '0 auto' } }), h('p', { class: 'muted' }, p.role === 'host' ? 'Opening your room…' : 'Finding your session…'));
    show({ el: note }, { narrow: true });
    try {
        await session.connect();
        if (p.role === 'host') await session.openRoom(); else await session.knock();
    } catch (err) {
        const msg = err && err.message ? err.message : 'Something went wrong.';
        stopStream(stream);
        app.session = null;
        const el = h('div', { class: 'card pad-lg stack center' },
            h('div', { class: 'ico', style: { margin: '0 auto' } }), h('h1', { style: { fontSize: '1.5rem' } }, 'We could not start the session'), h('p', { class: 'muted' }, msg),
            h('div', { class: 'row wrap', style: { justifyContent: 'center' } }, h('button', { class: 'btn btn--primary', onclick: () => go(`#/check/${p.roomId}`) }, 'Try again'), h('button', { class: 'btn', onclick: () => go('#/settings') }, 'Practice mode…'), h('button', { class: 'btn btn--ghost', onclick: () => go('#/') }, 'Home')));
        show({ el }, { narrow: true });
        return;
    }
    session.addEventListener('peer', () => { if (session.role === 'guest' && app.arrival != null) session.send('arrival', { mood: app.arrival }); }, { once: true });
    go(`#/room/${p.roomId}`);
}

function shareBase() { return isWrapped() ? CONFIG.publicUrl || 'https://www.rehabverve.com.ng/rehabroom/web/' : `${location.origin}${location.pathname}`; }

function openRoomScreen(id) {
    const s = app.session;
    const exit = detail => {
        const wasHost = s.role === 'host';
        if (!wasHost && detail && !detail.self) toast('Your therapist ended the session', { icon: 'check-circle', ms: 4200 });
        go(`#/summary/${id}/${s.role}`);
    };
    const mountRoom = () => show(roomView({ session: s, shareUrl: `${shareBase()}#/join/${id}`, onExit: exit }), { chrome: false });
    if (s.role === 'guest' && s.state === 'waiting') {
        show(waitingView({ session: s, setArrival: v => { app.arrival = v; }, onLeave: () => { s.leave(); go('#/'); } }), { narrow: true });
        s.addEventListener('admitted', () => { if (location.hash === `#/room/${id}`) mountRoom(); }, { once: true });
        s.addEventListener('declined', () => {}, { once: true });
    } else mountRoom();
}

/* ---------- router ---------- */
function route() {
    const path = location.hash.replace(/^#/, '').split('?')[0] || '/';
    const [, name, arg, arg2] = path.split('/');
    if (app.session && app.session.state === 'ended' && name !== 'summary') app.session = null;

    if (!name) return show(homeView({ go, install: installNode() }));
    if (name === 'start') return show(startView({ go, setPending: p => { app.pending = p; } }), { narrow: true });
    if (name === 'join') return show(joinView({ go, code: arg, setPending: p => { app.pending = p; } }), { narrow: true });
    if (name === 'resume') {
        const id = normalizeRoomId(arg);
        if (!id) return go('#/');
        app.pending = { role: 'host', name: settings.get('name') || 'Your therapist', minutes: 50, roomId: id };
        return go(`#/check/${id}`);
    }
    if (name === 'check') {
        const id = normalizeRoomId(arg);
        if (!id) return go('#/');
        if (!app.pending || app.pending.roomId !== id) return go(`#/join/${id}`);
        return show(checkView({ pending: app.pending, go, onReady: begin }));
    }
    if (name === 'room') {
        const id = normalizeRoomId(arg);
        if (!app.session || app.session.roomId !== id || app.session.state === 'ended') {
            const known = recent.list().find(r => r.id === id);
            return go(known && known.role === 'host' ? `#/resume/${id}` : `#/join/${id}`);
        }
        return openRoomScreen(id);
    }
    if (name === 'summary') return show(summaryView({ roomId: normalizeRoomId(arg), role: arg2 === 'guest' ? 'guest' : 'host', go }), { narrow: true });
    if (name === 'settings') return show(settingsView({ go, install: installNode(), version: VERSION }), { narrow: true });
    return go('#/');
}
window.addEventListener('hashchange', route);

// A sensible warning if someone closes the page in the middle of a session
window.addEventListener('beforeunload', e => { if (app.session && ['live', 'reconnecting'].includes(app.session.state)) { e.preventDefault(); e.returnValue = ''; } });

// Links from the web ("?room=xxxx") open the join screen
(() => {
    const q = new URLSearchParams(location.search).get('room');
    if (q && !location.hash) location.hash = `#/join/${normalizeRoomId(q) || ''}`;
})();

route();

// Offline-ready web app (not needed inside the desktop and Android apps, which carry their own copy)
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !isWrapped()) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
