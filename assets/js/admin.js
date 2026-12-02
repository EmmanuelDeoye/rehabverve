// admin.js — RehabVerve admin console.
// Access is enforced by the database rules (/admins/{uid}); this page only shows the tools.
(function () {
    'use strict';
    const { $, $$, esc, data: D } = RV;
    const fb = RV.fb;
    const db = fb && fb.db;
    let main = $('#admin-main'); // replaced on every navigation so old listeners go away
    const gate = $('#gate');

    // [id, icon, label, group]
    const SECTIONS = [
        ['overview', 'bx-grid-alt', 'Dashboard', 'Dashboard'],
        ['analytics', 'bx-line-chart', 'Analytics', 'Dashboard'],
        ['applications', 'bx-id-card', 'Applications', 'People'],
        ['professionals', 'bx-user-pin', 'Professionals', 'People'],
        ['centers', 'bx-buildings', 'Centers', 'People'],
        ['users', 'bx-group', 'Users', 'People'],
        ['bookings', 'bx-calendar-check', 'Bookings', 'Care'],
        ['classes', 'bx-book-open', 'Classes', 'Care'],
        ['news', 'bx-news', 'News', 'Content'],
        ['newsroom', 'bx-bot', 'AI newsroom', 'Content'],
        ['announcements', 'bx-bell', 'Announcements', 'Content'],
        ['spotlight', 'bx-slideshow', 'Spotlight', 'Content'],
        ['ads', 'bx-purchase-tag', 'Ads', 'Content'],
        ['settings', 'bx-cog', 'Site settings', 'System'],
        ['maintenance', 'bx-wrench', 'Maintenance', 'System']
    ];

    const get = path => db.ref(path).once('value').then(s => s.val());
    const list = path => get(path).then(RV.list).catch(() => []);
    const fail = err => RV.toast(RV.errorMessage(err), 'error', 6000);
    const ok = text => RV.toast(text, 'success');
    const badge = (on, yes, no = '') => (on ? `<span class="badge badge-success">${yes}</span>` : no ? `<span class="badge">${no}</span>` : '');
    const STATUS_CLASS = { new: 'badge-warning', contacted: 'badge-accent', confirmed: 'badge-primary', completed: 'badge-success', cancelled: 'badge-danger', pending: 'badge-warning', approved: 'badge-success', rejected: 'badge-danger', active: 'badge-success', suspended: 'badge-danger', open: 'badge-success', full: 'badge-warning', closed: '' };
    const statusBadge = st => `<span class="badge ${STATUS_CLASS[st] || ''}">${esc(st || '—')}</span>`;
    const table = (head, rows) => `<div class="table-wrap"><table class="table"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${head.length}" class="muted">Nothing here yet.</td></tr>`}</tbody></table></div>`;
    const toLocalInput = ms => { const t = RV.ts(ms); if (!t) return ''; const d = new Date(t - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

    /* ================================================================== */
    /* Gate & navigation                                                    */
    /* ================================================================== */
    let started = false;
    // Safety net: if the sign-in check has not answered after 15 seconds, say so and offer a retry
    // instead of leaving the spinner up.
    const watchdog = setTimeout(() => {
        if (gate.hidden || !gate.querySelector('.spinner')) return;
        gate.innerHTML = `<div class="card card-pad" style="max-width:440px;margin:0 auto"><h1 style="font-size:1.4rem">Still connecting…</h1><p class="muted">The admin console is taking longer than usual. Check your internet connection, then retry.</p><button class="btn btn-primary" type="button" data-retry><i class='bx bx-refresh'></i> Retry</button></div>`;
        gate.querySelector('[data-retry]').addEventListener('click', () => location.reload());
    }, 15000);
    // Registered at the very end of this file: when someone is already signed in, RV.onAuth answers
    // at once, and every section (VIEWS below) must exist by then.
    function gateCheck(s) {
        clearTimeout(watchdog);
        if (!s.user) {
            $('#admin').hidden = true;
            gate.hidden = false;
            gate.innerHTML = `<div class="card card-pad" style="max-width:420px;margin:0 auto"><h1 style="font-size:1.5rem">Admin console</h1><p class="muted">Sign in with an admin account.</p><button class="btn btn-primary" data-signin>Sign in</button></div>`;
            return;
        }
        if (!s.isAdmin) {
            $('#admin').hidden = true;
            gate.hidden = false;
            gate.innerHTML = `<div class="card card-pad" style="max-width:480px;margin:0 auto"><h1 style="font-size:1.5rem">No admin access</h1><p class="muted">Your account (${esc(s.user.email || '')}) is not an administrator. An existing admin can grant access from <strong>Users</strong>.</p><a class="btn" href="#/">Back to the site</a></div>`;
            return;
        }
        gate.hidden = true;
        $('#admin').hidden = false;
        if (!started) { started = true; start(); }
    }

    function start() {
        let group = '';
        $('#admin-nav').innerHTML = SECTIONS.map(([id, icon, label, grp]) => {
            const head = grp !== group ? `<span class="nav-group">${grp}</span>` : '';
            group = grp;
            return `${head}<button type="button" data-section="${id}"><i class='bx ${icon}'></i>${label}<span class="count" data-count="${id}"></span></button>`;
        }).join('');
        $('#admin-nav').addEventListener('click', e => {
            const b = e.target.closest('[data-section]');
            if (b) RV.go('#/admin/' + b.dataset.section);
        });
        document.addEventListener('rv:subroute', route);
        route();
        refreshCounts();
        // Make sure the token carries the admin claim (needed for image uploads)
        fb.auth.currentUser.getIdToken(true).catch(() => {});
    }

    function route() {
        const id = RV.route.sub || 'overview';
        const known = SECTIONS.some(s => s[0] === id) ? id : 'overview';
        $$('#admin-nav [data-section]').forEach(b => b.setAttribute('aria-current', String(b.dataset.section === known)));
        if (typeof stopDashTimer === 'function') stopDashTimer();
        const fresh = main.cloneNode(false);
        main.replaceWith(fresh);
        main = fresh;
        main.innerHTML = '<div class="spinner"></div>';
        Promise.resolve(VIEWS[known]()).catch(err => {
            console.error(err);
            main.innerHTML = `<div class="empty"><i class='bx bx-error'></i>Could not load this section: ${esc(RV.errorMessage(err))}</div>`;
        });
    }
    const reload = () => { route(); refreshCounts(); };

    async function refreshCounts() {
        const [apps, bookings] = await Promise.all([list('applications'), list('bookings')]);
        const set = (id, n) => { const el = $(`[data-count="${id}"]`); if (el) el.innerHTML = n ? `<span class="badge badge-warning">${n}</span>` : ''; };
        set('applications', apps.filter(a => (a.status || 'pending') === 'pending').length);
        set('bookings', bookings.filter(b => b.status === 'new').length);
    }

    /* ================================================================== */
    /* Generic field builder for content editors                            */
    /* ================================================================== */
    function fieldsHTML(fields, data = {}) {
        return `<div class="form-grid">${fields.map(f => {
            const v = data[f.k] == null ? (f.def == null ? '' : f.def) : data[f.k];
            const full = f.full ? ' full' : '';
            const hint = f.hint ? `<em>${esc(f.hint)}</em>` : '';
            const req = f.required ? ' required' : '';
            if (f.type === 'checkbox') return `<label class="check${full}"><input type="checkbox" name="${f.k}" ${v === true || (v === '' && f.def === true) ? 'checked' : ''}> ${esc(f.label)}</label>`;
            let control;
            if (f.type === 'select') control = `<select name="${f.k}">${RV.optionList(f.options, v)}</select>`;
            else if (f.type === 'textarea') control = `<textarea name="${f.k}" rows="${f.rows || 4}">${esc(v)}</textarea>`;
            else if (f.type === 'lines') control = `<textarea name="${f.k}" rows="${f.rows || 4}">${esc(Array.isArray(v) ? v.join('\n') : v)}</textarea>`;
            else if (f.type === 'datetime') control = `<input type="datetime-local" name="${f.k}" value="${esc(toLocalInput(v))}">`;
            else if (f.type === 'image') control = `<input name="${f.k}" value="${esc(v)}" placeholder="https://… or upload below"><input type="file" name="${f.k}__file" accept="image/jpeg,image/png,image/webp">${f.ai ? `<span class="row" style="gap:8px"><button type="button" class="btn btn-sm" data-ai-image="${f.k}"><i class='bx bxs-magic-wand'></i> Generate with AI</button><em>Makes a picture that matches the title and summary</em></span>` : ''}`;
            else control = `<input name="${f.k}" type="${f.type === 'url' ? 'text' : f.type || 'text'}" value="${esc(v)}"${f.type === 'number' ? ' step="any" min="0"' : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${req}>`;
            return `<label class="field${full}"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${control}${hint}</label>`;
        }).join('')}</div>`;
    }

    async function readFields(form, fields) {
        const out = {};
        for (const f of fields) {
            const el = form.elements[f.k];
            if (!el) continue;
            if (f.type === 'checkbox') { out[f.k] = el.checked; continue; }
            const raw = el.value.trim();
            if (f.required && !raw && f.type !== 'image') throw new Error(`${f.label} is required.`);
            if (f.type === 'number') out[f.k] = raw === '' ? null : Number(raw);
            else if (f.type === 'datetime') out[f.k] = raw ? new Date(raw).getTime() : null;
            else if (f.type === 'lines') out[f.k] = raw.split('\n').map(x => x.trim()).filter(Boolean);
            else if (f.type === 'url') {
                if (raw && !RV.safeUrl(raw)) throw new Error(`${f.label} must be a web link (https://…) or a page like #/teletherapy or teletherapy.html`);
                out[f.k] = raw || null;
            } else if (f.type === 'image') {
                const file = form.elements[f.k + '__file'] && form.elements[f.k + '__file'].files[0];
                if (file) {
                    const bad = RV.checkFile(file, { maxMb: 5, types: /^image\/(jpeg|png|webp|gif)$/ });
                    if (bad) throw new Error(bad);
                    await fb.auth.currentUser.getIdToken(true);
                    out[f.k] = await RV.upload(`media/${RV.fileName(file)}`, file);
                } else {
                    if (raw && !/^(https:\/\/|assets\/)/i.test(raw)) throw new Error(`${f.label} must start with https://`);
                    out[f.k] = raw || null;
                }
            } else out[f.k] = raw;
            if (f.required && f.type === 'image' && !out[f.k]) throw new Error(`${f.label} is required.`);
        }
        return out;
    }

    /* ---------- AI cover images ---------- */
    const AI_NOTE = 'Cover image: AI-generated illustration, not a photograph of a real event.';
    const isAiCredit = c => !!(c && c.creator === 'RehabVerve AI');
    // Calls the aiImage function: a specific picture for one post (the admin may steer it with a prompt)
    async function makeAiImage(post) {
        try {
            await RV.loadSdk(['functions']);
            if (!fb.functions) throw new Error('The AI service is not available right now.');
            const res = await fb.functions.httpsCallable('aiImage', { timeout: 180000 })({
                title: post.title, description: post.description, category: post.category, content: post.content, prompt: post.prompt || ''
            });
            return res.data || {};
        } catch (err) {
            // Functions not deployed yet: use browser AI mode when it is switched on (AI newsroom page)
            if (RV.ai && RV.ai.unreachable(err) && await RV.ai.enabled()) return RV.ai.image(post);
            throw err;
        }
    }
    // Swaps the old "Cover image: …" line of a post for the right one
    const withCoverNote = (content, ai) => {
        const body = String(content || '').replace(/\n*<p><em>Cover image:[\s\S]*?<\/em><\/p>/gi, '').replace(/\n*Cover image: AI-generated illustration[^\n]*$/i, '').trimEnd();
        return ai ? `${body}\n<p><em>${AI_NOTE}</em></p>` : body;
    };

    function editor({ title, fields, data, wide = true, extra = '', onSave }) {
        const dlg = RV.dialog({
            title, wide,
            body: `<form novalidate>${fieldsHTML(fields, data)}${extra}<div class="form-msg error mt-2" hidden></div><div class="form-actions"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn btn-primary">Save</button></div></form>`
        });
        const form = dlg.querySelector('form');
        dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
        form.querySelectorAll('[data-ai-image]').forEach(btn => btn.addEventListener('click', async () => {
            const val = name => (form.elements[name] ? form.elements[name].value.trim() : '');
            const msg = form.querySelector('.form-msg');
            msg.hidden = true;
            if (val('title').length < 3) { msg.textContent = 'Add a title first, so the picture can match it.'; msg.hidden = false; return; }
            RV.busy(btn, true, 'Making the picture… up to a minute');
            try {
                const r = await makeAiImage({ title: val('title'), description: val('description'), category: val('category'), content: val('content') });
                form.elements[btn.dataset.aiImage].value = r.img;
                if (form.elements.content) form.elements.content.value = withCoverNote(form.elements.content.value, true);
                ok('AI cover ready. Save the post to keep it.');
            } catch (err) {
                msg.textContent = RV.errorMessage(err);
                msg.hidden = false;
            } finally {
                RV.busy(btn, false);
            }
        }));
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const msg = form.querySelector('.form-msg');
            const btn = form.querySelector('[type=submit]');
            msg.hidden = true;
            RV.busy(btn, true, 'Saving…');
            try {
                const values = await readFields(form, fields);
                await onSave(values, form);
                dlg.close();
                ok('Saved');
                reload();
            } catch (err) {
                RV.busy(btn, false);
                msg.textContent = RV.errorMessage(err);
                msg.hidden = false;
            }
        });
        return dlg;
    }

    // A list + editor for simple admin-owned content (news, announcements, spotlight, ads).
    function contentView({ node, title, intro, singular, fields, columns, head, sort, prepare }) {
        return async () => {
            const rows = (await list(node)).sort(sort || ((a, b) => RV.ts(b.createdAt || b.timestamp) - RV.ts(a.createdAt || a.timestamp)));
            main.innerHTML = `
                <div class="row-between"><div><h2>${esc(title)}</h2>${intro ? `<p class="muted mb-0">${intro}</p>` : ''}</div><button class="btn btn-primary" data-new><i class='bx bx-plus'></i> New ${esc(singular)}</button></div>
                <div class="toolbar"><input class="input" type="search" placeholder="Search" data-search></div>
                <div data-table></div>`;
            const render = q => {
                const shown = rows.filter(r => !q || RV.lower(JSON.stringify(r)).includes(RV.lower(q)));
                $('[data-table]', main).innerHTML = table(head.concat(''), shown.map(r => `<tr data-id="${esc(r.id)}">${columns(r).map(c => `<td>${c}</td>`).join('')}<td class="actions"><button class="btn btn-sm" data-edit>Edit</button> <button class="btn btn-sm btn-ghost" data-del aria-label="Delete"><i class='bx bx-trash'></i></button></td></tr>`));
            };
            render('');
            $('[data-search]', main).addEventListener('input', RV.debounce(e => render(e.target.value), 150));
            const open = r => editor({
                title: r ? `Edit ${singular}` : `New ${singular}`, fields, data: r || {},
                onSave: async values => {
                    const rec = prepare ? prepare(values, r) : values;
                    if (r) await db.ref(`${node}/${r.id}`).update(rec);
                    else await db.ref(node).push({ ...rec, createdAt: fb.TIMESTAMP });
                }
            });
            $('[data-new]', main).onclick = () => open(null);
            main.addEventListener('click', async e => {
                const row = e.target.closest('[data-id]');
                if (!row) return;
                const r = rows.find(x => x.id === row.dataset.id);
                if (e.target.closest('[data-edit]')) open(r);
                if (e.target.closest('[data-del]') && await RV.confirm(`Delete this ${singular}?`, { ok: 'Delete', danger: true })) {
                    try { await db.ref(`${node}/${r.id}`).remove(); ok('Deleted'); reload(); } catch (err) { fail(err); }
                }
            });
        };
    }

    /* ================================================================== */
    /* Views                                                                */
    /* ================================================================== */
    const VIEWS = {};

    /* ================================================================== */
    /* Dashboard: Overview and Analytics                                    */
    /* ================================================================== */
    const dd = RV.dash;
    const PAGE_NAMES = {
        home: 'Home', professionals: 'Find care', centers: 'Centers', profile: 'Profiles', teletherapy: 'Online therapy', classes: 'Classes', news: 'Updates',
        register: 'Join', updates: 'Updates', article: 'Updates', intake: 'Online therapy', settings: 'My account', assessment: 'AI check', account: 'Sign in', legal: 'Privacy & terms', admin: 'Admin', '404': 'Not found', other: 'Other'
    };
    const TYPE_NAMES = { teletherapy: 'Online therapy', 'home-visit': 'Home visits', clinic: 'In clinic', intake: 'Intake forms', tutoring: 'Tutoring', consultation: 'Consultation' };
    const STATUS_CLS = { new: 's4', contacted: 's3', confirmed: 's1', completed: 's2', cancelled: 's7' };
    const STATUS_ORDER = ['new', 'contacted', 'confirmed', 'completed', 'cancelled'];
    const ROLE_NAMES = { regular: 'Clients', practitioner: 'Professionals', center: 'Centers', supplier: 'Suppliers', tutor: 'Tutors' };

    // Read once and shared by Overview and Analytics (refreshed after a minute or on demand)
    let dashCache = null;
    async function dashData(force) {
        if (!force && dashCache && Date.now() - dashCache.t < 60000) return dashCache.v;
        const safe = (path, fallback) => get(path).then(v => (v == null ? fallback : v)).catch(() => fallback);
        const [users, pros, centers, apps, bookings, classes, daily, adStats, ads, posts, chat, newsroom, aiUsage] = await Promise.all([
            safe('userdata', {}), list('professionals'), list('centers'), list('applications'), list('bookings'), list('classes'),
            safe('analytics/daily', {}), safe('adStats', {}), list('ads'), list('blogPosts'), safe('aiChat', {}), safe('aiNewsroom', {}), safe('aiUsage', {})
        ]);
        const enrol = await Promise.all(classes.map(c => list('enrollments/' + c.id)));
        const v = { users, pros, centers, apps, bookings, classes, daily, adStats, ads, posts, chat, newsroom, aiUsage, enrollPending: enrol.flat().filter(e => e.status === 'pending').length, loadedAt: Date.now() };
        dashCache = { t: Date.now(), v };
        return v;
    }

    // Per-day numbers for a list of UTC day keys
    function dailySeries(data, days) {
        const idx = new Map(days.map((d, i) => [d, i]));
        const bin = (items, when) => { const a = days.map(() => 0); items.forEach(x => { const i = idx.get(dd.dayKey(RV.ts(when(x)))); if (i != null) a[i]++; }); return a; };
        return {
            views: days.map(d => (data.daily[d] && data.daily[d].views) || 0),
            signups: bin(Object.values(data.users).filter(u => u && typeof u === 'object'), u => u.createdAt),
            bookings: bin(data.bookings, b => b.createdAt),
            apps: bin(data.apps, a => a.createdAt)
        };
    }
    const safetyFlag = b => !!(b && b.intake && /may act on them/i.test(String(b.intake.safety_check || '')) && b.status !== 'completed' && b.status !== 'cancelled');
    const firstName = () => String((RV.state.profile && RV.state.profile.name) || (RV.state.user && RV.state.user.displayName) || '').split(' ')[0] || 'there';
    const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
    const pageViewsByScreen = (data, days) => {
        const totals = {};
        days.forEach(d => Object.entries((data.daily[d] && data.daily[d].pages) || {}).forEach(([k, n]) => { totals[k] = (totals[k] || 0) + (Number(n) || 0); }));
        return totals;
    };
    const rangePills = (current, options) => `<div class="seg" role="group" aria-label="Time range">${options.map(n => `<button type="button" data-range="${n}" aria-pressed="${n === current}">${n}d</button>`).join('')}</div>`;
    const rangeFromStore = (fallback, allowed) => { const n = Number(RV.store.get('rv-admin-range', fallback)); return allowed.includes(n) ? n : fallback; };

    let dashTimer = null;
    const stopDashTimer = () => { if (dashTimer) { clearInterval(dashTimer); dashTimer = null; } };

    /* ---------- Overview ---------- */
    VIEWS.overview = async () => {
        const RANGES = [7, 14, 30];
        let range = rangeFromStore(14, RANGES);
        let metric = 'views';
        const host = main;

        const render = async (force, animate = true) => {
            const data = await dashData(force);
            if (host !== main) return; // the admin moved to another section meanwhile
            const days2 = dd.lastDays(range * 2);
            const s2 = dailySeries(data, days2);
            const days = days2.slice(range);
            const cur = k => s2[k].slice(range), prev = k => s2[k].slice(0, range);
            const kpis = ['views', 'signups', 'bookings'].map(k => ({ k, now: dd.sum(cur(k)), d: dd.delta(dd.sum(cur(k)), dd.sum(prev(k))), spark: cur(k) }));

            const pending = data.apps.filter(a => (a.status || 'pending') === 'pending').length;
            const newBookings = data.bookings.filter(b => b.status === 'new').length;
            const flags = data.bookings.filter(safetyFlag).length;
            const unverified = data.pros.filter(p => p.verified !== true && p.status !== 'suspended').length;
            const drafts = data.posts.filter(p => p.published === false).length;
            const attention = pending + newBookings + data.enrollPending;
            const live = a => a.filter(RV.isLive);

            // bookings
            const inRange = data.bookings.filter(b => days.includes(dd.dayKey(RV.ts(b.createdAt))));
            const statusCounts = STATUS_ORDER.map(s => ({ label: s[0].toUpperCase() + s.slice(1), value: data.bookings.filter(b => b.status === s).length, cls: STATUS_CLS[s] }));
            const byType = {}, byService = {};
            data.bookings.forEach(b => { byType[b.type || 'other'] = (byType[b.type || 'other'] || 0) + 1; if (b.service) byService[b.service] = (byService[b.service] || 0) + 1; });
            const weekday = [0, 0, 0, 0, 0, 0, 0];
            data.bookings.forEach(b => { const t = RV.ts(b.createdAt); if (t) weekday[(new Date(t).getUTCDay() + 6) % 7]++; });
            const reached = k => data.bookings.filter(b => b.status !== 'cancelled' && STATUS_ORDER.indexOf(b.status) >= STATUS_ORDER.indexOf(k)).length;
            const funnel = [{ label: 'Requests received', value: data.bookings.filter(b => b.status !== 'cancelled').length, cls: 's4' }, { label: 'Contacted', value: reached('contacted'), cls: 's3' }, { label: 'Confirmed', value: reached('confirmed'), cls: 's1' }, { label: 'Completed', value: reached('completed'), cls: 's2' }];
            const screens = Object.entries(pageViewsByScreen(data, days)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => ({ label: PAGE_NAMES[k] || k, value: n }));
            const byDiscipline = {};
            live(data.pros).forEach(p => { const c = D.listingCategory(p); const k = c ? c.short : 'Other'; byDiscipline[k] = byDiscipline[k] || { n: 0, v: 0 }; byDiscipline[k].n++; if (p.verified === true) byDiscipline[k].v++; });
            const disciplines = Object.entries(byDiscipline).sort((a, b) => b[1].n - a[1].n).slice(0, 7).map(([k, o]) => ({ label: k, value: o.n, sub: `${o.v} verified` }));

            // what needs doing
            const queue = [
                flags && { cls: 'danger', icon: 'bx-error', text: `${flags} intake${flags === 1 ? '' : 's'} mention possible self-harm. Contact ${flags === 1 ? 'this client' : 'these clients'} first`, n: flags, href: '#/admin/bookings' },
                pending && { cls: 'warn', icon: 'bx-id-card', text: 'Applications waiting for review', n: pending, href: '#/admin/applications' },
                newBookings && { cls: 'warn', icon: 'bx-calendar-check', text: 'New booking requests', n: newBookings, href: '#/admin/bookings' },
                data.enrollPending && { cls: '', icon: 'bx-book-open', text: 'Class enrolments to accept', n: data.enrollPending, href: '#/admin/classes' },
                unverified && { cls: '', icon: 'bx-badge-check', text: 'Listings not verified yet', n: unverified, href: '#/admin/professionals' },
                drafts && { cls: '', icon: 'bx-edit', text: 'Draft posts not published', n: drafts, href: '#/admin/news' }
            ].filter(Boolean);

            // recent activity from everything
            const events = [
                ...data.bookings.map(b => ({ t: RV.ts(b.createdAt), icon: b.type === 'intake' ? 'bx-list-check' : 'bx-calendar-plus', cls: 's4', text: `${b.type === 'intake' ? 'Intake' : 'Booking'}: ${b.service || b.type || 'request'}`, who: b.name, href: '#/admin/bookings' })),
                ...data.apps.map(a => ({ t: RV.ts(a.createdAt), icon: 'bx-id-card', cls: 's3', text: `Application (${a.role || a.applicationType || 'practitioner'})`, who: a.name || a.centerName || a.orgName, href: '#/admin/applications' })),
                ...Object.values(data.users).filter(u => u && u.createdAt).map(u => ({ t: RV.ts(u.createdAt), icon: 'bx-user-plus', cls: 's1', text: 'New user', who: u.name, href: '#/admin/users' })),
                ...data.posts.map(p => ({ t: RV.ts(p.timestamp), icon: 'bx-news', cls: 's2', text: `${p.published === false ? 'Draft' : 'Published'}: ${p.title}`, who: '', href: '#/admin/news' }))
            ].filter(e => e.t && e.t <= Date.now() + 60000).sort((a, b) => b.t - a.t).slice(0, 9);

            const today = RV.today();
            const chatToday = Number((data.chat[today] && data.chat[today]._all) || 0);
            const newsroomToday = Object.values(data.newsroom[today] || {}).reduce((a, n) => a + (Number(n) || 0), 0);

            const kpiCard = (key, icon, label, k, href, goodUp = true) => `
                <a class="card kpi2 dash-card" href="${href}" style="--d:${key * 70}ms">
                    <div class="kpi2-top"><span class="kpi2-ico s${key + 1}"><i class='bx ${icon}'></i></span>${dd.deltaHTML(k.d, goodUp)}</div>
                    <strong class="kpi2-num" data-count="${k.now}">0</strong>
                    <span class="kpi2-label">${label} <small>last ${range} days</small></span>
                    ${dd.spark(k.spark, 's' + (key + 1))}
                </a>`;
            const mini = (icon, label, value, sub, href, i) => `
                <a class="card mini dash-card" href="${href}" style="--d:${(i + 4) * 70}ms"><span class="mini-ico"><i class='bx ${icon}'></i></span><span><strong data-count="${value}">0</strong><small>${label}</small></span>${sub ? `<em>${sub}</em>` : ''}</a>`;

            const chartFor = m => {
                const map = { views: ['Page views', 's1', s2.views], signups: ['New users', 's2', s2.signups], bookings: ['Bookings', 's3', s2.bookings] };
                const [name, cls, vals] = map[m];
                return dd.area({ labels: days.map(dd.shortDay), series: [{ name, values: vals.slice(range), cls }], height: 300 });
            };

            host.innerHTML = `
            <div class="dash" id="dash">
                <header class="dash-head dash-card">
                    <div>
                        <p class="eyebrow"><span class="live-dot"></span>Live dashboard</p>
                        <h2>${greeting()}, ${esc(firstName())}</h2>
                        <p class="muted mb-0">${esc(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))} · updated ${esc(new Date(data.loadedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))}</p>
                    </div>
                    <div class="dash-tools">${rangePills(range, RANGES)}<button type="button" class="btn btn-sm" data-refresh><i class='bx bx-refresh'></i> Refresh</button></div>
                </header>

                <div class="kpi-row">
                    ${kpiCard(0, 'bx-show', 'Page views', kpis[0], '#/admin/analytics')}
                    ${kpiCard(1, 'bx-user-plus', 'New users', kpis[1], '#/admin/users')}
                    ${kpiCard(2, 'bx-calendar-check', 'Bookings', kpis[2], '#/admin/bookings')}
                    <a class="card kpi2 dash-card attention${attention ? ' has' : ''}" href="#attention" style="--d:210ms">
                        <div class="kpi2-top"><span class="kpi2-ico s4"><i class='bx bx-bell'></i></span><span class="delta flat">${attention ? 'to do' : 'all clear'}</span></div>
                        <strong class="kpi2-num" data-count="${attention}">0</strong>
                        <span class="kpi2-label">Waiting for you <small>${pending} applications · ${newBookings} bookings · ${data.enrollPending} enrolments</small></span>
                    </a>
                </div>

                <div class="mini-row">
                    ${mini('bx-user-pin', 'Professionals', live(data.pros).length, `${data.pros.filter(p => p.verified === true).length} verified`, '#/admin/professionals', 0)}
                    ${mini('bx-buildings', 'Centers & mobile', live(data.centers).length, `${data.centers.filter(c => c.verified === true).length} verified`, '#/admin/centers', 1)}
                    ${mini('bx-group', 'Registered users', Object.keys(data.users).length, '', '#/admin/users', 2)}
                    ${mini('bx-book-open', 'Open classes', data.classes.filter(c => c.status === 'open').length, '', '#/admin/classes', 3)}
                </div>

                <div class="dash-grid g-2-1">
                    <section class="card card-pad dash-card" style="--d:300ms">
                        <div class="card-head"><h3>Activity</h3><div class="seg" role="group" aria-label="Metric">
                            <button type="button" data-metric="views" aria-pressed="${metric === 'views'}">Views</button>
                            <button type="button" data-metric="signups" aria-pressed="${metric === 'signups'}">Users</button>
                            <button type="button" data-metric="bookings" aria-pressed="${metric === 'bookings'}">Bookings</button></div></div>
                        <div data-chart-host>${chartFor(metric)}</div>
                    </section>
                    <section class="card card-pad dash-card" style="--d:360ms">
                        <div class="card-head"><h3>Booking status</h3><a class="see-all" href="#/admin/bookings">Manage <i class='bx bx-chevron-right'></i></a></div>
                        ${data.bookings.length ? dd.donut(statusCounts, { label: 'bookings' }) : '<p class="muted">No bookings yet.</p>'}
                    </section>
                </div>

                <div class="dash-grid g-3">
                    <section class="card card-pad dash-card" style="--d:420ms"><div class="card-head"><h3>Booking journey</h3></div>${funnel[0].value ? dd.funnel(funnel) : '<p class="muted">No bookings yet.</p>'}</section>
                    <section class="card card-pad dash-card" style="--d:480ms"><div class="card-head"><h3>Most requested</h3></div>${dd.bars(Object.entries(byService).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => ({ label: k, value: n })), { cls: 's2' })}</section>
                    <section class="card card-pad dash-card" style="--d:540ms"><div class="card-head"><h3>Requests by type</h3></div>${dd.bars(Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: TYPE_NAMES[k] || k, value: n })), { cls: 's3' })}</section>
                </div>

                <div class="dash-grid g-3">
                    <section class="card card-pad dash-card" style="--d:600ms"><div class="card-head"><h3>Top screens</h3><a class="see-all" href="#/admin/analytics">More <i class='bx bx-chevron-right'></i></a></div>${dd.bars(screens, { cls: 's1' })}</section>
                    <section class="card card-pad dash-card" style="--d:660ms"><div class="card-head"><h3>Professionals by discipline</h3></div>${dd.bars(disciplines, { cls: 's5' })}</section>
                    <section class="card card-pad dash-card" style="--d:720ms"><div class="card-head"><h3>Busiest booking days</h3></div>${data.bookings.length ? dd.weekdays(weekday) : '<p class="muted">No bookings yet.</p>'}</section>
                </div>

                <div class="dash-grid g-2">
                    <section class="card card-pad dash-card" id="attention" style="--d:780ms">
                        <div class="card-head"><h3>Needs your attention</h3></div>
                        ${queue.length ? `<ul class="queue">${queue.map(q => `<li><a class="queue-item ${q.cls}" href="${q.href}"><span class="queue-ico"><i class='bx ${q.icon}'></i></span><span class="queue-text">${esc(q.text)}</span><b>${q.n}</b><i class='bx bx-chevron-right'></i></a></li>`).join('')}</ul>`
                            : `<div class="allclear"><i class='bx bx-check-circle'></i><strong>All clear</strong><span class="muted">Nothing is waiting for you right now.</span></div>`}
                    </section>
                    <section class="card card-pad dash-card" style="--d:840ms">
                        <div class="card-head"><h3>Recent activity</h3></div>
                        ${events.length ? `<ul class="feed">${events.map(e => `<li><a href="${e.href}"><span class="feed-ico ${e.cls}"><i class='bx ${e.icon}'></i></span><span class="feed-text"><strong>${esc(e.text)}</strong>${e.who ? `<small>${esc(e.who)}</small>` : ''}</span><time>${esc(dd.ago(e.t))}</time></a></li>`).join('')}</ul>` : '<p class="muted">Activity will appear here.</p>'}
                    </section>
                </div>

                <div class="dash-grid g-2">
                    <section class="card card-pad dash-card" style="--d:900ms">
                        <div class="card-head"><h3>Quick actions</h3></div>
                        <div class="dash-quick">
                            <a href="#/admin/newsroom"><i class='bx bxs-magic-wand'></i>Write with AI</a>
                            <a href="#/admin/announcements"><i class='bx bx-bell'></i>Announcement</a>
                            <a href="#/admin/applications"><i class='bx bx-id-card'></i>Applications</a>
                            <a href="#/admin/spotlight"><i class='bx bx-slideshow'></i>Spotlight</a>
                            <a href="#/admin/settings"><i class='bx bx-cog'></i>Site settings</a>
                            <a href="#/"><i class='bx bx-link-external'></i>Open the site</a>
                        </div>
                    </section>
                    <section class="card card-pad dash-card" style="--d:960ms">
                        <div class="card-head"><h3>AI assistants</h3><button type="button" class="btn btn-sm" data-ai-check><i class='bx bx-pulse'></i> Check</button></div>
                        <div class="ai-stats">
                            <div><strong data-count="${chatToday}">0</strong><small>care chat messages today</small></div>
                            <div><strong data-count="${newsroomToday}">0</strong><small>newsroom runs today</small></div>
                        </div>
                        <div class="ai-health" data-ai-health><span class="muted">Tap “Check” to test the AI keys.</span></div>
                    </section>
                </div>
            </div>`;

            const root = $('#dash', host);
            dd.enter(root, { animate });

            // interactions (bound to this render; replaced on the next one)
            root.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => { range = Number(b.dataset.range); RV.store.set('rv-admin-range', range); render(false, false); }));
            root.querySelectorAll('[data-metric]').forEach(b => b.addEventListener('click', () => {
                metric = b.dataset.metric;
                root.querySelectorAll('[data-metric]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
                const box = $('[data-chart-host]', root);
                box.innerHTML = chartFor(metric);
                dd.wire(box);
            }));
            const refresh = $('[data-refresh]', root);
            refresh.addEventListener('click', async () => { RV.busy(refresh, true, 'Refreshing…'); try { await render(true, false); } catch (e) { fail(e); } });
            $('[data-ai-check]', root).addEventListener('click', async e => {
                const btn = e.currentTarget, box = $('[data-ai-health]', root);
                RV.busy(btn, true, 'Checking…');
                try {
                    await RV.loadSdk(['functions']);
                    if (!fb.functions) throw new Error('The AI service is not available right now.');
                    const r = (await fb.functions.httpsCallable('aiStatus', { timeout: 30000 })()).data || {};
                    const pill = (good, text) => `<span class="badge ${good ? 'badge-success' : 'badge-danger'}"><i class='bx ${good ? 'bx-check' : 'bx-x'}'></i>${text}</span>`;
                    box.innerHTML = pill(r.key && r.ai === 'ok', 'Text AI') + pill(r.imageKey && (r.imageOk === 'ok' || /will be used/.test(r.imageOk || '')), 'Cover images') + (r.key && r.ai !== 'ok' ? `<small class="muted">${esc(r.ai)}</small>` : '') + (!r.imageKey ? '<small class="muted">Add the OpenAI key to make AI covers.</small>' : '');
                } catch (err) {
                    box.innerHTML = `<span class="badge badge-danger"><i class='bx bx-x'></i>Not reachable</span><small class="muted">The functions may not be deployed. See docs/SETUP.md.</small>`;
                } finally { RV.busy(btn, false); }
            });
        };

        stopDashTimer();
        await render(false, true);
        // Keep the numbers fresh while the dashboard stays open (replaced content only, no entrance replay)
        dashTimer = setInterval(() => { if (host === main && !document.hidden) render(true, false).catch(() => {}); }, 60000);
    };

    /* ---------- Analytics ---------- */
    VIEWS.analytics = async () => {
        const RANGES = [7, 30, 90];
        let range = rangeFromStore(30, RANGES);
        const host = main;
        stopDashTimer();

        const render = async (force) => {
            const data = await dashData(force);
            if (host !== main) return;
            const days2 = dd.lastDays(range * 2);
            const s2 = dailySeries(data, days2);
            const days = days2.slice(range), labels = days.map(dd.shortDay);
            const cur = k => s2[k].slice(range), prev = k => s2[k].slice(0, range);
            const views = cur('views');
            const totalViews = dd.sum(views);
            const peak = Math.max(...views), peakDay = views.indexOf(peak);
            const screens = pageViewsByScreen(data, days);
            const screenTotal = dd.sum(Object.values(screens)) || 1;
            const screenRows = Object.entries(screens).sort((a, b) => b[1] - a[1]).slice(0, 8);
            const perScreenDaily = k => days.map(d => Number(data.daily[d] && data.daily[d].pages && data.daily[d].pages[k]) || 0);

            const roles = {};
            Object.values(data.users).filter(u => u && typeof u === 'object').forEach(u => { const r = u.role || 'regular'; roles[r] = (roles[r] || 0) + 1; });
            const roleParts = Object.entries(roles).sort((a, b) => b[1] - a[1]).map(([k, n], i) => ({ label: ROLE_NAMES[k] || k, value: n, cls: 's' + (i % 6 + 1) }));
            const byState = {};
            data.pros.filter(RV.isLive).forEach(p => { const s = p.state || p.city || 'Not set'; byState[s] = (byState[s] || 0) + 1; });
            const states = Object.entries(byState).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ label: k, value: n }));
            const byType = {};
            data.centers.filter(RV.isLive).forEach(c => { const t = D.centerTypeOf(c.centerType || c.category).value; byType[t] = (byType[t] || 0) + 1; });
            const centerTypes = Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: k, value: n }));
            const verified = data.pros.filter(p => p.verified === true).length;

            // AI use per day
            const chatDaily = days.map(d => Number((data.chat[d] && data.chat[d]._all) || 0));
            const newsDaily = days.map(d => Object.values(data.newsroom[d] || {}).reduce((a, n) => a + (Number(n) || 0), 0));
            const checkDaily = days.map(d => Object.values(data.aiUsage).reduce((a, u) => a + (Number(u && u[d]) || 0), 0));

            // ads
            const adRows = data.ads.map(a => ({ a, clicks: Number((data.adStats[a.id] && data.adStats[a.id].clicks) || 0) })).sort((x, y) => y.clicks - x.clicks);

            host.innerHTML = `
            <div class="dash" id="dash">
                <header class="dash-head dash-card">
                    <div><p class="eyebrow"><span class="live-dot"></span>Analytics</p><h2>How the site is doing</h2><p class="muted mb-0">Last ${range} days, compared with the ${range} days before.</p></div>
                    <div class="dash-tools">${rangePills(range, RANGES)}<button type="button" class="btn btn-sm" data-refresh><i class='bx bx-refresh'></i> Refresh</button></div>
                </header>

                <div class="mini-row">
                    <div class="card mini dash-card" style="--d:0ms"><span class="mini-ico"><i class='bx bx-show'></i></span><span><strong data-count="${totalViews}">0</strong><small>page views</small></span>${dd.deltaHTML(dd.delta(totalViews, dd.sum(prev('views'))))}</div>
                    <div class="card mini dash-card" style="--d:70ms"><span class="mini-ico"><i class='bx bx-line-chart'></i></span><span><strong data-count="${Math.round(totalViews / range)}">0</strong><small>average per day</small></span></div>
                    <div class="card mini dash-card" style="--d:140ms"><span class="mini-ico"><i class='bx bx-user-plus'></i></span><span><strong data-count="${dd.sum(cur('signups'))}">0</strong><small>new users</small></span>${dd.deltaHTML(dd.delta(dd.sum(cur('signups')), dd.sum(prev('signups'))))}</div>
                    <div class="card mini dash-card" style="--d:210ms"><span class="mini-ico"><i class='bx bx-calendar-check'></i></span><span><strong data-count="${dd.sum(cur('bookings'))}">0</strong><small>bookings</small></span>${dd.deltaHTML(dd.delta(dd.sum(cur('bookings')), dd.sum(prev('bookings'))))}</div>
                </div>

                <section class="card card-pad dash-card" style="--d:280ms">
                    <div class="card-head"><h3>Page views</h3><span class="muted">${peak ? `Best day: ${esc(labels[peakDay])} (${dd.fmt(peak)})` : 'No visits recorded yet'}</span></div>
                    ${dd.area({ labels, series: [{ name: 'Page views', values: views, cls: 's1' }] })}
                </section>

                <div class="dash-grid g-2">
                    <section class="card card-pad dash-card" style="--d:340ms"><div class="card-head"><h3>New users and bookings</h3><span class="legend-inline"><i class="s2"></i>Users <i class="s3"></i>Bookings</span></div>
                        ${dd.area({ labels, series: [{ name: 'New users', values: cur('signups'), cls: 's2' }, { name: 'Bookings', values: cur('bookings'), cls: 's3' }] })}</section>
                    <section class="card card-pad dash-card" style="--d:400ms"><div class="card-head"><h3>AI assistants</h3><span class="legend-inline"><i class="s1"></i>Care chat <i class="s4"></i>Newsroom <i class="s5"></i>AI check</span></div>
                        ${dd.area({ labels, series: [{ name: 'Care chat messages', values: chatDaily, cls: 's1' }, { name: 'Newsroom runs', values: newsDaily, cls: 's4' }, { name: 'AI check requests', values: checkDaily, cls: 's5' }] })}</section>
                </div>

                <section class="card card-pad dash-card" style="--d:460ms">
                    <div class="card-head"><h3>Screens</h3><span class="muted">${dd.fmt(totalViews)} views in total</span></div>
                    ${screenRows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Screen</th><th>Views</th><th>Share</th><th>Trend</th></tr></thead><tbody>${screenRows.map(([k, n]) => `
                        <tr><td><strong>${esc(PAGE_NAMES[k] || k)}</strong></td><td>${dd.fmt(n)}</td><td><span class="share"><i style="--w:${Math.max(3, Math.round((n / screenRows[0][1]) * 100))}%"></i></span> ${Math.round((n / screenTotal) * 100)}%</td><td class="trend">${dd.spark(perScreenDaily(k), 's1')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No visits recorded in this period.</p>'}
                </section>

                <div class="dash-grid g-3">
                    <section class="card card-pad dash-card" style="--d:520ms"><div class="card-head"><h3>Who uses the site</h3></div>${roleParts.length ? dd.donut(roleParts, { label: 'users' }) : '<p class="muted">No users yet.</p>'}</section>
                    <section class="card card-pad dash-card" style="--d:580ms"><div class="card-head"><h3>Professionals by state</h3><span class="muted">${verified} verified of ${data.pros.length}</span></div>${dd.bars(states, { cls: 's5' })}</section>
                    <section class="card card-pad dash-card" style="--d:640ms"><div class="card-head"><h3>Centers by type</h3></div>${dd.bars(centerTypes, { cls: 's3' })}</section>
                </div>

                <section class="card card-pad dash-card" style="--d:700ms">
                    <div class="card-head"><h3>Ads</h3><a class="see-all" href="#/admin/ads">Manage <i class='bx bx-chevron-right'></i></a></div>
                    ${adRows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Ad</th><th>Where</th><th>Status</th><th>Clicks</th></tr></thead><tbody>${adRows.slice(0, 8).map(({ a, clicks }) => `
                        <tr><td><strong>${esc(a.title || a.name || a.id)}</strong></td><td>${esc(a.placement || '—')}</td><td>${a.active === false ? '<span class="badge">off</span>' : '<span class="badge badge-success">live</span>'}</td><td>${dd.fmt(clicks)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No ads yet.</p>'}
                </section>
            </div>`;
            const root = $('#dash', host);
            dd.enter(root, { animate: true });
            root.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => { range = Number(b.dataset.range); RV.store.set('rv-admin-range', range); render(false); }));
            const refresh = $('[data-refresh]', root);
            refresh.addEventListener('click', async () => { RV.busy(refresh, true, 'Refreshing…'); try { await render(true); } catch (e) { fail(e); } });
        };
        await render(false);
    };

    /* ---------- applications ---------- */
    function normalizeApp(a, key) {
        const role = a.role || a.applicationType || a.userType || 'practitioner';
        const uid = a.userId || a.userID || (key && !key.startsWith('-') ? key : '');
        const base = { key, role, uid, status: a.status || 'pending', submitted: a.timestamp || a.createdAt, raw: a, reviewNote: a.reviewNote };
        if (a.listing || a.supplier) {
            return { ...base, listing: a.listing || {}, supplier: a.supplier, category: a.category || '', licenseNo: a.licenseNo || '', licenseUrl: a.licenseUrl || '', photoUrl: a.photoUrl || '',
                name: (a.listing && (a.listing.name || a.listing.centerName)) || (a.supplier && a.supplier.orgName) || a.applicantName, email: a.applicantEmail };
        }
        if (role === 'center') {
            const listing = { centerName: a['center-name'] || a.centerName || a.name, centerType: a['center-type'] || a.centerType, address: a['center-address'] || a.address,
                phone: a['center-phone'] || a.phone, email: a['center-email'] || a.email, website: a['center-website'] || a.website, description: a['center-description'] || a.description };
            return { ...base, listing, photoUrl: a['center-logoUrl'] || a.logo || a.img || '', licenseUrl: '', name: listing.centerName, email: listing.email };
        }
        if (role === 'supplier') {
            const supplier = { orgName: a['org-name'] || a.orgName || a.name, email: a['contact-email'] || a.contactEmail || a.email, phone: a['contact-phone'] || a.contactPhone || a.phone, productsOffered: a['products-offered'] || a.productsOffered };
            return { ...base, supplier, listing: {}, name: supplier.orgName, email: supplier.email };
        }
        const cat = D.categoryOf(a['prof-specialty'] || a.specialty || a['prof-job']);
        const listing = { name: a['prof-name'] || a.fullName, job: a['prof-job'] || a.specialty || a['prof-specialty'], phone: a['prof-phone'] || a.contactPhone,
            email: a['prof-email'] || a.contactEmail, bio: a['prof-bio'] || a.bio, experience: Number(a['prof-experience'] || a.yearsExperience) || undefined };
        return { ...base, role: 'practitioner', listing, category: cat ? cat.value : '', licenseUrl: a['prof-licenseUrl'] || a.licenseUrl || '', photoUrl: a['prof-pictureUrl'] || a.profileImage || '', name: listing.name, email: listing.email };
    }

    // Keep only values the listing rules accept.
    function cleanListing(l) {
        const out = {};
        Object.entries(l || {}).forEach(([k, v]) => {
            if (v === undefined || v === null || v === '') return;
            if ((k === 'website' || k === 'img') && !/^(https:\/\/|assets\/)/i.test(String(v))) return;
            if ((k === 'priceMin' || k === 'priceMax' || k === 'experience') && typeof v === 'string' && /^\d+(\.\d+)?$/.test(v)) v = Number(v);
            out[k] = v;
        });
        return out;
    }

    VIEWS.applications = async () => {
        const raw = await get('applications') || {};
        const apps = Object.entries(raw).map(([k, a]) => normalizeApp(a || {}, k)).sort((a, b) => RV.ts(b.submitted) - RV.ts(a.submitted));
        main.innerHTML = `
            <div><h2>Applications</h2><p class="muted mb-0">Review licences, then approve to publish the listing (it is marked verified) or reject with a note the applicant can see.</p></div>
            <div class="toolbar"><select class="input" data-filter style="max-width:200px">${RV.optionList([{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: '', label: 'All' }], 'pending')}</select></div>
            <div data-table></div>`;
        const render = () => {
            const st = $('[data-filter]', main).value;
            const shown = apps.filter(a => !st || a.status === st);
            $('[data-table]', main).innerHTML = table(['Applicant', 'Type', 'Discipline', 'Submitted', 'Status', ''], shown.map(a => `
                <tr data-key="${esc(a.key)}"><td><strong>${esc(a.name || '—')}</strong><br><small class="muted">${esc(a.email || '')}</small></td>
                <td>${esc(a.role)}</td><td>${esc((D.categoryOf(a.category) || {}).label || a.listing.centerType || '')}</td>
                <td>${esc(RV.dateTime(a.submitted))}</td><td>${statusBadge(a.status)}</td>
                <td class="actions"><button class="btn btn-sm btn-primary" data-review>Review</button></td></tr>`));
        };
        render();
        $('[data-filter]', main).addEventListener('change', render);
        main.addEventListener('click', e => {
            const row = e.target.closest('[data-key]');
            if (row && e.target.closest('[data-review]')) review(apps.find(a => a.key === row.dataset.key));
        });
    };

    function review(a) {
        const l = a.listing || {};
        const sup = a.supplier || {};
        const rows = [
            ['Type', a.role], ['User ID', a.uid || 'unknown'], ['Name', a.name], ['Email', a.email],
            ['Discipline', (D.categoryOf(a.category) || {}).label], ['Licence no.', a.licenseNo], ['Title', l.job], ['Center type', l.centerType],
            ['Phone', l.phone || sup.phone], ['WhatsApp', l.whatsapp], ['Location', [l.address, l.city, l.state, l.country].filter(Boolean).join(', ')],
            ['Fees', RV.priceRange(l)], ['Modes', Object.keys(l.serviceModes || {}).join(', ')],
            ['Covers', RV.coverageText(l)], ['Experience', l.experience], ['Qualifications', l.education], ['About', l.bio || l.description],
            ['Products', sup.productsOffered], ['Review note', a.reviewNote]
        ].filter(([, v]) => v !== undefined && v !== null && v !== '');
        const lic = RV.safeUrl(a.licenseUrl), photo = RV.img(a.photoUrl, '');
        const dlg = RV.dialog({
            title: 'Review application', wide: true,
            body: `
                ${photo ? `<img src="${esc(photo)}" alt="" class="thumb" style="width:80px;height:80px;margin-bottom:12px">` : ''}
                <dl class="kv">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
                <p class="mt-2">${lic ? `<a class="btn btn-sm" href="${esc(lic)}" target="_blank" rel="noopener"><i class='bx bx-file'></i> Open licence / certificate</a>` : '<span class="badge badge-warning">No licence attached</span>'}</p>
                ${a.role === 'practitioner' ? `<label class="field"><span>Discipline to list under</span><select data-cat>${RV.optionList([{ value: '', label: 'Choose…' }, ...D.CATEGORIES.map(c => ({ value: c.value, label: c.label }))], a.category)}</select></label>` : ''}
                <label class="field mt-2"><span>Note to the applicant (shown if rejected)</span><textarea class="input" data-note rows="2">${esc(a.reviewNote || '')}</textarea></label>
                ${!a.uid ? '<div class="notice warn mt-2"><i class="bx bx-error"></i><span>This application has no linked account, so the listing will be created without an owner who can edit it.</span></div>' : ''}
                <div class="form-actions"><button class="btn btn-danger" data-reject>Reject</button><button class="btn btn-primary" data-approve>Approve and publish</button></div>`
        });
        const note = () => dlg.querySelector('[data-note]').value.trim().slice(0, 1000);
        dlg.querySelector('[data-reject]').onclick = async () => {
            try {
                await db.ref('applications/' + a.key).update({ status: 'rejected', reviewNote: note(), reviewedAt: fb.TIMESTAMP, reviewedBy: RV.state.user.uid });
                dlg.close(); ok('Application rejected'); reload();
            } catch (err) { fail(err); }
        };
        dlg.querySelector('[data-approve]').onclick = async e => {
            const btn = e.currentTarget;
            RV.busy(btn, true, 'Publishing…');
            try {
                const key = a.uid || db.ref().push().key;
                const updates = {};
                if (a.role === 'supplier') {
                    const m = { ...cleanListing(sup), userId: a.uid || '', status: 'active', verified: true, createdAt: fb.TIMESTAMP };
                    if (RV.img(a.photoUrl, '')) m.img = a.photoUrl;
                    updates[`merchants/${key}`] = m;
                } else {
                    const node = a.role === 'center' ? 'centers' : 'professionals';
                    const listing = { ...cleanListing(l), verified: true, status: 'active' };
                    if (RV.img(a.photoUrl, '') && !listing.img) listing.img = a.photoUrl;
                    if (a.role === 'center') listing.userId = a.uid || '';
                    else {
                        listing.userID = a.uid || '';
                        const cat = dlg.querySelector('[data-cat]').value;
                        if (cat) listing.category = cat;
                    }
                    if (!listing.name && !listing.centerName) throw new Error('This application has no name to publish.');
                    updates[`${node}/${key}`] = listing;
                }
                updates[`applications/${a.key}/status`] = 'approved';
                updates[`applications/${a.key}/reviewNote`] = note();
                updates[`applications/${a.key}/reviewedAt`] = fb.TIMESTAMP;
                updates[`applications/${a.key}/reviewedBy`] = RV.state.user.uid;
                await db.ref().update(updates);
                dlg.close();
                ok('Approved — the listing is live');
                reload();
            } catch (err) { RV.busy(btn, false); fail(err); }
        };
    }

    /* ---------- listings ---------- */
    function listingView(kind) {
        const node = kind === 'pros' ? 'professionals' : 'centers';
        return async () => {
            const rows = (await list(node)).sort((a, b) => (Number(a.pos) || 9999) - (Number(b.pos) || 9999));
            const title = kind === 'pros' ? 'Professionals' : 'Centers & mobile services';
            main.innerHTML = `
                <div class="row-between"><div><h2>${title}</h2><p class="muted mb-0">${rows.length} listings. Edit any field, verify, feature on the home page, suspend or remove.</p></div><button class="btn btn-primary" data-new><i class='bx bx-plus'></i> Add listing</button></div>
                <div class="toolbar"><input class="input" type="search" placeholder="Search name, place or discipline" data-search>
                    <select class="input" data-flag style="max-width:200px"><option value="">All</option><option value="unverified">Not verified</option><option value="verified">Verified</option><option value="featured">Featured</option><option value="suspended">Suspended</option></select></div>
                <div data-table></div>`;
            const render = () => {
                const q = RV.lower($('[data-search]', main).value);
                const flag = $('[data-flag]', main).value;
                const shown = rows.filter(r => (!q || RV.lower([r.name, r.centerName, r.job, r.city, r.state, r.location, r.address, r.category, r.centerType].join(' ')).includes(q)) &&
                    (!flag || (flag === 'unverified' ? r.verified !== true : flag === 'suspended' ? r.status === 'suspended' : r[flag] === true)));
                $('[data-table]', main).innerHTML = table(['', 'Name', kind === 'pros' ? 'Discipline' : 'Type', 'Location', 'Fees', 'Flags', ''], shown.map(r => `
                    <tr data-id="${esc(r.id)}">
                        <td><img class="thumb" src="${esc(RV.img(r.img || r.ing, kind === 'pros' ? 'assets/img/profile.png' : 'assets/img/center.jpg'))}" alt="" loading="lazy" onerror="this.src='assets/img/profile.png'"></td>
                        <td><a href="#/profile?id=${encodeURIComponent(r.id)}" target="_blank"><strong>${esc(r.name || r.centerName || '—')}</strong></a><br><small class="muted">${esc(r.email || '')} ${esc(r.phone || '')}</small></td>
                        <td>${esc(kind === 'pros' ? ((D.listingCategory(r) || {}).label || r.job || '') : (r.centerType || ''))}</td>
                        <td>${esc(RV.place(r) || r.address || '')}</td>
                        <td>${esc(RV.priceRange(r))}</td>
                        <td>${badge(r.verified === true, 'verified', 'unverified')} ${badge(r.featured === true, 'featured')} ${r.status === 'suspended' ? '<span class="badge badge-danger">suspended</span>' : ''}</td>
                        <td class="actions"><button class="btn btn-sm" data-edit>Edit</button> <button class="btn btn-sm" data-verify>${r.verified === true ? 'Unverify' : 'Verify'}</button> <button class="btn btn-sm" data-suspend>${r.status === 'suspended' ? 'Restore' : 'Suspend'}</button> <button class="btn btn-sm btn-ghost" data-del aria-label="Delete"><i class='bx bx-trash'></i></button></td>
                    </tr>`));
            };
            render();
            $('[data-search]', main).addEventListener('input', RV.debounce(render, 150));
            $('[data-flag]', main).addEventListener('change', render);
            $('[data-new]', main).onclick = () => editListing(kind, node, null);
            main.addEventListener('click', async e => {
                const row = e.target.closest('[data-id]');
                if (!row) return;
                const r = rows.find(x => x.id === row.dataset.id);
                const ref = db.ref(`${node}/${r.id}`);
                try {
                    if (e.target.closest('[data-edit]')) editListing(kind, node, r);
                    else if (e.target.closest('[data-verify]')) { await ref.update({ verified: r.verified !== true }); ok('Updated'); reload(); }
                    else if (e.target.closest('[data-suspend]')) { await ref.update({ status: r.status === 'suspended' ? 'active' : 'suspended' }); ok('Updated'); reload(); }
                    else if (e.target.closest('[data-del]') && await RV.confirm(`Remove the listing for ${r.name || r.centerName}? Their account stays; only the public listing is removed.`, { ok: 'Remove listing', danger: true })) {
                        await ref.remove(); ok('Listing removed'); reload();
                    }
                } catch (err) { fail(err); }
            });
        };
    }

    function editListing(kind, node, r) {
        const isNew = !r;
        const dlg = RV.dialog({
            title: isNew ? 'Add listing' : `Edit ${r.name || r.centerName || 'listing'}`, wide: true,
            body: `<form novalidate>
                ${isNew ? `<label class="field"><span>Owner’s user ID <em>(optional — lets them edit it; find it under Users)</em></span><input class="input" name="ownerUid" maxlength="128"></label>` : ''}
                <label class="field mt-2"><span>Photo / logo</span><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
                ${RV.listingFormHTML(kind, r || {}, { admin: true })}
                <div class="form-msg error mt-2" hidden></div>
                <div class="form-actions"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn btn-primary" type="submit">Save</button></div></form>`
        });
        const form = dlg.querySelector('form');
        dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const msg = form.querySelector('.form-msg');
            const { updates, error } = RV.readListingForm(form, kind, r || {}, { admin: true });
            if (error) { msg.textContent = error; msg.hidden = false; return; }
            const btn = form.querySelector('[type=submit]');
            RV.busy(btn, true, 'Saving…');
            try {
                const photo = form.photo.files[0];
                if (photo) { await fb.auth.currentUser.getIdToken(true); updates.img = await RV.upload(`media/${RV.fileName(photo)}`, photo); }
                let key = r && r.id;
                if (isNew) {
                    const owner = form.ownerUid.value.trim();
                    if (owner && !/^[\w-]{10,128}$/.test(owner)) throw new Error('That user ID does not look right.');
                    key = owner || db.ref(node).push().key;
                    if (kind === 'pros') updates.userID = owner; else updates.userId = owner;
                }
                Object.keys(updates).forEach(k => { if (isNew && updates[k] === null) delete updates[k]; });
                await db.ref(`${node}/${key}`).update(updates);
                dlg.close(); ok('Listing saved'); reload();
            } catch (err) {
                RV.busy(btn, false);
                msg.textContent = RV.errorMessage(err); msg.hidden = false;
            }
        });
    }
    VIEWS.professionals = listingView('pros');
    VIEWS.centers = listingView('centers');

    /* ---------- users ---------- */
    VIEWS.users = async () => {
        const [users, admins, blocked] = await Promise.all([get('userdata'), get('admins'), get('blocked')]);
        const rows = Object.entries(users || {}).map(([id, u]) => ({ ...(u || {}), id })).sort((a, b) => RV.ts(b.createdAt) - RV.ts(a.createdAt));
        const me = RV.state.user.uid;
        main.innerHTML = `
            <div><h2>Users</h2><p class="muted mb-0">${rows.length} accounts. Admins have full control; blocked users can still sign in but cannot book, review, apply, enrol or edit.</p></div>
            <div class="toolbar"><input class="input" type="search" placeholder="Search name or email" data-search></div>
            <div data-table></div>`;
        const render = () => {
            const q = RV.lower($('[data-search]', main).value);
            const shown = rows.filter(u => !q || RV.lower([u.name, u.email, u.phone, u.id].join(' ')).includes(q)).slice(0, 300);
            $('[data-table]', main).innerHTML = table(['Name', 'Role', 'Joined', 'Access', ''], shown.map(u => {
                const isAdmin = admins && admins[u.id] === true, isBlocked = blocked && blocked[u.id];
                return `<tr data-id="${esc(u.id)}"><td><strong>${esc(u.name || '—')}</strong><br><small class="muted">${esc(u.email || '')} · <code>${esc(u.id)}</code></small></td>
                    <td>${esc(u.role || 'regular')}</td><td>${esc(RV.date(u.createdAt))}</td>
                    <td>${isAdmin ? '<span class="badge badge-accent">admin</span>' : ''} ${isBlocked ? '<span class="badge badge-danger">blocked</span>' : ''}</td>
                    <td class="actions"><a class="btn btn-sm" href="#/profile?id=${encodeURIComponent(u.id)}" target="_blank">Profile</a>
                    ${u.id !== me ? `<button class="btn btn-sm" data-admin="${isAdmin ? 0 : 1}">${isAdmin ? 'Remove admin' : 'Make admin'}</button>
                    <button class="btn btn-sm ${isBlocked ? '' : 'btn-danger'}" data-block="${isBlocked ? 0 : 1}">${isBlocked ? 'Unblock' : 'Block'}</button>` : '<span class="muted">you</span>'}</td></tr>`;
            }));
        };
        render();
        $('[data-search]', main).addEventListener('input', RV.debounce(render, 150));
        main.addEventListener('click', async e => {
            const row = e.target.closest('[data-id]');
            if (!row) return;
            const uid = row.dataset.id;
            const a = e.target.closest('[data-admin]'), b = e.target.closest('[data-block]');
            try {
                if (a) {
                    const on = a.dataset.admin === '1';
                    if (!(await RV.confirm(on ? 'Give this user full admin control?' : 'Remove admin access for this user?', { ok: on ? 'Make admin' : 'Remove', danger: on }))) return;
                    await db.ref('admins/' + uid).set(on ? true : null);
                    ok('Updated'); reload();
                }
                if (b) {
                    const on = b.dataset.block === '1';
                    await db.ref('blocked/' + uid).set(on ? true : null);
                    ok(on ? 'User blocked' : 'User unblocked'); reload();
                }
            } catch (err) { fail(err); }
        });
    };

    /* ---------- bookings ---------- */
    // An intake answered "Yes, and I may act on them" to the safety question: the care team should call first
    const bookingSafety = b => !!(b && b.intake && /may act on them/i.test(String(b.intake.safety_check || '')) && b.status !== 'completed' && b.status !== 'cancelled');
    VIEWS.bookings = async () => {
        const [rows, pros] = await Promise.all([list('bookings'), list('professionals')]);
        rows.sort((a, b) => RV.ts(b.createdAt) - RV.ts(a.createdAt));
        main.innerHTML = `
            <div><h2>Bookings</h2><p class="muted mb-0">Teletherapy, home and clinic visits, intakes and tutoring requests. Assign a professional, schedule, and keep the client updated.</p></div>
            <div class="toolbar">
                <select class="input" data-status style="max-width:180px">${RV.optionList([{ value: '', label: 'All statuses' }, 'new', 'contacted', 'confirmed', 'completed', 'cancelled'], '')}</select>
                <select class="input" data-type style="max-width:180px">${RV.optionList([{ value: '', label: 'All types' }, 'teletherapy', 'home-visit', 'clinic', 'intake', 'tutoring', 'consultation'], '')}</select>
                <input class="input" type="search" placeholder="Search client, phone or reference" data-search>
                <label class="check"><input type="checkbox" data-safety> Safety flags only</label>
            </div>
            <div data-table></div>`;
        const render = () => {
            const st = $('[data-status]', main).value, ty = $('[data-type]', main).value, q = RV.lower($('[data-search]', main).value);
            const onlySafety = $('[data-safety]', main).checked;
            const shown = rows.filter(b => (!onlySafety || bookingSafety(b)) && (!st || b.status === st) && (!ty || b.type === ty) && (!q || RV.lower([b.name, b.phone, b.userEmail, b.id, b.service, b.proName].join(' ')).includes(q)));
            $('[data-table]', main).innerHTML = table(['Ref', 'Received', 'Client', 'Request', 'With', 'Status', ''], shown.map(b => `
                <tr data-id="${esc(b.id)}"><td><code>${esc(b.id.slice(-6).toUpperCase())}</code></td><td>${esc(RV.dateTime(b.createdAt))}</td>
                <td><strong>${esc(b.name || '—')}</strong><br><small class="muted">${esc(b.phone || '')}</small></td>
                <td>${bookingSafety(b) ? `<span class="badge badge-danger" title="This intake mentions possible self-harm. Contact the client first."><i class='bx bx-error'></i> Safety</span> ` : ''}${esc(b.service || '')}<br><small class="muted">${esc([b.type, b.audience, b.plan].filter(Boolean).join(' · '))}</small></td>
                <td>${esc(b.proName || '—')}</td><td>${statusBadge(b.status)}</td>
                <td class="actions"><button class="btn btn-sm btn-primary" data-open>Manage</button></td></tr>`));
        };
        render();
        ['[data-status]', '[data-type]', '[data-safety]'].forEach(s => $(s, main).addEventListener('change', render));
        $('[data-search]', main).addEventListener('input', RV.debounce(render, 150));
        main.addEventListener('click', e => {
            const row = e.target.closest('[data-id]');
            if (row && e.target.closest('[data-open]')) manageBooking(rows.find(b => b.id === row.dataset.id), pros);
        });
    };

    function manageBooking(b, pros) {
        const intake = b.intake ? Object.entries(b.intake).map(([k, v]) => `<dt>${esc(k.replace(/_/g, ' '))}</dt><dd>${esc(v)}</dd>`).join('') : '';
        const details = [['Reference', b.id.slice(-6).toUpperCase()], ['Received', RV.dateTime(b.createdAt)], ['Type', b.type], ['Service', b.service], ['For', b.audience], ['Plan', b.plan],
            ['Preferred', [b.preferredDate, b.timeOfDay].filter(Boolean).join(' · ')], ['Address / location', b.location], ['Client', b.name], ['Phone', b.phone], ['Account email', b.userEmail],
            ['Notes', b.notes], ['Quoted fees', b.price]].filter(([, v]) => v);
        const proOptions = [{ value: '', label: 'Not assigned' }, ...pros.filter(RV.isLive).map(p => ({ value: p.id, label: `${p.name || 'Unnamed'} — ${(D.listingCategory(p) || {}).short || p.job || ''}` }))];
        const dlg = RV.dialog({
            title: `Booking ${b.id.slice(-6).toUpperCase()}`, wide: true,
            body: `${bookingSafety(b) ? `<div class="notice warn" style="margin-bottom:12px"><i class='bx bx-error'></i><span><strong>Safety flag.</strong> This intake says there may be thoughts of self-harm. Contact the client as soon as possible and follow your safety protocol.</span></div>` : ''}<dl class="kv">${details.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
                ${intake ? `<h4 class="mt-2">Intake answers</h4><dl class="kv">${intake}</dl>` : ''}
                <form class="mt-2" novalidate>
                    <div class="form-grid">
                        <label class="field"><span>Status</span><select name="status">${RV.optionList(['new', 'contacted', 'confirmed', 'completed', 'cancelled'], b.status)}</select></label>
                        <label class="field"><span>Assign professional</span><select name="proId">${RV.optionList(proOptions, b.proId || '')}</select></label>
                        <label class="field"><span>Scheduled for</span><input name="scheduledAt" maxlength="60" value="${esc(b.scheduledAt || '')}" placeholder="e.g. Mon 3 Nov, 10:00 WAT"></label>
                        <label class="field"><span>Session link</span><input name="meetingLink" value="${esc(b.meetingLink || '')}" placeholder="https://meet…"></label>
                        <label class="field full"><span>Internal note</span><textarea name="adminNote" rows="2" maxlength="3000">${esc(b.adminNote || '')}</textarea></label>
                    </div>
                    <div class="form-actions">
                        ${RV.digits(b.phone) ? `<a class="btn btn-whatsapp" href="${esc(RV.waLink(b.phone, `Hello ${b.name || ''}, this is RehabVerve about your booking #${b.id.slice(-6).toUpperCase()}.`))}" target="_blank" rel="noopener"><i class='bx bxl-whatsapp'></i> WhatsApp client</a>` : ''}
                        <button type="button" class="btn btn-ghost" data-delete><i class='bx bx-trash'></i> Delete</button>
                        <button type="submit" class="btn btn-primary">Save</button>
                    </div>
                </form>`
        });
        const form = dlg.querySelector('form');
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const v = RV.formValues(form);
            if (v.meetingLink && !/^https:\/\//i.test(v.meetingLink)) { RV.toast('Session link must start with https://', 'error'); return; }
            const pro = pros.find(p => p.id === v.proId);
            try {
                await db.ref('bookings/' + b.id).update({
                    status: v.status, proId: v.proId || null, proName: pro ? (pro.name || '') : null,
                    scheduledAt: v.scheduledAt || null, meetingLink: v.meetingLink || null, adminNote: v.adminNote || null, updatedAt: fb.TIMESTAMP
                });
                dlg.close(); ok('Booking updated'); reload();
            } catch (err) { fail(err); }
        });
        dlg.querySelector('[data-delete]').onclick = async () => {
            if (!(await RV.confirm('Delete this booking permanently?', { ok: 'Delete', danger: true }))) return;
            try { await db.ref('bookings/' + b.id).remove(); dlg.close(); ok('Deleted'); reload(); } catch (err) { fail(err); }
        };
    }

    /* ---------- classes ---------- */
    VIEWS.classes = async () => {
        const [rows, pros] = await Promise.all([list('classes'), list('professionals')]);
        rows.sort((a, b) => RV.ts(b.createdAt) - RV.ts(a.createdAt));
        const enrol = await Promise.all(rows.map(c => list('enrollments/' + c.id)));
        main.innerHTML = `
            <div class="row-between"><div><h2>Classes</h2><p class="muted mb-0">Online classes and tutoring for children. Assign a tutor; they manage students, assignments and grading from the class page.</p></div><button class="btn btn-primary" data-new><i class='bx bx-plus'></i> New class</button></div>
            ${table(['Class', 'Tutor', 'Schedule', 'Price', 'Students', 'Status', ''], rows.map((c, i) => {
                const e = enrol[i];
                return `<tr data-id="${esc(c.id)}"><td><strong>${esc(c.title)}</strong><br><small class="muted">${esc([c.subject, c.ageGroup].filter(Boolean).join(' · '))}</small></td>
                    <td>${esc(c.tutorName || '—')}</td><td>${esc(c.schedule || '')}</td><td>${esc(RV.money(c.price, c.currency || 'NGN') || 'Free')}</td>
                    <td>${e.filter(x => x.status === 'active').length} enrolled${e.some(x => x.status === 'pending') ? ` · <span class="badge badge-warning">${e.filter(x => x.status === 'pending').length} waiting</span>` : ''}</td>
                    <td>${statusBadge(c.status)}</td>
                    <td class="actions"><a class="btn btn-sm" href="#/class?id=${encodeURIComponent(c.id)}" target="_blank">Classroom</a> <button class="btn btn-sm" data-edit>Edit</button> <button class="btn btn-sm btn-ghost" data-del aria-label="Delete"><i class='bx bx-trash'></i></button></td></tr>`;
            }))}`;
        const tutorOptions = [{ value: '', label: 'No tutor yet' }, ...pros.filter(RV.isLive).map(p => ({ value: p.id, label: `${p.name || 'Unnamed'} — ${(D.listingCategory(p) || {}).short || p.job || ''}` }))];
        const fields = [
            { k: 'title', label: 'Title', required: true, full: true },
            { k: 'subject', label: 'Subject', type: 'select', options: D.CLASS_SUBJECTS },
            { k: 'ageGroup', label: 'Age group', type: 'select', options: D.AGE_GROUPS },
            { k: 'tutorId', label: 'Tutor', type: 'select', options: tutorOptions },
            { k: 'status', label: 'Status', type: 'select', options: [{ value: 'open', label: 'Open — enrolling' }, { value: 'full', label: 'Full' }, { value: 'closed', label: 'Closed' }], def: 'open' },
            { k: 'schedule', label: 'Schedule', placeholder: 'Saturdays 10:00 WAT' },
            { k: 'startDate', label: 'Start date', type: 'date' },
            { k: 'durationWeeks', label: 'Length (weeks)', type: 'number' },
            { k: 'capacity', label: 'Class size (max)', type: 'number' },
            { k: 'price', label: 'Price (0 = free)', type: 'number' },
            { k: 'currency', label: 'Currency', type: 'select', options: Object.keys(D.CURRENCIES), def: 'NGN' },
            { k: 'priceUnit', label: 'Charged per', type: 'select', options: Object.keys(D.PRICE_UNITS), def: 'month' },
            { k: 'img', label: 'Image', type: 'image', full: true },
            { k: 'description', label: 'Description', type: 'textarea', full: true },
            { k: 'meetingLink', label: 'Joining link (private — only enrolled families see it)', type: 'url', full: true }
        ];
        const open = async c => {
            const priv = c ? await get('classPrivate/' + c.id).catch(() => null) : null;
            editor({
                title: c ? 'Edit class' : 'New class', fields, data: { ...(c || {}), meetingLink: (priv && priv.meetingLink) || '' },
                onSave: async v => {
                    if (v.meetingLink && !/^https:\/\//i.test(v.meetingLink)) throw new Error('The joining link must start with https://');
                    const tutor = pros.find(p => p.id === v.tutorId);
                    const { meetingLink, ...rec } = v;
                    rec.tutorName = tutor ? (tutor.name || '') : '';
                    const key = c ? c.id : db.ref('classes').push().key;
                    const updates = {};
                    Object.entries(rec).forEach(([k, val]) => { updates[`classes/${key}/${k}`] = val; });
                    if (!c) updates[`classes/${key}/createdAt`] = fb.TIMESTAMP;
                    updates[`classPrivate/${key}/meetingLink`] = meetingLink || null;
                    await db.ref().update(updates);
                }
            });
        };
        $('[data-new]', main).onclick = () => open(null);
        main.addEventListener('click', async e => {
            const row = e.target.closest('[data-id]');
            if (!row) return;
            const c = rows.find(x => x.id === row.dataset.id);
            if (e.target.closest('[data-edit]')) open(c);
            if (e.target.closest('[data-del]') && await RV.confirm(`Delete “${c.title}” with its enrolments, assignments and submissions?`, { ok: 'Delete class', danger: true })) {
                try {
                    await db.ref().update({ [`classes/${c.id}`]: null, [`classPrivate/${c.id}`]: null, [`enrollments/${c.id}`]: null, [`assignments/${c.id}`]: null, [`submissions/${c.id}`]: null });
                    ok('Class deleted'); reload();
                } catch (err) { fail(err); }
            }
        });
    };

    /* ---------- content ---------- */
    const NEWS_FIELDS = [
        { k: 'title', label: 'Title', required: true, full: true },
        { k: 'category', label: 'Category', placeholder: 'Research, Policy, Guides, Events…' },
        { k: 'author', label: 'Author', def: 'RehabVerve Team' },
        { k: 'timestamp', label: 'Publish date', type: 'datetime', hint: 'Leave empty for now' },
        { k: 'published', label: 'Published (untick to keep as a draft)', type: 'checkbox', def: true },
        { k: 'img', label: 'Cover image', type: 'image', full: true, ai: true },
        { k: 'description', label: 'Short summary', type: 'textarea', rows: 2, full: true },
        { k: 'content', label: 'Article', type: 'textarea', rows: 14, full: true }
    ];
    VIEWS.news = contentView({
        node: 'blogPosts', title: 'News — Rehab updates', singular: 'post',
        intro: 'Write in plain text (**bold**, *italic*, blank line for a new paragraph, links are detected) or paste simple HTML.',
        head: ['Title', 'Category', 'Date', 'Visible'],
        sort: (a, b) => RV.ts(b.timestamp) - RV.ts(a.timestamp),
        columns: p => [`<strong>${esc(p.title)}</strong>`, esc(p.category || ''), esc(RV.date(p.timestamp)), p.published === false ? '<span class="badge">draft</span>' : '<span class="badge badge-success">published</span>'],
        fields: NEWS_FIELDS,
        prepare: v => ({ ...v, timestamp: v.timestamp || Date.now() })
    });

    /* ---------- AI newsroom ---------- */
    // Drafts are kept for this browser tab so they survive moving between sections.
    const DRAFTS_KEY = 'rv-newsroom-drafts';
    const loadDrafts = () => { try { return JSON.parse(sessionStorage.getItem(DRAFTS_KEY) || '[]'); } catch (e) { return []; } };
    const saveDrafts = d => { try { sessionStorage.setItem(DRAFTS_KEY, JSON.stringify(d)); } catch (e) { /* storage full or blocked */ } };
    const KIND_ICON = { news: 'bx-news', research: 'bx-test-tube', education: 'bx-book-open' };

    async function publishDraft(d, overrides = {}) {
        const post = {
            title: d.title, category: d.category, author: 'RehabVerve Team',
            description: d.description || '', content: d.content, img: d.img || null,
            published: true, timestamp: Date.now(), createdAt: fb.TIMESTAMP,
            aiGenerated: true, source: d.source || null, sourceUrl: d.sourceUrl || null, imgCredit: d.imgCredit || null,
            ...overrides
        };
        await db.ref('blogPosts').push(post);
    }

    VIEWS.newsroom = async () => {
        let drafts = loadDrafts();
        main.innerHTML = `
            <div class="row-between"><h2><i class='bx bx-bot'></i> AI newsroom</h2><div class="row" style="gap:8px"><button class="btn btn-sm" data-check><i class='bx bx-pulse'></i> Check AI setup</button><a class="btn btn-sm" href="#/admin/news"><i class='bx bx-news'></i> Published posts</a></div></div>
            <div data-status hidden></div>
            <div class="card card-pad" data-browser-ai><div class="spinner"></div></div>
            <div class="card card-pad stack">
                <div class="mode-pills" role="group" aria-label="What to write">
                    <label><input type="radio" name="nr-mode" value="mix" checked><span><i class='bx bx-shuffle'></i>Mix</span></label>
                    <label><input type="radio" name="nr-mode" value="news"><span><i class='bx bx-news'></i>Latest news</span></label>
                    <label><input type="radio" name="nr-mode" value="research"><span><i class='bx bx-test-tube'></i>New research</span></label>
                    <label><input type="radio" name="nr-mode" value="education"><span><i class='bx bx-book-open'></i>Topics</span></label>
                </div>
                <div class="row">
                    <label class="pill-field" style="flex:0 0 auto"><i class='bx bx-layer'></i><span class="sr-only">How many</span>
                        <select data-count>${[1, 2, 3, 4, 5].map(n => `<option value="${n}"${n === 3 ? ' selected' : ''}>${n} post${n === 1 ? '' : 's'}</option>`).join('')}</select></label>
                    <button class="btn btn-primary btn-lg grow" data-run><i class='bx bxs-magic-wand'></i> Generate posts</button>
                </div>
                <p class="hint mb-0 icon-points"><span><i class='bx bx-globe'></i>Google News + PubMed</span><span><i class='bx bxs-magic-wand'></i>AI covers that match each story</span><span><i class='bx bx-check-shield'></i>You review before posting</span></p>
            </div>
            <div class="row-between" data-bar hidden><strong data-n></strong><div class="row"><button class="btn btn-sm btn-ghost" data-clear><i class='bx bx-trash'></i> Discard all</button><button class="btn btn-sm btn-primary" data-all><i class='bx bx-send'></i> Publish all</button></div></div>
            <div class="grid" data-drafts></div>`;

        // Browser AI mode (temporary): lets the website read the AI keys from the database while the functions are not deployed
        const bai = $('[data-browser-ai]', main);
        const paintBai = on => {
            bai.innerHTML = `<div class="row-between" style="gap:12px;align-items:flex-start">
                <div><strong><i class='bx bx-bolt-circle'></i> Browser AI mode</strong> <span class="badge ${on ? 'badge-warning' : ''}">${on ? 'ON' : 'off'}</span>
                <p class="muted mb-0" style="font-size:.9rem">${on
                    ? 'The AI keys in <code>tokens/</code> can be read by anyone who opens the site. Turn this off and replace the keys as soon as the Cloud Functions are deployed.'
                    : 'Until the Cloud Functions are deployed, the website can use the AI keys from the database directly (chat, AI check, newsroom, covers). Turning it on lets anyone who opens the site read those keys.'}</p></div>
                <button type="button" class="btn btn-sm ${on ? '' : 'btn-primary'}" data-bai>${on ? 'Turn off' : 'Turn on'}</button></div>`;
        };
        fb.db.ref('siteConfig/browserAiKeys').once('value').then(v => paintBai(v.val() === true), () => paintBai(false));
        bai.addEventListener('click', async e => {
            const b = e.target.closest('[data-bai]');
            if (!b) return;
            const turnOn = b.textContent.trim() === 'Turn on';
            if (turnOn && !await RV.confirm('Turn on browser AI mode? Anyone who opens the site will be able to read your AI keys. Use keys with a low spending limit, and turn this off after deploying the functions.', { ok: 'Turn on', danger: true })) return;
            RV.busy(b, true, 'Saving…');
            try {
                await fb.db.ref('siteConfig/browserAiKeys').set(turnOn);
                paintBai(turnOn);
                ok(turnOn ? 'Browser AI mode is on' : 'Browser AI mode is off');
            } catch (err) { RV.busy(b, false); fail(err); }
        });

        const host = $('[data-drafts]', main);
        const draw = () => {
            saveDrafts(drafts);
            $('[data-bar]', main).hidden = !drafts.length;
            $('[data-n]', main).textContent = `${drafts.length} draft${drafts.length === 1 ? '' : 's'} to review`;
            host.innerHTML = drafts.map((d, i) => `
                <article class="card media-card" data-i="${i}">
                    <div class="media"><img src="${esc(RV.img(d.img, 'assets/img/blog-placeholder.jpg'))}" alt="" onerror="this.src='assets/img/blog-placeholder.jpg'"><span class="tag"><i class='bx ${KIND_ICON[d.kind] || 'bx-news'}'></i>${esc(d.category)}</span>${isAiCredit(d.imgCredit) ? `<span class="tag ai-tag"><i class='bx bxs-magic-wand'></i>AI cover</span>` : ''}</div>
                    <div class="body">
                        <h3>${esc(d.title)}</h3>
                        <p>${esc(d.description)}</p>
                        ${d.sourceUrl && RV.safeUrl(d.sourceUrl) ? `<div class="meta"><i class='bx bx-link-external'></i><a href="${esc(RV.safeUrl(d.sourceUrl))}" target="_blank" rel="noopener">${esc(d.source || 'Source')}</a></div>` : ''}
                        ${d.imgCredit ? `<div class="meta"><i class='bx bx-image'></i>${isAiCredit(d.imgCredit) ? 'AI-generated illustration' : `${esc(d.imgCredit.creator)}${d.imgCredit.license ? ' · ' + esc(d.imgCredit.license) : ''} (stock photo)`}</div>` : '<div class="meta"><i class="bx bx-image"></i>No cover yet — use “New AI image”</div>'}
                        <div class="foot"><button class="btn btn-sm btn-ghost" data-drop aria-label="Discard"><i class='bx bx-trash'></i></button><span class="nr-actions"><button class="btn btn-sm" data-newimg title="Make a new picture for this post"><i class='bx bxs-magic-wand'></i> New AI image</button><button class="btn btn-sm" data-view><i class='bx bx-show'></i> Review</button><button class="btn btn-sm btn-primary" data-pub><i class='bx bx-send'></i> Publish</button></span></div>
                    </div>
                </article>`).join('') || RV.empty('Tap <strong>Generate posts</strong> to draft fresh rehab updates.', 'bx-bot');
        };
        draw();

        $('[data-run]', main).addEventListener('click', async e => {
            const btn = e.currentTarget;
            RV.busy(btn, true, 'Searching and writing… about a minute');
            try {
                const mode = (main.querySelector('[name=nr-mode]:checked') || {}).value || 'mix';
                const count = Number($('[data-count]', main).value);
                let res;
                try {
                    await RV.loadSdk(['functions']);
                    if (!fb.functions) throw new Error('The AI service is not available right now.');
                    res = await fb.functions.httpsCallable('aiNewsroom', { timeout: 300000 })({ mode, count });
                } catch (err) {
                    if (RV.ai && RV.ai.unreachable(err) && await RV.ai.enabled()) {
                        res = { data: await RV.ai.newsroom({ mode, count }) };
                        RV.toast('Cloud Functions are not deployed, so browser AI mode wrote these (guides and topics, no live headlines).', 'info', 8000);
                    } else throw err;
                }
                const fresh = (res.data && res.data.posts) || [];
                drafts = fresh.concat(drafts).slice(0, 20);
                draw();
                ok(`${fresh.length} draft${fresh.length === 1 ? '' : 's'} ready to review`);
                const im = (res.data && res.data.images) || {}, warn = ((res.data && res.data.warnings) || [])[0];
                if (im.stock || im.none) RV.toast(`${(im.stock || 0) + (im.none || 0)} cover${(im.stock || 0) + (im.none || 0) === 1 ? '' : 's'} could not be made with AI${warn ? ` (${warn})` : ''} — tap “Check AI setup”.`, 'info', 9000);
            } catch (err) {
                // "[0]" = no answer at all (not deployed / offline); anything else is a message from the server
                if (/^functions\/(internal|not-found)$/.test((err && err.code) || '') && /^(internal|not[ -]found) \[0\]$/i.test((err && err.message) || '')) {
                    RV.toast('The AI newsroom could not be reached. Tap “Check AI setup” to see why.', 'error', 8000);
                } else if (/^INTERNAL$/.test((err && err.message) || '')) {
                    RV.toast('The newsroom hit a problem on the server. Please try again, or try “Topics”.', 'error', 8000);
                } else fail(err);
            } finally {
                RV.busy(btn, false);
            }
        });

        // Health check: is the function deployed, is the key there, does DeepSeek accept it?
        $('[data-check]', main).addEventListener('click', async e => {
            const btn = e.currentTarget, box = $('[data-status]', main);
            const row = (good, text) => `<li><i class='bx ${good ? 'bx-check-circle' : 'bx-x-circle'}' style="color:var(--${good ? 'success' : 'danger'})"></i><span>${text}</span></li>`;
            RV.busy(btn, true, 'Checking…');
            let html;
            try {
                await RV.loadSdk(['functions']);
                if (!fb.functions) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
                const r = (await fb.functions.httpsCallable('aiStatus', { timeout: 30000 })()).data || {};
                html = row(true, 'Cloud Functions are deployed and reachable')
                    + row(r.key, r.key ? 'AI key found at <code>tokens/deepseek/api_key</code>' : 'No AI key at <code>tokens/deepseek/api_key</code> — add it in Firebase Console → Realtime Database')
                    + (r.key && r.ai !== 'ok' ? row(r.keyLooksRight, r.keyLooksRight ? 'Key format looks right' : 'The key does not look like a DeepSeek key (it should start with <code>sk-</code>, with no spaces or quotes)') : '')
                    + (r.key ? row(r.ai === 'ok', r.ai === 'ok' ? `DeepSeek accepts the key (${esc(r.model)})` : `DeepSeek: ${esc(r.ai)}`) : '')
                    + row(r.imageKey, r.imageKey ? 'OpenAI key found for cover images' : 'No OpenAI key — covers will use stock photos. Add the key at <code>tokens/openai/api_key</code> (Firebase Console → Realtime Database)')
                    + (r.imageKey ? row(r.imageOk === 'ok' || /will be used/.test(r.imageOk || ''), r.imageOk === 'ok' ? `OpenAI image model ready (${esc(r.imageModel)})` : `OpenAI images: ${esc(r.imageOk)}`) : '');
            } catch (err) {
                const code = (err && err.code) || '';
                if (/internal|not-found|unavailable/.test(code)) {
                    html = row(false, 'The Cloud Functions cannot be reached. They are probably not deployed yet: run <code>firebase deploy --only functions</code> (needs the Blaze plan). See docs/SETUP.md.');
                    // Browser AI mode: is it on, and do the keys work from here?
                    try {
                        const r = await RV.ai.status();
                        html += row(r.flag, r.flag ? 'Browser AI mode is ON (temporary)' : 'Browser AI mode is off. Turn it on above to use the AI before the functions are deployed.')
                            + (r.flag ? row(r.key, r.key ? 'AI key readable from the browser' : 'No AI key at <code>tokens/deepseek/api_key</code>, or the database rules are not updated yet (see docs/SETUP.md)') : '')
                            + (r.flag && r.key ? row(r.ai === 'ok', r.ai === 'ok' ? 'DeepSeek accepts the key from this browser' : `DeepSeek: ${esc(r.ai)}`) : '')
                            + (r.flag ? row(r.imageKey, r.imageKey ? 'OpenAI key readable for cover images' : 'No OpenAI key at <code>tokens/openai/api_key</code> — posts will have no AI cover') : '');
                    } catch (e2) { /* ignore */ }
                } else html = row(false, esc(RV.errorMessage(err)));
            } finally {
                RV.busy(btn, false);
            }
            box.innerHTML = `<div class="card card-pad"><ul class="check-list mb-0">${html}</ul></div>`;
            box.hidden = false;
        });

        main.addEventListener('click', async e => {
            if (e.target.closest('[data-clear]')) {
                if (await RV.confirm('Discard all drafts?', { ok: 'Discard', danger: true })) { drafts = []; draw(); }
                return;
            }
            if (e.target.closest('[data-all]')) {
                if (!await RV.confirm(`Publish ${drafts.length} post(s) to Rehab updates?`, { ok: 'Publish all' })) return;
                try {
                    for (const d of drafts.slice()) { await publishDraft(d); drafts.shift(); }
                    draw(); ok('Published');
                } catch (err) { draw(); fail(err); }
                return;
            }
            const card = e.target.closest('[data-i]');
            if (!card) return;
            const i = Number(card.dataset.i);
            const d = drafts[i];
            if (!d) return;
            if (e.target.closest('[data-drop]')) { drafts.splice(i, 1); draw(); return; }
            if (e.target.closest('[data-newimg]')) {
                const btn = e.target.closest('[data-newimg]');
                RV.busy(btn, true, 'Making…');
                try {
                    const r = await makeAiImage(d);
                    d.img = r.img; d.imgCredit = r.imgCredit; d.content = withCoverNote(d.content, true);
                    draw(); ok('New AI cover ready');
                } catch (err) { RV.busy(btn, false); fail(err); }
                return;
            }
            if (e.target.closest('[data-pub]')) {
                const btn = e.target.closest('[data-pub]');
                RV.busy(btn, true, 'Publishing…');
                try { await publishDraft(d); drafts.splice(i, 1); draw(); ok('Published'); } catch (err) { RV.busy(btn, false); fail(err); }
                return;
            }
            if (e.target.closest('[data-view]')) {
                editor({
                    title: 'Review draft',
                    fields: NEWS_FIELDS,
                    data: { ...d, author: 'RehabVerve Team', published: true },
                    extra: `<div class="card card-pad mt-2"><strong>Preview</strong><div class="prose mt-1">${RV.richText(d.content)}</div></div>`,
                    onSave: async values => {
                        await publishDraft(d, { ...values, timestamp: values.timestamp || Date.now() });
                        drafts.splice(i, 1); draw();
                    }
                });
            }
        });
    };

    VIEWS.announcements = contentView({
        node: 'announcements', title: 'Announcements', singular: 'announcement',
        intro: 'A bar across the top of every page. The highest-priority live announcement is shown; visitors can dismiss it.',
        head: ['Text', 'Type', 'Window', 'Live'],
        columns: a => [esc(a.text), esc(a.type || 'info'), esc([RV.dateTime(a.startAt), RV.dateTime(a.endAt)].filter(Boolean).join(' → ') || 'Always'), a.active === false ? '<span class="badge">off</span>' : '<span class="badge badge-success">on</span>'],
        fields: [
            { k: 'text', label: 'Message', required: true, full: true },
            { k: 'link', label: 'Link (optional)', type: 'url', placeholder: '#/teletherapy or https://…' },
            { k: 'linkText', label: 'Link text', placeholder: 'Learn more' },
            { k: 'type', label: 'Style', type: 'select', options: ['info', 'success', 'warning'], def: 'info' },
            { k: 'priority', label: 'Priority (higher shows first)', type: 'number', def: 0 },
            { k: 'startAt', label: 'Show from', type: 'datetime' },
            { k: 'endAt', label: 'Show until', type: 'datetime' },
            { k: 'active', label: 'Active', type: 'checkbox', def: true }
        ]
    });

    VIEWS.spotlight = contentView({
        node: 'slider', title: 'Spotlight slides', singular: 'slide',
        intro: 'Large slides on the home page.',
        head: ['', 'Title', 'Link', 'Order', 'Live'],
        sort: (a, b) => (Number(a.pos) || 0) - (Number(b.pos) || 0),
        columns: s => [`<img class="thumb" src="${esc(RV.img(s.imageUrl || s.image, 'assets/img/center.jpg'))}" alt="">`, esc(s.title || ''), esc(s.link || ''), esc(s.pos == null ? '' : s.pos), s.active === false ? '<span class="badge">off</span>' : '<span class="badge badge-success">on</span>'],
        fields: [
            { k: 'imageUrl', label: 'Image (wide, about 2100×800)', type: 'image', required: true, full: true },
            { k: 'title', label: 'Title' },
            { k: 'link', label: 'Link', type: 'url' },
            { k: 'description', label: 'Caption', full: true },
            { k: 'pos', label: 'Order', type: 'number' },
            { k: 'active', label: 'Active', type: 'checkbox', def: true }
        ]
    });

    VIEWS.ads = async () => {
        const stats = await get('adStats').catch(() => ({})) || {};
        return contentView({
            node: 'ads', title: 'Ads (sponsored notices)', singular: 'ad',
            intro: 'House ads shown in marked slots on the home page, directories, profiles, articles and classes. No third-party ad networks.',
            head: ['', 'Ad', 'Placement', 'Window', 'Clicks', 'Live'],
            columns: a => [a.img ? `<img class="thumb" src="${esc(RV.img(a.img, ''))}" alt="">` : '', `<strong>${esc(a.title)}</strong><br><small class="muted">${esc(a.advertiser || '')}</small>`, esc(a.placement || 'all'),
                esc([RV.date(a.startAt), RV.date(a.endAt)].filter(Boolean).join(' → ') || 'Always'), String((stats[a.id] && stats[a.id].clicks) || 0), a.active === false ? '<span class="badge">off</span>' : '<span class="badge badge-success">on</span>'],
            fields: [
                { k: 'title', label: 'Headline', required: true, full: true },
                { k: 'body', label: 'Text', type: 'textarea', rows: 2, full: true },
                { k: 'advertiser', label: 'Advertiser' },
                { k: 'link', label: 'Link', type: 'url' },
                { k: 'placement', label: 'Where', type: 'select', options: ['all', 'home', 'directory', 'profile', 'article', 'classes'], def: 'all' },
                { k: 'img', label: 'Image', type: 'image' },
                { k: 'startAt', label: 'Start', type: 'datetime' },
                { k: 'endAt', label: 'End', type: 'datetime' },
                { k: 'active', label: 'Active', type: 'checkbox', def: true }
            ]
        })();
    };

    /* ---------- site settings ---------- */
    VIEWS.settings = async () => {
        const cfg = { ...D.DEFAULT_CONFIG, ...((await get('siteConfig')) || {}) };
        const plans = Array.isArray(cfg.plans) && cfg.plans.length ? cfg.plans : D.DEFAULT_CONFIG.plans;
        const planHTML = (p, i) => `
            <fieldset class="card card-pad mt-2" data-plan="${i}" style="border:1px solid var(--border)">
                <div class="row-between"><strong>Plan ${i + 1}</strong><button type="button" class="btn btn-sm btn-ghost" data-remove-plan>Remove</button></div>
                <div class="form-grid mt-1">
                    <label class="field"><span>Name</span><input name="p-name" value="${esc(p.name || '')}"></label>
                    <label class="field"><span>Price</span><input name="p-price" type="number" min="0" value="${esc(p.price || '')}"></label>
                    <label class="field"><span>Currency</span><select name="p-currency">${RV.optionList(Object.keys(D.CURRENCIES), p.currency || 'NGN')}</select></label>
                    <label class="field"><span>Per</span><select name="p-unit">${RV.optionList(Object.keys(D.PRICE_UNITS), p.unit || 'session')}</select></label>
                    <label class="field full"><span>Note</span><input name="p-note" value="${esc(p.note || '')}"></label>
                    <label class="field full"><span>Features (one per line)</span><textarea name="p-features" rows="3">${esc((p.features || []).join('\n'))}</textarea></label>
                    <label class="check"><input type="checkbox" name="p-featured" ${p.featured ? 'checked' : ''}> Highlight as best value</label>
                </div>
            </fieldset>`;
        main.innerHTML = `
            <h2>Site settings</h2>
            <form class="card card-pad" id="cfg" novalidate>
                <h3>Contact</h3>
                <div class="form-grid">
                    <label class="field"><span>WhatsApp number (with country code)</span><input name="whatsapp" value="${esc(cfg.whatsapp || '')}"></label>
                    <label class="field"><span>Phone (as displayed)</span><input name="phone" value="${esc(cfg.phone || '')}"></label>
                    <label class="field"><span>Email</span><input name="email" type="email" value="${esc(cfg.email || '')}"></label>
                    <label class="field"><span>Address</span><input name="address" value="${esc(cfg.address || '')}"></label>
                    ${['facebook', 'instagram', 'x', 'linkedin'].map(k => `<label class="field"><span>${k === 'x' ? 'X / Twitter' : k[0].toUpperCase() + k.slice(1)} link</span><input name="s-${k}" value="${esc((cfg.social || {})[k] || '')}" placeholder="https://…"></label>`).join('')}
                </div>
                <h3 class="mt-3">Teletherapy plans</h3>
                <div id="plans">${plans.map(planHTML).join('')}</div>
                <button type="button" class="btn btn-sm mt-2" id="add-plan"><i class='bx bx-plus'></i> Add plan</button>
                <div class="form-actions"><button class="btn btn-primary" type="submit">Save settings</button></div>
            </form>`;
        const form = $('#cfg');
        $('#add-plan').onclick = () => $('#plans').insertAdjacentHTML('beforeend', planHTML({}, $$('#plans [data-plan]').length));
        $('#plans').addEventListener('click', e => { if (e.target.closest('[data-remove-plan]')) e.target.closest('[data-plan]').remove(); });
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const v = RV.formValues(form);
            const social = {};
            for (const k of ['facebook', 'instagram', 'x', 'linkedin']) {
                const u = (form.elements['s-' + k].value || '').trim();
                if (u && !/^https:\/\//i.test(u)) { RV.toast('Social links must start with https://', 'error'); return; }
                social[k] = u;
            }
            const newPlans = $$('#plans [data-plan]').map((fs, i) => {
                const q = n => fs.querySelector(`[name="${n}"]`);
                return { id: 'plan' + (i + 1), name: q('p-name').value.trim(), price: Number(q('p-price').value) || 0, currency: q('p-currency').value, unit: q('p-unit').value,
                    note: q('p-note').value.trim(), features: q('p-features').value.split('\n').map(x => x.trim()).filter(Boolean), featured: q('p-featured').checked };
            }).filter(p => p.name);
            try {
                await db.ref('siteConfig').set({ whatsapp: RV.digits(v.whatsapp), phone: v.phone, email: v.email, address: v.address, social, plans: newPlans, updatedAt: fb.TIMESTAMP });
                try { sessionStorage.removeItem('rv-config'); } catch (err) { /* ignore */ }
                ok('Settings saved');
            } catch (err) { fail(err); }
        });
    };

    /* ---------- maintenance ---------- */
    VIEWS.maintenance = async () => {
        const [apps, visits, pros, centers] = await Promise.all([get('applications'), get('visits').catch(() => null), list('professionals'), list('centers')]);
        const withPw = Object.entries(apps || {}).filter(([, a]) => a && Object.keys(a).some(k => /password/i.test(k)));
        const visitCount = visits ? Object.keys(visits).length : 0;
        const unverified = pros.filter(p => p.verified === undefined).length + centers.filter(c => c.verified === undefined).length;
        const card = (title, text, btn, attr, danger) => `<div class="card card-pad row-between"><div style="max-width:620px"><h3 class="mb-0">${title}</h3><p class="muted mb-0">${text}</p></div><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" ${attr}>${btn}</button></div>`;
        main.innerHTML = `
            <h2>Maintenance</h2>
            <p class="muted">One-time clean-up tasks after the security upgrade.</p>
            ${card('Remove stored passwords', `The old registration form saved passwords inside applications. <strong>${withPw.length}</strong> application(s) still contain one. Remove them, then ask those people to reset their passwords.`, 'Remove passwords', 'data-task="pw"' + (withPw.length ? '' : ' disabled'), true)}
            ${card('Delete old visit logs', `The old tracker stored visitors’ email addresses on every page view (<strong>${visitCount}</strong> records). Page views are now counted anonymously.`, 'Delete visit logs', 'data-task="visits"' + (visitCount ? '' : ' disabled'), true)}
            ${card('Delete the old AI key record', 'The old key at <code>tokens/openAI</code> was readable by anyone. Revoke it with that provider, then delete the record. Your DeepSeek key at <code>tokens/deepseek</code> is not touched.', 'Delete old key', 'data-task="tokens"', true)}
            ${card('Verify existing listings', `<strong>${unverified}</strong> listing(s) were published before verification badges existed. Mark them all verified only if you reviewed them when you added them; otherwise verify them one by one.`, 'Mark all verified', 'data-task="verify"' + (unverified ? '' : ' disabled'))}
            ${card('Refresh my admin access', 'If image uploads say you do not have permission, refresh your sign-in so it includes admin rights.', 'Refresh', 'data-task="claim"')}`;
        main.addEventListener('click', async e => {
            const b = e.target.closest('[data-task]');
            if (!b) return;
            const task = b.dataset.task;
            try {
                if (task === 'pw' && await RV.confirm(`Remove passwords from ${withPw.length} application(s)?`, { ok: 'Remove', danger: true })) {
                    const updates = {};
                    withPw.forEach(([k, a]) => Object.keys(a).filter(x => /password/i.test(x)).forEach(x => { updates[`applications/${k}/${x}`] = null; }));
                    await db.ref().update(updates);
                    ok('Passwords removed');
                } else if (task === 'visits' && await RV.confirm('Delete all old visit logs?', { ok: 'Delete', danger: true })) {
                    await db.ref('visits').remove(); ok('Visit logs deleted');
                } else if (task === 'tokens' && await RV.confirm('Have you revoked the old key? Delete tokens/openAI? (tokens/deepseek stays.)', { ok: 'Delete', danger: true })) {
                    await db.ref('tokens/openAI').remove(); ok('Old key record deleted');
                } else if (task === 'verify' && await RV.confirm(`Mark ${unverified} existing listing(s) as verified?`, { ok: 'Verify all' })) {
                    const updates = {};
                    pros.filter(p => p.verified === undefined).forEach(p => { updates[`professionals/${p.id}/verified`] = true; });
                    centers.filter(c => c.verified === undefined).forEach(c => { updates[`centers/${c.id}/verified`] = true; });
                    await db.ref().update(updates); ok('Listings verified');
                } else if (task === 'claim') {
                    const t = await fb.auth.currentUser.getIdTokenResult(true);
                    RV.toast(t.claims.admin ? 'Admin access is active for uploads.' : 'Not active yet — make sure the syncAdminClaim function is deployed, then try again.', t.claims.admin ? 'success' : 'error', 6000);
                    return;
                } else return;
                reload();
            } catch (err) { fail(err); }
        });
    };

    RV.onAuth(gateCheck);
})();
