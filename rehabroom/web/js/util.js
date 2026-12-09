// util.js: tiny DOM helpers (text is always inserted as text, never as HTML), ids, toasts, dialogs.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
        if (k == null || k === false) continue;
        el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
}

// h('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, icon('x'), 'Text')
export function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, String(v));
    }
    append(el, kids);
    return el;
}
export const icon = (name, cls = '') => h('i', { class: `bx bx-${name} ${cls}`.trim(), 'aria-hidden': 'true' });
export const svgNS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs, ...kids) {
    const el = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
    for (const k of kids.flat()) if (k) el.append(k.nodeType ? k : document.createTextNode(String(k)));
    return el;
}
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function mount(el, ...kids) { clear(el); append(el, kids); return el; }

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

// Room codes: 10 characters without look-alikes (no 0/o, 1/l/i), shown as xxxx-xxxx-xx
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newRoomId() {
    const bytes = new Uint8Array(10);
    crypto.getRandomValues(bytes);
    const raw = Array.from(bytes, b => ALPHABET[b % ALPHABET.length]).join('');
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}
// Accepts a code or a pasted link; returns xxxx-xxxx-xx or ''
export function normalizeRoomId(input) {
    let s = String(input || '').trim().toLowerCase();
    const m = s.match(/(?:#\/(?:join|room)\/|[?&]room=)([a-z0-9-]+)/);
    if (m) s = m[1];
    s = s.replace(/[^a-z0-9]/g, '');
    if (s.length !== 10 || /[^a-z0-9]/.test(s)) return '';
    return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
export function randomId(n = 16) {
    const bytes = new Uint8Array(n);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, n);
}

export function mmss(totalSeconds) {
    const s = Math.max(0, Math.round(totalSeconds));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + `:${String(sec).padStart(2, '0')}`;
}
export const initials = name => (String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('') || '?').toUpperCase();

export async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
}

/* ---------- toasts ---------- */
let toastHost;
export function toast(message, { kind = '', icon: ic = 'info-circle', ms = 3400 } = {}) {
    if (!toastHost) { toastHost = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(toastHost); }
    const t = h('div', { class: `toast ${kind}` }, icon(ic), h('span', null, message));
    toastHost.append(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, ms);
}

/* ---------- dialogs ---------- */
export function modal(build) {
    const dlg = h('dialog', { class: 'modal' });
    const card = h('div', { class: 'modal-card' });
    dlg.append(card);
    const close = value => { dlg.close(); dlg.dispatchEvent(new CustomEvent('done', { detail: value })); };
    build(card, close);
    document.body.append(dlg);
    dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 50));
    dlg.addEventListener('cancel', () => dlg.dispatchEvent(new CustomEvent('done', { detail: undefined })));
    dlg.showModal();
    return new Promise(res => dlg.addEventListener('done', e => res(e.detail), { once: true }));
}
export function confirmDialog({ title, text, ok = 'OK', cancel = 'Cancel', danger = false }) {
    return modal((card, close) => {
        card.append(
            h('h2', null, title),
            text ? h('p', { class: 'muted' }, text) : null,
            h('div', { class: 'modal-actions' },
                h('button', { class: 'btn', onclick: () => close(false) }, cancel),
                h('button', { class: `btn ${danger ? 'btn--danger' : 'btn--primary'}`, onclick: () => close(true), autofocus: true }, ok))
        );
    }).then(v => !!v);
}
export function download(filename, text, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const isWrapped = () => /\bElectron\//.test(navigator.userAgent) || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
