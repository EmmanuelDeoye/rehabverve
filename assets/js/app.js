// app.js — the shared RehabVerve shell and helpers.
// Header, drawer, tab bar, footer, sign-in dialog, theme switch, announcements,
// house ads, page-view counts, toasts and safe-rendering helpers.
(function () {
    'use strict';
    const RV = window.RV = window.RV || {};
    const D = RV.data;
    // Firebase arrives after the shell is drawn: firebase-init.js calls RV._fbReady().
    let fb = null;
    let fbResolve;
    RV.ready = new Promise(resolve => { fbResolve = resolve; });

    /* ================================================================== */
    /* Small helpers                                                       */
    /* ================================================================== */
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
    RV.$ = $;
    RV.$$ = $$;

    const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    RV.esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ESC[c]);

    // Only web links, local pages and local assets — never javascript: or data: URLs.
    RV.safeUrl = (value, fallback = '') => {
        const s = String(value == null ? '' : value).trim();
        if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
        if (/^(mailto|tel):[^\s"'<>]+$/i.test(s)) return s;
        if (/^(\.\/)?(assets\/|[a-z0-9_-]+\.html)[^\s"'<>]*$/i.test(s)) return s;
        if (/^#[\w-]*$/.test(s)) return s;
        if (/^#\/[\w\-/]*(\?[^\s"'<>#]*)?$/.test(s)) return s;
        return fallback;
    };
    RV.img = (value, fallback = 'assets/img/profile.png') => {
        const raw = String(value == null ? '' : value).trim();
        if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(raw)) return raw;
        const u = RV.safeUrl(raw);
        return /^(https:|assets\/|\.\/assets\/)/i.test(u) ? u : fallback;
    };

    RV.params = new URLSearchParams(location.search);
    RV.debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
    RV.lower = v => String(v == null ? '' : v).toLowerCase();
    RV.store = {
        get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
    };
    RV.list = obj => Object.entries(obj || {}).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => ({ ...v, id }));
    RV.ts = v => { const n = Number(v); return n > 0 ? n : (v ? Date.parse(v) || 0 : 0); };
    RV.date = (v, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => {
        const t = RV.ts(v);
        return t ? new Date(t).toLocaleDateString('en-GB', opts) : '';
    };
    RV.dateTime = v => {
        const t = RV.ts(v);
        return t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    };
    RV.today = () => new Date().toISOString().slice(0, 10);
    RV.digits = v => String(v || '').replace(/[^\d]/g, '');

    RV.money = (amount, currency = 'NGN') => {
        const n = Number(amount);
        if (!isFinite(n) || n <= 0) return '';
        const sym = D.CURRENCIES[currency] || (currency + ' ');
        return sym + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
    };
    // "₦10,000 – ₦25,000 / session" for any listing with priceMin / priceMax
    RV.priceRange = p => {
        if (!p) return '';
        const cur = p.currency || 'NGN';
        const lo = RV.money(p.priceMin, cur), hi = RV.money(p.priceMax, cur);
        const unit = D.PRICE_UNITS[p.priceUnit] ? ' / ' + D.PRICE_UNITS[p.priceUnit] : '';
        if (lo && hi && Number(p.priceMax) > Number(p.priceMin)) return `${lo} – ${hi}${unit}`;
        if (lo) return `From ${lo}${unit}`;
        if (hi) return `Up to ${hi}${unit}`;
        return '';
    };
    RV.coverageText = p => {
        const c = (p && p.coverage) || {};
        const parts = [c.areas, c.states].filter(Boolean).join(' · ');
        if (c.nationwide) return parts ? `${parts} · nationwide online` : 'Nationwide (online)';
        return parts;
    };
    RV.place = p => [p && p.city, p && p.state, p && p.country].filter(Boolean).join(', ') || (p && (p.location || p.address)) || '';
    RV.waLink = (number, text) => {
        const n = RV.digits(number);
        return n ? `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}` : '';
    };
    RV.stars = n => {
        const v = Math.round(Number(n) || 0);
        return '★★★★★'.slice(0, v) + '☆☆☆☆☆'.slice(0, 5 - v);
    };
    RV.optionList = (items, selected) => items.map(i => {
        const value = typeof i === 'string' ? i : i.value;
        const label = typeof i === 'string' ? i : (i.label || i.value);
        return `<option value="${RV.esc(value)}"${String(selected) === String(value) ? ' selected' : ''}>${RV.esc(label)}</option>`;
    }).join('');

    /* ---------- safe HTML ---------- */
    const PROFILES = {
        article: {
            tags: 'p br strong b em i u s h2 h3 h4 ul ol li blockquote a img figure figcaption hr span div table thead tbody tr td th code pre small sup sub',
            attrs: 'href src alt title colspan rowspan'
        },
        form: {
            tags: 'h2 h3 h4 p br strong em ul ol li div span small label input textarea',
            attrs: 'type name value rows min max step placeholder class',
            classes: 'q q-text q-options intro privacy'
        },
        report: {
            tags: 'h3 h4 p br strong em ul ol li a span',
            attrs: 'href class',
            classes: 'referral privacy'
        }
    };
    const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript', 'link', 'meta', 'base', 'frame', 'frameset', 'button', 'select', 'option', 'form']);

    RV.sanitize = (html, profileName = 'article') => {
        const prof = PROFILES[profileName];
        const tags = new Set(prof.tags.split(' '));
        const attrs = new Set(prof.attrs.split(' '));
        const classes = new Set((prof.classes || '').split(' ').filter(Boolean));
        const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
        const out = document.createElement('div');
        (function walk(src, dest) {
            src.childNodes.forEach(node => {
                if (node.nodeType === 3) { dest.appendChild(document.createTextNode(node.textContent)); return; }
                if (node.nodeType !== 1) return;
                const tag = node.tagName.toLowerCase();
                if (DROP.has(tag)) return;
                if (!tags.has(tag)) { walk(node, dest); return; }
                const el = document.createElement(tag);
                Array.from(node.attributes).forEach(({ name, value }) => {
                    const n = name.toLowerCase();
                    if (!attrs.has(n)) return;
                    if (n === 'href' || n === 'src') {
                        const u = RV.safeUrl(value);
                        if (u && !(n === 'src' && /^(mailto|tel):/i.test(u))) el.setAttribute(n, u);
                    } else if (n === 'class') {
                        const keep = value.split(/\s+/).filter(c => classes.has(c));
                        if (keep.length) el.setAttribute('class', keep.join(' '));
                    } else {
                        el.setAttribute(n, value.slice(0, 300));
                    }
                });
                if (tag === 'a' && /^https?:/i.test(el.getAttribute('href') || '')) {
                    el.setAttribute('target', '_blank');
                    el.setAttribute('rel', 'noopener noreferrer nofollow');
                }
                if (tag === 'img') el.setAttribute('loading', 'lazy');
                if (tag === 'input' && !['radio', 'checkbox', 'text', 'number', 'range'].includes((el.getAttribute('type') || 'text').toLowerCase())) {
                    el.setAttribute('type', 'text');
                }
                walk(node, el);
                dest.appendChild(el);
            });
        })(doc.body, out);
        return out.innerHTML;
    };

    // Plain text with light formatting (**bold**, *italic*, >>quote<<, links) → safe HTML.
    RV.formatText = text => {
        const safe = RV.esc(String(text || '').replace(/\r/g, '')).trim();
        if (!safe) return '';
        return safe.split(/\n{2,}/).map(block => {
            let b = block
                .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
                .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
                .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener noreferrer nofollow">$1</a>')
                .replace(/\n/g, '<br>');
            if (/^&gt;&gt;([\s\S]*)&lt;&lt;$/.test(b)) return `<blockquote>${b.slice(8, -8)}</blockquote>`;
            if (/^#{2,3}\s/.test(b)) return `<h3>${b.replace(/^#{2,3}\s/, '')}</h3>`;
            return `<p>${b}</p>`;
        }).join('');
    };
    // Rich content stored either as HTML or as plain text.
    RV.richText = content => (/<\/?(p|h[1-6]|ul|ol|li|br|strong|em|a|img|blockquote|div)\b/i.test(content || '')
        ? RV.sanitize(content, 'article')
        : RV.formatText(content));

    /* ---------- toasts & dialogs ---------- */
    RV.toast = (message, type = 'info', ms = 3800) => {
        let host = $('.toasts');
        if (!host) {
            host = document.createElement('div');
            host.className = 'toasts';
            host.setAttribute('role', 'status');
            host.setAttribute('aria-live', 'polite');
            document.body.appendChild(host);
        }
        const icon = type === 'success' ? 'bx-check-circle' : type === 'error' ? 'bx-error-circle' : 'bx-info-circle';
        const t = document.createElement('div');
        t.className = `toast ${type}`;
        t.innerHTML = `<i class='bx ${icon}'></i><span></span>`;
        t.lastChild.textContent = message;
        host.appendChild(t);
        setTimeout(() => t.remove(), ms);
    };

    // Opens a <dialog>. `body` is an HTML string (already escaped by the caller) or a node.
    RV.dialog = ({ title, body, wide = false, onClose } = {}) => {
        const dlg = document.createElement('dialog');
        dlg.className = 'modal' + (wide ? ' wide' : '');
        dlg.innerHTML = `<div class="modal-head"><h3></h3><button type="button" class="modal-close" aria-label="Close"><i class='bx bx-x'></i></button></div><div class="modal-body"></div>`;
        dlg.querySelector('h3').textContent = title || '';
        const bodyEl = dlg.querySelector('.modal-body');
        if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
        dlg.querySelector('.modal-close').addEventListener('click', () => dlg.close());
        dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
        dlg.addEventListener('close', () => { if (onClose) onClose(); dlg.remove(); });
        document.body.appendChild(dlg);
        dlg.showModal();
        return dlg;
    };

    RV.confirm = (message, { ok = 'Confirm', danger = false } = {}) => new Promise(resolve => {
        let answer = false;
        const dlg = RV.dialog({
            title: 'Please confirm',
            body: `<p>${RV.esc(message)}</p><div class="form-actions"><button type="button" class="btn" data-no>Cancel</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${RV.esc(ok)}</button></div>`,
            onClose: () => resolve(answer)
        });
        dlg.querySelector('[data-no]').onclick = () => dlg.close();
        dlg.querySelector('[data-yes]').onclick = () => { answer = true; dlg.close(); };
    });

    RV.busy = (btn, on, label) => {
        if (!btn) return;
        if (on) {
            btn.dataset.label = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = `<i class='bx bx-loader-alt bx-spin'></i> ${RV.esc(label || 'Please wait…')}`;
        } else {
            btn.disabled = false;
            if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
        }
    };

    RV.formValues = form => {
        const out = {};
        Array.from(form.elements).forEach(el => {
            if (!el.name || el.disabled) return;
            if (el.type === 'checkbox') {
                if (form.querySelectorAll(`[name="${CSS.escape(el.name)}"]`).length > 1) {
                    out[el.name] = out[el.name] || [];
                    if (el.checked) out[el.name].push(el.value);
                } else out[el.name] = el.checked;
            } else if (el.type === 'radio') {
                if (el.checked) out[el.name] = el.value;
            } else if (el.type !== 'file' && el.type !== 'submit' && el.type !== 'button') {
                out[el.name] = el.value.trim();
            }
        });
        return out;
    };

    RV.errorMessage = err => {
        const code = (err && err.code) || '';
        const map = {
            'auth/invalid-email': 'That email address is not valid.',
            'auth/user-not-found': 'No account uses that email address.',
            'auth/wrong-password': 'The password is incorrect.',
            'auth/invalid-credential': 'The email or password is incorrect.',
            'auth/invalid-login-credentials': 'The email or password is incorrect.',
            'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
            'auth/weak-password': 'Choose a password with at least 6 characters.',
            'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
            'auth/network-request-failed': 'You seem to be offline. Check your connection and try again.',
            'auth/requires-recent-login': 'For your security, please sign in again and retry.',
            'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
            'auth/cancelled-popup-request': 'Google sign-in was closed before it finished.',
            'auth/account-exists-with-different-credential': 'This email already has a RehabVerve account. Sign in with your email and password.',
            'auth/unauthorized-domain': 'Google sign-in is not available on this address. Please use www.rehabverve.com.ng.',
            'auth/operation-not-allowed': 'Google sign-in is not available right now. Please use your email and password.',
            PERMISSION_DENIED: 'You do not have permission to do that.',
            'storage/unauthorized': 'That file type or size is not allowed.'
        };
        if (map[code]) return map[code];
        // The browser could not reach a Cloud Function at all (not deployed, blocked or offline)
        if ((code === 'functions/internal' && /^internal( \[\d+\])?$/i.test((err && err.message) || '')) || code === 'functions/not-found') {
            return 'We could not reach our AI service. Please try again in a moment.';
        }
        if (/permission_denied/i.test((err && err.message) || '')) return map.PERMISSION_DENIED;
        // Firebase Functions add the HTTP status to messages ("… [429]"); people do not need it
        return String((err && err.message) || 'Something went wrong. Please try again.').replace(/ \[\d+\]$/, '');
    };

    // Upload a file to Firebase Storage and return its download URL.
    RV.upload = async (path, file, onProgress) => {
        if (fb && !fb.storage && RV.loadSdk) await RV.loadSdk(['storage']);
        if (!fb || !fb.storage) throw new Error('File uploads are not available right now. Check your connection and try again.');
        return put(path, file, onProgress);
    };
    const put = (path, file, onProgress) => new Promise((resolve, reject) => {
        const task = fb.storage.ref(path).put(file, { contentType: file.type });
        task.on('state_changed',
            s => onProgress && onProgress(Math.round((s.bytesTransferred / s.totalBytes) * 100)),
            reject,
            () => task.snapshot.ref.getDownloadURL().then(resolve, reject));
    });
    RV.fileName = file => `${Date.now()}_${String(file.name || 'file').replace(/[^\w.-]+/g, '_').slice(-80)}`;
    RV.checkFile = (file, { maxMb = 5, types = /^image\// } = {}) => {
        if (!file) return null;
        if (file.size > maxMb * 1024 * 1024) return `Files must be smaller than ${maxMb} MB.`;
        if (!types.test(file.type)) return 'That file type is not supported.';
        return null;
    };

    /* ================================================================== */
    /* Site config (admin-editable contacts and plans)                     */
    /* ================================================================== */
    let configPromise;
    RV.config = () => {
        if (configPromise) return configPromise;
        const cached = (() => { try { return JSON.parse(sessionStorage.getItem('rv-config') || 'null'); } catch (e) { return null; } })();
        const merge = c => ({ ...D.DEFAULT_CONFIG, ...(c || {}), social: { ...D.DEFAULT_CONFIG.social, ...((c && c.social) || {}) }, plans: (c && Array.isArray(c.plans) && c.plans.length) ? c.plans : D.DEFAULT_CONFIG.plans });
        if (cached && Date.now() - cached.t < 600000) { configPromise = Promise.resolve(merge(cached.c)); return configPromise; }
        configPromise = RV.ready.then(f => (f ? f.db.ref('siteConfig').once('value') : null))
            .then(s => {
                if (!s) return merge(null);
                const c = s.val();
                try { sessionStorage.setItem('rv-config', JSON.stringify({ t: Date.now(), c })); } catch (e) { /* ignore */ }
                return merge(c);
            })
            .catch(() => merge(null));
        return configPromise;
    };

    /* ================================================================== */
    /* Theme                                                                */
    /* ================================================================== */
    // Theme: "light", "dark" or "system" (follow the device). The choice is saved as rv-theme and applied
    // before first paint by assets/js/theme.js; this is the API the toggles and Settings use.
    (function () {
        const KEY = 'rv-theme';
        const root = document.documentElement;
        const prefersDark = () => !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
        const saved = () => { try { return localStorage.getItem(KEY) || 'system'; } catch (e) { return 'system'; } };
        function sync() {
            const dark = root.getAttribute('data-theme') === 'dark';
            document.querySelectorAll('[data-theme-toggle]').forEach(b => {
                const icon = b.querySelector('i');
                if (icon) icon.className = `bx ${dark ? 'bx-sun' : 'bx-moon'}`;
                const label = b.querySelector('.theme-label');
                if (label) label.textContent = dark ? 'Light mode' : 'Dark mode';
                b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
                b.setAttribute('title', dark ? 'Light mode' : 'Dark mode');
            });
            document.querySelectorAll('[data-theme-choice]').forEach(r => { r.checked = r.value === saved(); });
        }
        function apply(dark) {
            root.setAttribute('data-theme', dark ? 'dark' : 'light');
            root.style.colorScheme = dark ? 'dark' : 'light';
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.setAttribute('content', dark ? '#1e222a' : '#e4e9f1');
            sync();
            document.dispatchEvent(new CustomEvent('rv:theme', { detail: dark ? 'dark' : 'light' }));
        }
        RV.theme = {
            mode: saved,
            get: () => (root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'),
            set(mode) {
                try { if (mode === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (e) { /* storage blocked */ }
                apply(mode === 'dark' || (mode === 'system' && prefersDark()));
            },
            toggle() { this.set(this.get() === 'dark' ? 'light' : 'dark'); },
            sync
        };
        document.addEventListener('click', e => {
            const t = e.target.closest('[data-theme-toggle]');
            if (t) RV.theme.toggle();
        });
        document.addEventListener('rv:route', sync);
    })();

    /* ================================================================== */
    /* Auth state                                                           */
    /* ================================================================== */
    const state = { ready: false, user: null, profile: null, isAdmin: false };
    RV.state = state;
    const listeners = [];
    // Callbacks added by a screen are dropped when the visitor leaves it (see router.js)
    RV.onAuth = cb => {
        listeners.push(cb);
        if (RV._track) RV._track(() => { const i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1); });
        if (state.ready) cb(state);
    };
    const emit = () => listeners.forEach(cb => { try { cb(state); } catch (e) { console.error(e); } });

    let pendingAuth = [];
    RV.requireAuth = (reason) => {
        if (state.user) return Promise.resolve(state.user);
        return new Promise((resolve, reject) => {
            pendingAuth.push({ resolve, reject });
            RV.openAuth('signin', reason);
        });
    };

    async function loadAccount(user) {
        const db = fb.db;
        const [profileSnap, adminSnap] = await Promise.all([
            db.ref('userdata/' + user.uid).once('value').catch(() => null),
            db.ref('admins/' + user.uid).once('value').catch(() => null)
        ]);
        let profile = profileSnap && profileSnap.val();
        if (!profile) {
            profile = { name: user.displayName || (user.email || '').split('@')[0], email: user.email || '', role: 'regular', createdAt: Date.now() };
            db.ref('userdata/' + user.uid).set(profile).catch(err => console.warn('Could not create profile', err));
        }
        state.profile = profile;
        state.isAdmin = !!(adminSnap && adminSnap.val() === true);
        // Professionals and centers keep their picture on their listing (img, or the old "ing")
        const pic = path => db.ref(path).once('value').then(s => s.val()).catch(() => null);
        const [proImg, proIng, centerImg, centerIng] = await Promise.all([
            pic(`professionals/${user.uid}/img`), pic(`professionals/${user.uid}/ing`),
            pic(`centers/${user.uid}/img`), pic(`centers/${user.uid}/ing`)
        ]);
        state.listingPhoto = [proImg, proIng, centerImg, centerIng].find(v => RV.img(v, '')) || '';
    }

    function startPresence(uid) {
        const ref = fb.db.ref('status/' + uid);
        fb.db.ref('.info/connected').on('value', snap => {
            if (snap.val() !== true || !state.user || state.user.uid !== uid) return;
            ref.onDisconnect().set({ state: 'offline', last_changed: fb.TIMESTAMP })
                .then(() => ref.set({ state: 'online', last_changed: fb.TIMESTAMP }))
                .catch(() => { /* rules or offline */ });
        });
    }

    function watchAuth() {
        fb.auth.onAuthStateChanged(async user => {
            state.user = user;
            state.profile = null;
            state.isAdmin = false;
            state.listingPhoto = '';
            if (user) {
                await loadAccount(user);
                startPresence(user.uid);
                pendingAuth.forEach(p => p.resolve(user));
                pendingAuth = [];
            }
            state.ready = true;
            renderAccount();
            emit();
        });
    }

    RV.signOut = async () => {
        if (state.user) {
            try { await fb.db.ref('status/' + state.user.uid).set({ state: 'offline', last_changed: fb.TIMESTAMP }); } catch (e) { /* ignore */ }
        }
        await fb.auth.signOut();
        RV.toast('You are signed out.');
    };

    /* ================================================================== */
    /* Shell markup                                                         */
    /* ================================================================== */
    const LOGO = `<img src="assets/img/logo-96.png" width="40" height="40" alt="" decoding="async">`;
    RV.logo = LOGO;
    // The RehabVerve brand: the puzzle logo and the "Rehab" + gradient "Verve" wordmark
    const BRAND = `<span class="vv-logo">${LOGO}</span><span class="vv-word">Rehab<b>Verve</b></span>`;

    const NAV = [
        { id: 'home', href: '#/', icon: 'bx-home-alt-2', label: 'Home' },
        { id: 'professionals', href: '#/professionals', icon: 'bx-group', label: 'Professionals' },
        { id: 'teletherapy', href: '#/teletherapy', icon: 'bx-video', label: 'Teletherapy' },
        { id: 'centers', href: '#/centers', icon: 'bx-buildings', label: 'Centers' },
        { id: 'classes', href: '#/classes', icon: 'bx-book-open', label: 'Classes' },
        { id: 'news', href: '#/updates', icon: 'bx-news', label: 'News' }
    ];

    function headerHTML() {
        const links = NAV.map(n => `
                        <li class="nav__item"><a href="${n.href}" class="nav__link" data-nav="${n.id}"><i class='bx ${n.icon}'></i><span>${n.label}</span></a></li>`).join('');
        return `
        <a class="skip-link" href="#main">Skip to content</a>
        <header class="l-header" id="vv-header">
            <nav class="nav vv-nav" aria-label="Main">
                <a href="#/" class="vv-brand" aria-label="RehabVerve home">${BRAND}</a>
                <div class="nav__menu" id="rv-drawer">
                    <div class="vv-drawer-head">
                        <span class="vv-brand">${BRAND}</span>
                        <button class="vv-drawer-close" id="rv-drawer-close" type="button" aria-label="Close menu"><i class='bx bx-x'></i></button>
                    </div>
                    <ul class="nav__list">${links}
                    </ul>
                    <div class="vv-drawer-extra">
                        <a href="#/assessment" class="vv-btn vv-btn--violet" data-nav="assessment"><i class='bx bx-bot'></i> AI Quick Assessment</a>
                        <button type="button" class="vv-btn" data-theme-toggle><i class='bx bx-moon'></i> <span class="theme-label">Dark mode</span></button>
                        <div class="vv-drawer-account" id="rv-drawer-account"></div>
                        <div class="vv-drawer-legal"><a href="#/privacy">Privacy</a><a href="#/terms">Terms</a></div>
                    </div>
                </div>
                <div class="vv-scrim" id="rv-backdrop"></div>
                <div class="vv-actions">
                    <a href="#/assessment" class="vv-btn vv-btn--ghost vv-btn--sm vv-hide-mobile" data-nav="assessment" aria-label="AI Assessment" title="AI Assessment"><i class='bx bx-bot'></i> AI Assessment</a>
                    <button type="button" class="vv-btn vv-btn--ghost vv-btn--sm vv-back" id="rv-back" aria-label="Go back" title="Back" hidden><i class='bx bx-chevron-left'></i></button>
                    <button type="button" class="vv-btn vv-btn--ghost vv-btn--sm vv-theme" data-theme-toggle aria-label="Switch to dark mode" title="Dark mode"><i class='bx bx-moon'></i></button>
                    <div class="user-menu rv-bell" id="rv-bell">
                        <button type="button" class="vv-btn vv-btn--ghost vv-btn--sm rv-bell-btn" id="rv-bell-btn" aria-label="Notifications" title="Notifications" aria-haspopup="true" aria-expanded="false"><i class='bx bx-bell'></i><span class="rv-bell-count" id="rv-bell-count" hidden></span></button>
                        <div class="user-menu-panel rv-bell-panel" id="rv-bell-panel" hidden></div>
                    </div>
                    <div class="auth-buttons" id="rv-account"></div>
                    <button type="button" class="nav__toggle" id="rv-menu" aria-label="Open menu" aria-controls="rv-drawer" aria-expanded="false"><i class='bx bx-menu-alt-right'></i></button>
                </div>
            </nav>
        </header>
        <div class="announce" id="rv-announce" hidden></div>`;
    }

    function tabbarHTML() {
        const tabs = [
            { id: 'home', href: '#/', icon: 'bx-home-alt-2', label: 'Home' },
            { id: 'professionals', href: '#/professionals', icon: 'bx-group', label: 'Network' },
            { id: 'teletherapy', href: '#/teletherapy', icon: 'bx-video', label: 'Teletherapy', fab: true },
            { id: 'centers', href: '#/centers', icon: 'bx-buildings', label: 'Centers' },
            { id: 'news', href: '#/updates', icon: 'bx-news', label: 'News' }
        ];
        return `<nav class="vv-tabbar" id="vv-tabbar" aria-label="Quick navigation">${tabs.map(t => `
            <a href="${t.href}" class="vv-tab${t.fab ? ' vv-tab--fab' : ''}" data-nav="${t.id}"><i class='bx ${t.icon}'></i><span>${t.label}</span></a>`).join('')}
        </nav>`;
    }

    // Highlights the current screen in the header, menu and tab bar
    RV.markNav = (page, footer = true) => {
        $$('[data-nav]').forEach(a => {
            const on = a.dataset.nav === page;
            a.classList.toggle('active-link', on && a.classList.contains('nav__link'));
            a.classList.toggle('is-active', on && a.classList.contains('vv-tab'));
            if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        });
        const f = $('.modern-footer');
        if (f) f.hidden = !footer;
        document.body.dataset.page = page;
    };

    // Plain links to the crawlable pages (assets/js/seo-links.js, generated by tools/seo): they let search
    // engines reach every specialist, condition and city page from the home page.
    function browseLinks() {
        const L = RV.seoLinks;
        if (!L) return '';
        const col = (title, items, n) => `<div class="footer-seo-col"><h4>${title}</h4><ul>${(items || []).slice(0, n).map(([h, l]) => `<li><a href="${RV.esc(h)}">${RV.esc(l)}</a></li>`).join('')}</ul></div>`;
        return `<nav class="footer-seo" aria-label="Browse care">${col('Specialists', L.specialists, 14)}${col('Conditions', L.conditions, 8)}${col('Places', L.places, 10)}${col('Guides and services', L.services, 8)}</nav>`;
    }

    function footerHTML(cfg) {
        const s = cfg.social || {};
        const social = [['facebook', 'bxl-facebook'], ['instagram', 'bxl-instagram'], ['x', 'bxl-twitter'], ['linkedin', 'bxl-linkedin']]
            .filter(([k]) => RV.safeUrl(s[k]))
            .map(([k, icon]) => `<a href="${RV.esc(RV.safeUrl(s[k]))}" target="_blank" rel="noopener" aria-label="${k}"><i class='bx ${icon}'></i></a>`).join('');
        const wa = RV.waLink(cfg.whatsapp, 'Hello RehabVerve!');
        const phone = RV.digits(cfg.phone) ? '+' + RV.digits(cfg.phone) : '';
        return `
        <footer class="modern-footer">
            <div class="footer-grid">
                <div class="footer-column">
                    <div class="footer-brand-row">${BRAND}</div>
                    <p>The rehabilitation and mental health network for Africa — connecting patients, families, therapists and care centers.</p>
                    <div class="social-links">${social}${wa ? `<a href="${wa}" target="_blank" rel="noopener" aria-label="WhatsApp"><i class='bx bxl-whatsapp'></i></a>` : ''}</div>
                </div>
                <div class="footer-column">
                    <h4>Explore</h4>
                    <ul>
                        <li><a href="#/professionals">Professionals</a></li>
                        <li><a href="#/teletherapy">Teletherapy</a></li>
                        <li><a href="#/centers">Centers</a></li>
                        <li><a href="#/classes">Classes</a></li>
                        <li><a href="#/updates">Health News</a></li>
                        <li><a href="#/assessment">AI Assessment</a></li>
                        <li><a href="#/join">Join the Network</a></li>
                    </ul>
                </div>
                <div class="footer-column">
                    <h4>Contact</h4>
                    <div class="contact-info">
                        ${cfg.address ? `<p><i class='bx bx-map'></i> ${RV.esc(cfg.address)}</p>` : ''}
                        ${phone ? `<p><i class='bx bx-phone'></i> <a href="tel:${RV.esc(phone)}">${RV.esc(cfg.phone)}</a></p>` : ''}
                        ${cfg.email ? `<p><i class='bx bx-envelope'></i> <a href="mailto:${RV.esc(cfg.email)}">${RV.esc(cfg.email)}</a></p>` : ''}
                    </div>
                </div>
                <div class="footer-column">
                    <h4>Need help?</h4>
                    <p>Ask our AI assistant, or message the care team on WhatsApp.</p>
                    <div class="footer-help">
                        <button type="button" class="vv-btn vv-btn--primary vv-btn--sm" data-open-chat><i class='bx bx-message-rounded-dots'></i> Chat with us</button>
                        ${wa ? `<a class="vv-btn vv-btn--sm" href="${wa}" target="_blank" rel="noopener"><i class='bx bxl-whatsapp'></i> WhatsApp</a>` : ''}
                    </div>
                </div>
            </div>
            ${browseLinks()}
            <div class="vv-footer-mega" aria-hidden="true">REHABVERVE</div>
            <div class="footer-bottom">
                <p>&copy; ${new Date().getFullYear()} RehabVerve. All rights reserved.</p>
                <div class="legal-links">
                    <a href="#/privacy">Privacy Policy</a>
                    <a href="#/terms">Terms of Service</a>
                    <a href="#/settings">My account</a>
                </div>
            </div>
        </footer>`;
    }

    function authDialogHTML() {
        return `
        <dialog class="modal" id="rv-auth" aria-labelledby="rv-auth-title">
            <div class="modal-head"><h3 id="rv-auth-title">Welcome to RehabVerve</h3><button type="button" class="modal-close" data-close aria-label="Close"><i class='bx bx-x'></i></button></div>
            <div class="modal-body">
                <p class="muted mb-0" id="rv-auth-reason" hidden></p>
                <div class="tabs mt-2" role="tablist">
                    <button type="button" role="tab" aria-selected="true" data-tab="signin">Sign in</button>
                    <button type="button" role="tab" aria-selected="false" data-tab="signup">Create account</button>
                </div>
                <button type="button" class="btn btn-block rv-google mt-2" id="rv-auth-google">
                    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
                    <span>Continue with Google</span>
                </button>
                <p class="center muted mb-0 mt-2 rv-or"><span>or use your email</span></p>
                <form id="rv-auth-form" class="stack mt-2" novalidate>
                    <div class="form-msg error" id="rv-auth-error" hidden></div>
                    <label class="field" data-only="signup" hidden><span>Full name</span><input name="name" autocomplete="name" maxlength="120"></label>
                    <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="email" required></label>
                    <label class="field"><span>Password</span>
                        <span class="password-wrap"><input name="password" type="password" autocomplete="current-password" minlength="6" required><button type="button" data-peek aria-label="Show password"><i class='bx bx-show'></i></button></span>
                    </label>
                    <p class="hint mb-0" data-only="signup" hidden>By creating an account you agree to our <a href="#/terms" target="_blank">Terms</a> and <a href="#/privacy" target="_blank">Privacy Policy</a>.</p>
                    <button type="submit" class="btn btn-primary btn-block" id="rv-auth-submit">Sign in</button>
                    <p class="center mb-0" data-only="signin"><a href="#/forgot-password">Forgot your password?</a></p>
                </form>
            </div>
        </dialog>`;
    }

    let authMode = 'signin';
    function setAuthMode(mode) {
        authMode = mode;
        const dlg = $('#rv-auth');
        $$('[data-tab]', dlg).forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === mode)));
        $$('[data-only]', dlg).forEach(el => { el.hidden = el.dataset.only !== mode; });
        $('#rv-auth-submit').textContent = mode === 'signin' ? 'Sign in' : 'Create account';
        $('#rv-auth-form [name=password]').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
        $('#rv-auth-error').hidden = true;
    }

    RV.openAuth = (mode = 'signin', reason = '') => {
        const dlg = $('#rv-auth');
        if (!dlg) return;
        setAuthMode(mode);
        const r = $('#rv-auth-reason');
        r.textContent = reason || '';
        r.hidden = !reason;
        if (!dlg.open) dlg.showModal();
        setTimeout(() => $('#rv-auth-form [name=email]').focus(), 30);
    };

    function wireAuthDialog() {
        const dlg = $('#rv-auth');
        const form = $('#rv-auth-form');
        const err = $('#rv-auth-error');
        dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
        dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
        dlg.addEventListener('close', () => {
            if (!state.user && pendingAuth.length) {
                pendingAuth.forEach(p => p.reject(new Error('Sign-in cancelled')));
                pendingAuth = [];
            }
        });
        $$('[data-tab]', dlg).forEach(b => b.addEventListener('click', () => setAuthMode(b.dataset.tab)));
        // Google: a popup where it can open; a full-page redirect where popups are blocked (some phone browsers).
        // A new Google account gets its RehabVerve profile from loadAccount (userdata/{uid}), like any first sign-in.
        $('#rv-auth-google', dlg).addEventListener('click', async e => {
            const btn = e.currentTarget;
            err.hidden = true;
            const provider = new firebase.auth.GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            RV.busy(btn, true, 'Opening Google…');
            try {
                const cred = await fb.auth.signInWithPopup(provider);
                dlg.close();
                const isNew = cred && cred.additionalUserInfo && cred.additionalUserInfo.isNewUser;
                RV.toast(isNew ? 'Your account is ready — welcome to RehabVerve!' : 'Welcome back!', 'success');
            } catch (error) {
                if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error && error.code)) {
                    try { sessionStorage.setItem('rv-google-redirect', '1'); } catch (x) { /* storage blocked */ }
                    await fb.auth.signInWithRedirect(provider).catch(x => { err.textContent = RV.errorMessage(x); err.hidden = false; });
                    return;
                }
                err.textContent = RV.errorMessage(error);
                err.hidden = false;
            } finally {
                RV.busy(btn, false);
            }
        });
        // back from a Google redirect: say welcome, or show why it did not work
        let fromRedirect = false;
        try { fromRedirect = sessionStorage.getItem('rv-google-redirect') === '1'; sessionStorage.removeItem('rv-google-redirect'); } catch (x) { /* storage blocked */ }
        if (fromRedirect) {
            fb.auth.getRedirectResult().then(cred => {
                if (cred && cred.user) RV.toast(cred.additionalUserInfo && cred.additionalUserInfo.isNewUser ? 'Your account is ready — welcome to RehabVerve!' : 'Welcome back!', 'success');
            }).catch(error => { RV.openAuth('signin'); err.textContent = RV.errorMessage(error); err.hidden = false; });
        }
        $('[data-peek]', dlg).addEventListener('click', e => {
            const input = form.password;
            input.type = input.type === 'password' ? 'text' : 'password';
            e.currentTarget.innerHTML = `<i class='bx ${input.type === 'password' ? 'bx-show' : 'bx-hide'}'></i>`;
        });
        form.addEventListener('submit', async e => {
            e.preventDefault();
            err.hidden = true;
            const { name, email, password } = RV.formValues(form);
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Enter a valid email address.'; err.hidden = false; return; }
            if (password.length < 6) { err.textContent = 'Passwords have at least 6 characters.'; err.hidden = false; return; }
            if (authMode === 'signup' && !name) { err.textContent = 'Please enter your name.'; err.hidden = false; return; }
            const btn = $('#rv-auth-submit');
            RV.busy(btn, true, authMode === 'signin' ? 'Signing in…' : 'Creating account…');
            try {
                if (authMode === 'signin') {
                    await fb.auth.signInWithEmailAndPassword(email, password);
                } else {
                    const cred = await fb.auth.createUserWithEmailAndPassword(email, password);
                    await cred.user.updateProfile({ displayName: name }).catch(() => {});
                    await fb.db.ref('userdata/' + cred.user.uid).set({ name, email, role: 'regular', createdAt: Date.now() });
                }
                form.reset();
                dlg.close();
                RV.toast(authMode === 'signin' ? 'Welcome back!' : 'Your account is ready — welcome to RehabVerve!', 'success');
            } catch (error) {
                err.textContent = RV.errorMessage(error);
                err.hidden = false;
            } finally {
                RV.busy(btn, false);
            }
        });
    }

    function renderAccount() {
        const host = $('#rv-account');
        const drawer = $('#rv-drawer-account');
        if (!host) return;
        const u = state.user;
        if (!u) {
            document.body.classList.remove('signed-in');
            host.innerHTML = `<button type="button" class="vv-btn vv-btn--primary vv-btn--sm" data-signin aria-label="Sign in"><i class='bx bx-log-in vv-signin-ico'></i><span class="vv-signin-label">Sign in</span></button>`;
            drawer.innerHTML = `<button type="button" class="vv-btn vv-btn--primary" data-signin><i class='bx bx-log-in'></i> Sign in or create account</button>
                <a href="#/join" class="vv-btn"><i class='bx bx-user-plus'></i> Join the network</a>
                <button type="button" class="vv-btn" data-install hidden><i class='bx bx-download'></i> Install the app</button>`;
        } else {
            const p = state.profile || {};
            const name = p.name || u.displayName || u.email;
            const links = [
                ['bx-user', 'My profile', `#/profile?id=${encodeURIComponent(u.uid)}`],
                ['bx-calendar-check', 'My bookings', '#/settings/bookings'],
                ['bx-book-open', 'My classes', '#/classes/mine'],
                ['bx-cog', 'Settings', '#/settings']
            ];
            if (state.isAdmin) links.unshift(['bx-shield-quarter', 'Admin console', '#/admin']);
            const menuLinks = links.map(([i, l, h]) => `<a href="${h}"><i class='bx ${i}'></i>${l}</a>`).join('');
            const photo = RV.esc(RV.img([p.img, p.ing, p.photoURL, p.profileImage, state.listingPhoto, u.photoURL].find(v => RV.img(v, ''))));
            document.body.classList.add('signed-in');
            // On phones and tablets the photo opens the menu; on wide screens, the account menu
            host.innerHTML = `
                <div class="user-menu">
                    <button type="button" class="avatar-btn" id="rv-user-btn" aria-haspopup="true" aria-expanded="false" aria-label="Menu and account">
                        <img class="nav-profile-img" src="${photo}" alt="" onerror="this.src='assets/img/profile.png'">
                    </button>
                    <div class="user-menu-panel" id="rv-user-panel" hidden>
                        <div class="menu-head"><strong>${RV.esc(name)}</strong><small>${RV.esc(u.email || '')}</small></div>
                        ${menuLinks}
                        <button type="button" data-signout><i class='bx bx-log-out'></i>Sign out</button>
                    </div>
                </div>`;
            drawer.innerHTML = `<div class="drawer-user"><img src="${photo}" alt="" onerror="this.src='assets/img/profile.png'"><span><strong>${RV.esc(name)}</strong><small>${RV.esc(u.email || '')}</small></span></div>
                ${links.map(([i, l, h]) => `<a class="vv-btn" href="${h}"><i class='bx ${i}'></i> ${l}</a>`).join('')}
                <button type="button" class="vv-btn" data-install hidden><i class='bx bx-download'></i> Install the app</button>
                <button type="button" class="vv-btn" data-signout><i class='bx bx-log-out'></i> Sign out</button>`;
            const btn = $('#rv-user-btn'), panel = $('#rv-user-panel');
            btn.addEventListener('click', e => {
                e.stopPropagation();
                if (matchMedia('(max-width: 991px)').matches) { RV.openDrawer(); return; }
                panel.hidden = !panel.hidden;
                btn.setAttribute('aria-expanded', String(!panel.hidden));
            });
        }
        updateInstallButtons();
        if (RV.theme) RV.theme.sync();
        if (RV.bell) RV.bell.start();
    }
    RV.renderAccount = renderAccount;

    /* ================================================================== */
    /* Notification bell                                                    */
    /* ================================================================== */
    // One list from what the site already has (no new data is stored): announcements and new articles for
    // everyone; for a signed-in person their bookings, booking requests made to them (professionals and
    // centers), their join application and class places; for admins new bookings and applications to review.
    // What has been read is remembered on this device, per account.
    const bell = (() => {
        const DAY = 86400000;
        let key = '', offs = [], parts = {}, items = [];
        const fmt = ms => {
            const d = Date.now() - ms;
            if (d < 60000) return 'Just now';
            if (d < 3600000) return `${Math.floor(d / 60000)} min ago`;
            if (d < DAY) return `${Math.floor(d / 3600000)} h ago`;
            if (d < 7 * DAY) return `${Math.floor(d / DAY)} d ago`;
            return RV.date ? RV.date(ms) : new Date(ms).toLocaleDateString();
        };
        const store = () => `rv-bell-${(state.user && state.user.uid) || 'guest'}`;
        // first time on this device: only the last week counts as new
        const seen = () => RV.store.get(store(), null) || { at: Date.now() - 7 * DAY, read: [] };
        const save = s => RV.store.set(store(), { at: s.at, read: (s.read || []).slice(-200) });
        const isNew = (it, s) => it.at > s.at && !(s.read || []).includes(it.id);

        function draw() {
            const s = seen();
            items = Object.values(parts).flat().filter(it => it && it.at).sort((a, b) => b.at - a.at).slice(0, 40);
            const n = items.filter(it => isNew(it, s)).length;
            const count = $('#rv-bell-count'), btn = $('#rv-bell-btn');
            if (!count) return;
            count.hidden = !n;
            count.textContent = n > 9 ? '9+' : String(n);
            btn.setAttribute('aria-label', n ? `Notifications, ${n} new` : 'Notifications');
            btn.classList.toggle('has-new', n > 0);
            const panel = $('#rv-bell-panel');
            const list = items.map(it => `
                <a href="${RV.esc(it.href || '#/')}" class="rv-bell-item${isNew(it, s) ? ' is-new' : ''}" data-bell="${RV.esc(it.id)}"${it.external ? ' target="_blank" rel="noopener"' : ''}>
                    <i class='bx ${RV.esc(it.icon || 'bx-bell')} tone-${RV.esc(it.tone || 'info')}'></i>
                    <span><strong>${RV.esc(it.title)}</strong>${it.body ? `<small>${RV.esc(it.body)}</small>` : ''}<em>${fmt(it.at)}</em></span>
                </a>`).join('');
            panel.innerHTML = `
                <div class="menu-head rv-bell-head"><strong>Notifications</strong>${n ? '<button type="button" data-bell-all>Mark all as read</button>' : ''}</div>
                <div class="rv-bell-list">${list || `<p class="rv-bell-empty"><i class='bx bx-bell-off'></i>Nothing new yet.${state.user ? '' : ' Sign in to get updates on your bookings.'}</p>`}</div>
                ${state.user ? `<a href="#/settings/bookings" class="rv-bell-foot"><i class='bx bx-calendar-check'></i>My bookings</a>` : ''}`;
        }
        const set = (name, list) => { parts[name] = list; draw(); };
        const watch = (ref, name, map) => {
            const fn = snap => set(name, map(snap.val()));
            ref.on('value', fn, () => set(name, []));
            offs.push(() => ref.off('value', fn));
        };

        const STATUS = {
            confirmed: ['Your booking is confirmed', 'bx-calendar-check', 'ok'],
            contacted: ['The professional contacted you about your booking', 'bx-phone-call', 'info'],
            completed: ['Your session is marked completed', 'bx-check-circle', 'ok'],
            declined: ['Your booking request was declined', 'bx-calendar-x', 'warn'],
            cancelled: ['Your booking was cancelled', 'bx-calendar-x', 'warn']
        };

        function start() {
            const u = state.user;
            const next = `${u ? u.uid : 'guest'}|${state.isAdmin ? 1 : 0}`;
            if (!fb || next === key) { draw(); return; }
            key = next;
            offs.forEach(off => off()); offs = []; parts = {};
            const db = fb.db;
            // everyone: announcements and new articles
            watch(db.ref('announcements'), 'ann', v => RV.list(v).filter(live).map(a => {
                const link = RV.safeRoute ? RV.safeRoute(a.link) : '';
                const ext = !link && RV.safeUrl(a.link);
                return { id: `a_${a.id}`, icon: 'bxs-megaphone', tone: a.type === 'warning' ? 'warn' : 'info', title: a.title || 'Announcement', body: a.text || '', at: RV.ts(a.createdAt) || RV.ts(a.startAt), href: link || ext || '#/', external: !!ext };
            }));
            db.ref('blogPosts').once('value').then(snap => set('news', RV.list(snap.val())
                .filter(p => p.published !== false && RV.ts(p.timestamp) > Date.now() - 21 * DAY)
                .map(p => ({ id: `n_${p.id}`, icon: 'bx-news', tone: 'info', title: 'New on RehabVerve News', body: p.title || '', at: RV.ts(p.timestamp), href: `#/article?id=${encodeURIComponent(p.push || p.id)}` }))
                .slice(0, 5))).catch(() => {});
            if (!u) { draw(); return; }
            const bookings = db.ref('bookings');
            // my bookings: every change of status
            watch(bookings.orderByChild('userId').equalTo(u.uid), 'mine', v => RV.list(v).map(b => {
                const st = STATUS[b.status];
                if (!st) return { id: `b_${b.id}_new`, icon: 'bx-send', tone: 'info', title: 'Booking request sent', body: [b.proName, b.service].filter(Boolean).join(' · '), at: RV.ts(b.createdAt), href: '#/settings/bookings' };
                return { id: `b_${b.id}_${b.status}`, icon: st[1], tone: st[2], title: st[0], body: [b.proName, b.service, b.preferredDate].filter(Boolean).join(' · '), at: RV.ts(b.updatedAt) || RV.ts(b.createdAt), href: '#/settings/bookings' };
            }));
            // booking requests made to me (my professional or center listing)
            watch(bookings.orderByChild('proId').equalTo(u.uid), 'tome', v => RV.list(v).filter(b => b.status === 'new' || !b.status).map(b => ({
                id: `r_${b.id}`, icon: 'bx-calendar-plus', tone: 'new', title: `New booking request from ${b.name || 'a client'}`,
                body: [b.service || b.type, b.preferredDate, b.timeOfDay].filter(Boolean).join(' · '), at: RV.ts(b.createdAt), href: `#/profile?id=${encodeURIComponent(u.uid)}`
            })));
            // my application to join the network
            watch(db.ref(`applications/${u.uid}`), 'app', a => {
                if (!a || !['approved', 'rejected'].includes(a.status)) return [];
                const ok = a.status === 'approved';
                return [{ id: `j_${a.status}_${RV.ts(a.reviewedAt)}`, icon: ok ? 'bx-badge-check' : 'bx-info-circle', tone: ok ? 'ok' : 'warn', title: ok ? 'You are now listed on RehabVerve' : 'Your application needs changes', body: a.reviewNote || (ok ? 'Your profile is live. Clients can find and contact you.' : ''), at: RV.ts(a.reviewedAt), href: ok ? `#/profile?id=${encodeURIComponent(u.uid)}` : '#/join' }];
            });
            // a place in a class: shown when it becomes active (noticed on this device)
            db.ref(`userEnrollments/${u.uid}`).once('value').then(async snap => {
                const mine = snap.val() || {};
                const known = RV.store.get(`rv-bell-enrol-${u.uid}`, {});
                const out = [];
                await Promise.all(Object.keys(mine).map(cid => db.ref(`enrollments/${cid}/${u.uid}/status`).once('value').then(s => {
                    if (s.val() !== 'active') return;
                    if (!known[cid]) known[cid] = Date.now();
                    out.push({ id: `c_${cid}`, icon: 'bx-book-open', tone: 'ok', title: 'Your class place is confirmed', body: (mine[cid] && mine[cid].title) || '', at: known[cid], href: `#/class?id=${encodeURIComponent(cid)}` });
                }).catch(() => {})));
                RV.store.set(`rv-bell-enrol-${u.uid}`, known);
                set('class', out);
            }).catch(() => {});
            // admins: new bookings and applications to review
            if (state.isAdmin) {
                watch(bookings.orderByChild('status').equalTo('new'), 'adminBk', v => RV.list(v).map(b => ({
                    id: `ab_${b.id}`, icon: 'bx-calendar-plus', tone: 'new', title: `New booking: ${b.name || 'client'}`, body: [b.proName ? `for ${b.proName}` : 'for RehabVerve', b.service || b.type].filter(Boolean).join(' · '), at: RV.ts(b.createdAt), href: '#/admin/bookings'
                })));
                watch(db.ref('applications').orderByChild('status').equalTo('pending'), 'adminApp', v => RV.list(v).map(a => ({
                    id: `aa_${a.id}`, icon: 'bx-id-card', tone: 'new', title: `Application to review: ${a.applicantName || a.fullName || 'new member'}`, body: a.role || a.applicationType || '', at: RV.ts(a.submittedAt) || RV.ts(a.createdAt) || RV.ts(a.timestamp), href: '#/admin/applications'
                })));
            }
            draw();
        }

        function wire() {
            const btn = $('#rv-bell-btn'), panel = $('#rv-bell-panel');
            if (!btn) return;
            const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const userPanel = $('#rv-user-panel');
                if (userPanel) userPanel.hidden = true;
                panel.hidden = !panel.hidden;
                btn.setAttribute('aria-expanded', String(!panel.hidden));
            });
            panel.addEventListener('click', e => {
                if (e.target.closest('[data-bell-all]')) {
                    e.stopPropagation();
                    save({ at: Date.now(), read: [] });
                    draw();
                    return;
                }
                const a = e.target.closest('[data-bell]');
                if (a) { const s = seen(); s.read = (s.read || []).concat(a.dataset.bell); save(s); close(); setTimeout(draw, 0); }
                else if (e.target.closest('a[href]')) close();
            });
            document.addEventListener('click', e => { if (!panel.hidden && !e.target.closest('.rv-bell')) close(); });
            document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
            // relative times stay fresh
            setInterval(() => { if (panel.hidden) return; draw(); }, 60000);
        }

        document.head.insertAdjacentHTML('beforeend', `<style id="rv-bell-css">
            .rv-bell-btn { position: relative; }
            .rv-bell-btn.has-new i { animation: rv-ring 1.2s ease-in-out 1; transform-origin: 50% 10%; }
            @keyframes rv-ring { 0%,100% { transform: rotate(0); } 15% { transform: rotate(14deg); } 30% { transform: rotate(-12deg); } 45% { transform: rotate(8deg); } 60% { transform: rotate(-5deg); } }
            .rv-bell-count { position: absolute; top: 2px; right: 2px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--danger, #e5484d); color: #fff; font-size: 11px; font-weight: 800; line-height: 18px; text-align: center; box-shadow: 0 0 0 2px var(--surface, #fff); }
            .rv-bell-panel { width: min(380px, calc(100vw - 24px)); padding: 6px; right: 0; }
            .rv-bell-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .rv-bell-head button { width: auto !important; padding: 4px 8px !important; font-size: .8rem; color: var(--primary-strong, #00838f); background: none; border: 0; cursor: pointer; }
            .rv-bell-list { max-height: min(60vh, 440px); overflow-y: auto; }
            .user-menu-panel a.rv-bell-item { display: flex; align-items: flex-start; gap: 10px; padding: 10px; border-radius: 12px; white-space: normal; }
            .rv-bell-item > i { flex: none; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; font-size: 1.15rem; background: var(--surface-2); color: var(--primary-strong, #00838f); }
            .rv-bell-item > i.tone-ok { color: var(--accent, #28a745); } .rv-bell-item > i.tone-warn { color: #b45309; } .rv-bell-item > i.tone-new { background: var(--primary, #00bcd4); color: #fff; }
            .rv-bell-item span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
            .rv-bell-item strong { font-size: .9rem; line-height: 1.3; }
            .rv-bell-item small { color: var(--text-2, inherit); font-size: .8rem; line-height: 1.35; overflow-wrap: anywhere; }
            .rv-bell-item em { font-style: normal; color: var(--muted); font-size: .74rem; }
            .rv-bell-item.is-new { background: var(--primary-soft, rgba(0, 188, 212, .1)); }
            .rv-bell-item.is-new strong::after { content: ''; display: inline-block; width: 8px; height: 8px; margin-left: 6px; border-radius: 50%; background: var(--primary, #00bcd4); vertical-align: 1px; }
            .rv-bell-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 24px 12px; color: var(--muted); text-align: center; font-size: .9rem; }
            .rv-bell-empty i { font-size: 1.8rem; }
            .user-menu-panel a.rv-bell-foot { justify-content: center; border-top: 1px solid var(--border); margin-top: 4px; border-radius: 0 0 12px 12px; }
        </style>`);
        return { start, wire, draw };
    })();
    RV.bell = bell;

    function wireShell() {
        const menu = $('#rv-drawer'), backdrop = $('#rv-backdrop'), toggle = $('#rv-menu'), header = $('#vv-header');
        const open = on => {
            menu.classList.toggle('show', on);
            backdrop.classList.toggle('show', on);
            toggle.setAttribute('aria-expanded', String(on));
            document.body.style.overflow = on ? 'hidden' : '';
        };
        RV.closeDrawer = () => { if (menu.classList.contains('show')) open(false); };
        // Back: the previous screen in this visit, or home when the visit started here
        $('#rv-back').addEventListener('click', () => {
            if (RV.route && RV.route.depth > 0) history.back(); else RV.go('#/');
        });
        RV.openDrawer = () => open(true);
        toggle.addEventListener('click', () => open(true));
        backdrop.addEventListener('click', () => open(false));
        $('#rv-drawer-close').addEventListener('click', () => open(false));
        document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
        // Following a link inside the menu closes it
        menu.addEventListener('click', e => { if (e.target.closest('a[href]')) open(false); });
        // Close the account menu when clicking anywhere else
        document.addEventListener('click', e => {
            const panel = $('#rv-user-panel');
            if (panel && !panel.hidden && !e.target.closest('.user-menu')) {
                panel.hidden = true;
                $('#rv-user-btn').setAttribute('aria-expanded', 'false');
            }
        });

        document.addEventListener('click', e => {
            const t = e.target.closest('[data-signin], [data-signout], [data-install], [data-open-chat]');
            if (!t) return;
            if (t.matches('[data-signin]')) { open(false); RV.openAuth('signin'); }
            else if (t.matches('[data-signout]')) { open(false); RV.signOut(); }
            else if (t.matches('[data-install]')) RV.install();
            else if (t.matches('[data-open-chat]')) { if (RV.openChat) RV.openChat(); }
        });

        // The header turns into a soft raised bar once the page scrolls, and tucks away while reading
        let last = scrollY, ticking = false;
        const update = () => {
            const y = scrollY;
            header.classList.toggle('is-scrolled', y > 10);
            if (!menu.classList.contains('show') && y > last + 6 && y > 160) header.classList.add('is-hidden');
            else if (y < last - 6 || y < 160) header.classList.remove('is-hidden');
            last = y;
            ticking = false;
        };
        window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
        update();
    }

    /* ================================================================== */
    /* Announcements & house ads                                            */
    /* ================================================================== */
    const live = item => {
        if (!item || item.active === false) return false;
        const now = Date.now();
        const start = RV.ts(item.startAt), end = RV.ts(item.endAt);
        return (!start || start <= now) && (!end || end >= now);
    };

    function loadAnnouncement() {
        fb.db.ref('announcements').once('value').then(snap => {
            const dismissed = RV.store.get('rv-dismissed', []);
            const item = RV.list(snap.val()).filter(live).filter(a => !dismissed.includes(a.id))
                .sort((a, b) => (b.priority || 0) - (a.priority || 0) || RV.ts(b.createdAt) - RV.ts(a.createdAt))[0];
            if (!item) return;
            const bar = $('#rv-announce');
            const link = RV.safeUrl(item.link);
            bar.dataset.type = ['info', 'success', 'warning'].includes(item.type) ? item.type : 'info';
            bar.innerHTML = `<div class="container"><span>${RV.esc(item.text)}</span>${link ? `<a href="${RV.esc(link)}">${RV.esc(item.linkText || 'Learn more')}</a>` : ''}<button type="button" aria-label="Dismiss">×</button></div>`;
            bar.hidden = false;
            bar.querySelector('button').addEventListener('click', () => {
                bar.hidden = true;
                RV.store.set('rv-dismissed', dismissed.concat(item.id).slice(-30));
            });
        }).catch(() => { /* offline */ });
    }

    // Renders admin-managed house ads into every [data-ad-slot="placement"] on the page.
    let adsPromise;
    RV.loadAds = () => {
        if (!adsPromise) {
            adsPromise = RV.ready.then(f => (f ? f.db.ref('ads').once('value').then(s => RV.list(s.val()).filter(live)) : []))
                .catch(() => []);
        }
        return adsPromise;
    };
    RV.adHTML = ad => {
        const link = RV.safeUrl(ad.link);
        const img = RV.img(ad.img, '');
        const inner = `${img ? `<img src="${RV.esc(img)}" alt="" loading="lazy">` : ''}<div><span class="ad-label">Sponsored${ad.advertiser ? ' · ' + RV.esc(ad.advertiser) : ''}</span><h4>${RV.esc(ad.title)}</h4>${ad.body ? `<p>${RV.esc(ad.body)}</p>` : ''}</div>`;
        return link
            ? `<a class="card ad-card clickable${img ? '' : ' no-img'}" href="${RV.esc(link)}" data-ad="${RV.esc(ad.id)}"${/^https?:/i.test(link) ? ' target="_blank" rel="noopener sponsored"' : ''}>${inner}</a>`
            : `<div class="card ad-card${img ? '' : ' no-img'}">${inner}</div>`;
    };
    RV.renderAds = () => {
        const slots = $$('[data-ad-slot]');
        if (!slots.length) return;
        RV.loadAds().then(ads => {
            slots.forEach(slot => {
                const place = slot.dataset.adSlot;
                const pick = ads.filter(a => a.placement === place || a.placement === 'all');
                if (!pick.length) return;
                const ad = pick[Math.floor(Math.random() * pick.length)];
                slot.innerHTML = RV.adHTML(ad);
            });
        });
    };
    document.addEventListener('click', e => {
        const a = e.target.closest('[data-ad]');
        if (a && fb) fb.db.ref(`adStats/${a.dataset.ad}/clicks`).set(fb.increment(1)).catch(() => {});
    });

    // Anonymous daily page-view counters (no personal data).
    RV._countView = page => {
        if (!fb) return;
        const key = String(page || 'other').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'other';
        fb.db.ref('analytics/daily/' + RV.today()).update({ views: fb.increment(1), ['pages/' + key]: fb.increment(1) }).catch(() => {});
    };

    /* ================================================================== */
    /* PWA                                                                  */
    /* ================================================================== */
    let installEvent = null;
    function updateInstallButtons() { $$('[data-install]').forEach(b => { b.hidden = !installEvent; }); }
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; updateInstallButtons(); });
    RV.install = () => {
        if (installEvent) { installEvent.prompt(); installEvent = null; updateInstallButtons(); }
        else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) RV.toast('On iPhone: tap Share, then “Add to Home Screen”.', 'info', 6000);
    };
    // The service worker is registered by updater.js (it also shows the "new version" button)

    /* ================================================================== */
    /* Boot                                                                 */
    /* ================================================================== */
    document.body.insertAdjacentHTML('afterbegin', headerHTML());
    document.body.insertAdjacentHTML('beforeend', footerHTML(D.DEFAULT_CONFIG));
    RV.config().then(cfg => { const f = $('.modern-footer'); if (f) { const hidden = f.hidden; f.outerHTML = footerHTML(cfg); $('.modern-footer').hidden = hidden; } });
    document.body.insertAdjacentHTML('beforeend', tabbarHTML() + authDialogHTML());
    wireShell();
    wireAuthDialog();
    bell.wire();
    renderAccount();

    RV._fbReady = () => {
        fb = RV.fb;
        fbResolve(fb);
        if (!fb) {
            state.ready = true;
            emit();
            RV.toast('We could not reach our servers. Check your connection and refresh.', 'error', 8000);
            return;
        }
        watchAuth();
        loadAnnouncement();
    };
})();
