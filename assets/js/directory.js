// directory.js — professionals and centers directories with "best match" ranking.
// Matching looks at the discipline, the areas a listing covers, how they work
// (clinic / home visits / online), the client's budget, verification and ratings.
(function () {
    'use strict';
    const { $, esc, lower, data: D, cards } = RV;
    const kind = RV.route.name === 'centers' ? 'centers' : 'pros';
    const form = $('#filters');
    const results = $('#results');
    const countEl = $('#count');
    const fields = Array.from(form.elements).filter(el => el.name);

    // ---------- fill selects ----------
    if (kind === 'pros') {
        form.category.insertAdjacentHTML('beforeend', RV.optionList(D.CATEGORIES.map(c => ({ value: c.value, label: c.label }))));
        form.country.insertAdjacentHTML('beforeend', RV.optionList(D.COUNTRIES));
        form.cur.innerHTML = RV.optionList(Object.keys(D.CURRENCIES).map(c => ({ value: c, label: `${D.CURRENCIES[c]} ${c}` })), 'NGN');
    } else {
        form.type.insertAdjacentHTML('beforeend', RV.optionList(D.CENTER_TYPES.map(t => t.value)));
    }

    // ---------- read the URL (old ?category=Physiotherapist links still work) ----------
    const p = RV.params;
    fields.forEach(el => {
        const v = p.get(el.name);
        if (v == null) return;
        if (el.type === 'checkbox') el.checked = v === '1';
        else if (el.type === 'radio') el.checked = el.value === v;
        else if (el.name === 'category') { const c = D.categoryOf(v); el.value = c ? c.value : ''; }
        else if (el.name === 'type') { el.value = v === 'All' ? '' : D.centerTypeOf(v).value; }
        else el.value = v;
    });
    // The "Filters" button shows how many of its filters are in use
    const more = $('#more-filters');
    const countBadge = $('#filter-count');
    function showFilterCount() {
        if (!more || !countBadge) return;
        const n = Array.from(more.querySelectorAll('[name]')).filter(el =>
            el.type === 'checkbox' ? el.checked : el.value && !(el.name === 'sort' && el.value === 'match') && el.name !== 'cur').length;
        countBadge.textContent = n;
        countBadge.hidden = !n;
    }

    function filters() {
        const f = RV.formValues(form);
        f.max = Number(f.max) || 0;
        return f;
    }

    function syncURL(f) {
        const query = new URLSearchParams();
        fields.forEach(el => {
            if (el.type === 'radio' && !el.checked) return;
            const v = el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value;
            if (v && !(el.name === 'sort' && v === 'match') && !(el.name === 'cur' && v === 'NGN')) query.set(el.name, v);
        });
        RV.setQuery(query);
        if (!f) return;
    }

    // ---------- matching ----------
    const tokens = s => lower(s).split(/[,;/]+|\s{2,}/).map(t => t.trim()).filter(Boolean);
    const contains = (hay, needle) => lower(hay).includes(lower(needle));

    // ---------- understanding the search box ----------
    // People type the way they talk: "OT for my child in Lagos", "speech therapist Abuja", "autism".
    // The words become: disciplines (a filter), places (ranked like the Location box) and other words (ranked).
    const STOP = new Set('a an the for my our his her their me i we you in at on near around close to of and or with who that can will please need needs want wants looking find search best good someone somebody professional professionals specialist specialists therapist therapists therapy therapies service services help care rehab rehabilitation centre center'.split(' '));
    const ALIAS = {
        ot: 'occupational-therapy', ots: 'occupational-therapy', occupational: 'occupational-therapy',
        slt: 'speech-therapy', salt: 'speech-therapy', slp: 'speech-therapy', speech: 'speech-therapy', language: 'speech-therapy',
        physio: 'physiotherapy', physios: 'physiotherapy', physiotherapist: 'physiotherapy', physiotherapy: 'physiotherapy',
        psychologist: 'psychology', psychology: 'psychology', counsellor: 'psychology', counselor: 'psychology', counselling: 'psychology', counseling: 'psychology',
        aba: 'behaviour-therapy', behaviour: 'behaviour-therapy', behavior: 'behaviour-therapy', behavioural: 'behaviour-therapy', behavioral: 'behaviour-therapy',
        nurse: 'nursing', nurses: 'nursing', audiologist: 'audiology', prosthetist: 'prosthetics-orthotics', orthotist: 'prosthetics-orthotics',
        prosthetics: 'prosthetics-orthotics', orthotics: 'prosthetics-orthotics', dietitian: 'dietetics', nutritionist: 'dietetics',
        tutor: 'special-education', tutors: 'special-education', pharmacist: 'pharmacy'
    };
    const CHILD = /^(child|children|kid|kids|baby|babies|toddler|toddlers|son|daughter|boy|girl|infant|paediatric|pediatric|teen|teenager)$/;
    const CHILD_HAY = /child|kid|paediatric|pediatric|infant|toddler|school|early years|ece\b|montessori|special needs/i;
    const CITIES = ['Lagos', 'Ikeja', 'Lekki', 'Yaba', 'Surulere', 'Ikorodu', 'Ajah', 'Victoria Island', 'Ogba', 'Abuja', 'Port Harcourt',
        'Ibadan', 'Benin City', 'Benin', 'Kano', 'Kaduna', 'Enugu', 'Jos', 'Ilorin', 'Abeokuta', 'Owerri', 'Uyo', 'Calabar', 'Warri',
        'Akure', 'Osogbo', 'Asaba', 'Onitsha', 'Accra', 'Kumasi', 'Nairobi', 'Mombasa', 'Kampala', 'Kigali', 'Johannesburg', 'Cape Town', 'Dar es Salaam'];
    let PLACES = null;   // every place word we know, longest first (built once the listings are loaded)
    function placeList(list) {
        const set = new Set();
        const add = v => String(v || '').split(/[,;/]+/).map(s => s.replace(/\(.*?\)/g, '').trim()).filter(s => s.length > 2).forEach(s => set.add(s.toLowerCase()));
        CITIES.forEach(add); (D.NIGERIA_STATES || []).forEach(add); (D.COUNTRIES || []).filter(c => c !== 'Other').forEach(add);
        (list || []).forEach(x => { const c = x.coverage || {}; [x.city, x.state, x.country, c.areas, c.states].forEach(add); });
        return Array.from(set).sort((a, b) => b.length - a.length);
    }
    // a word and its variants: therapy/therapist, autism/autistic, child/children
    const stem = w => w.length <= 4 ? w : w.slice(0, Math.max(4, w.length - 4));
    function readQuery(q) {
        let text = ` ${lower(q).replace(/[^\p{L}\p{N}\s'-]/gu, ' ').replace(/\s+/g, ' ')} `;
        const places = [];
        (PLACES || []).forEach(p => { if (text.includes(` ${p} `)) { places.push(p); text = text.replace(` ${p} `, ' '); } });
        const cats = new Set(), words = [];
        let child = false;
        text.split(' ').filter(Boolean).forEach(w => {
            if (ALIAS[w]) { cats.add(ALIAS[w]); return; }
            if (CHILD.test(w)) { child = true; return; }
            if (STOP.has(w) || w.length < 2) return;
            const c = D.categoryOf(w);
            if (c && w.length > 3) { cats.add(c.value); return; }
            words.push(w);
        });
        return { cats, places, words, child, empty: !cats.size && !places.length && !words.length && !child };
    }
    // A listing against the search box: null = leave it out, else { score, why }
    function matchQuery(x, q, hay, catOf) {
        if (!q || q.empty) return { score: 0, why: [] };
        let score = 0;
        const why = [];
        if (q.cats.size) {
            const c = catOf(x);
            if (!c || !q.cats.has(c.value)) return null;
            score += 10;
        }
        const text = lower(hay);
        const hits = q.words.filter(w => text.includes(stem(w)));
        if (q.words.length && !hits.length && !q.cats.size && !q.places.length) return null;
        score += hits.length * 6;
        if (q.child && CHILD_HAY.test(hay)) { score += 8; why.push('Works with children'); }
        if (q.places.length) {
            const found = q.places.map(p => coverageMatch(x, p)).find(Boolean);
            const c = x.coverage || {};
            const known = [x.city, x.state, x.location, x.address, c.areas, c.states].some(v => v && String(v).trim());
            const label = q.places[0].replace(/\b\w/g, ch => ch.toUpperCase());
            if (found === 'covers') { score += 40; why.push(`Covers ${label}`); }
            else if (found === 'based') { score += 30; why.push(`Based in ${label}`); }
            else if ((x.serviceModes || {}).tele) { score += 8; why.push('Available online'); }
            else if (!known) { score += 1; why.push('Location not listed'); }
            else return null;
        }
        return { score, why };
    }

    function coverageMatch(item, loc) {
        const c = item.coverage || {};
        const cover = [c.areas, c.states, c.countries].join(', ');
        if (cover && tokens(loc).some(t => contains(cover, t))) return 'covers';
        const place = [item.city, item.state, item.country, item.location, item.address].join(' ');
        if (tokens(loc).some(t => contains(place, t))) return 'based';
        return '';
    }

    function scorePro(x, f) {
        const why = [];
        let score = 0;
        if (f.category) {
            const cat = D.listingCategory(x);
            if (!cat || cat.value !== f.category) return null;
        }
        const modes = x.serviceModes || {};
        if (f.mode && !modes[f.mode]) return null;
        if (f.verified && x.verified !== true) return null;
        if (f.country && !contains([x.country, x.location, (x.coverage || {}).countries].join(' '), f.country) && !((x.coverage || {}).nationwide && modes.tele)) return null;
        if (f.q) {
            const hay = [x.name, x.job, x.category, x.bio, x.education, x.languages, x.city, x.state, (x.coverage || {}).areas].join(' ');
            const m = matchQuery(x, readQuery(f.q), hay, D.listingCategory);
            if (!m) return null;
            score += 5 + m.score;
            why.push(...m.why);
        }
        if (f.loc) {
            const m = coverageMatch(x, f.loc);
            if (m === 'covers') { score += 40; why.push(`Covers ${f.loc}`); }
            else if (m === 'based') { score += 30; why.push(`Based in ${f.loc}`); }
            else if (modes.tele && f.mode !== 'home' && f.mode !== 'clinic') { score += 8; why.push('Available online'); }
            else return null;
        }
        if (f.mode === 'home') why.push('Does home visits');
        if (f.max) {
            const sameCur = (x.currency || 'NGN') === f.cur;
            const min = Number(x.priceMin);
            if (sameCur && min > 0) {
                if (min > f.max) return null;
                score += 20;
                why.push('Within budget');
            }
        }
        if (x.verified === true) score += 15;
        if (x.featured === true) score += 5;
        if (Number(x.priceMin) || Number(x.priceMax)) score += 5;
        score += (Number(x.rating) || 0) * 3;
        score += completeness(x);
        return { item: x, score, why };
    }
    // complete listings (place, ways of working, photo, a real bio) come first among equals
    function completeness(x) {
        let n = 0;
        if (String(x.state || x.city || '').trim()) n += 3;
        if (Object.values(x.serviceModes || {}).some(Boolean)) n += 3;
        if (x.img || x.ing) n += 2;
        if (String(x.bio || x.description || '').trim().length >= 80) n += 2;
        return n;
    }

    function scoreCenter(x, f) {
        let score = 0;
        const why = [];
        if (f.type && D.centerTypeOf(x.centerType || x.category).value !== f.type) return null;
        const modes = x.serviceModes || {};
        const mobile = /mobile|home/i.test(x.centerType || '');
        if (f.mode === 'home' && !(modes.home || mobile)) return null;
        if (f.mode && f.mode !== 'home' && !modes[f.mode]) return null;
        if (f.q) {
            // centers have no single discipline: a discipline word only has to appear in what they offer
            const hay = [x.centerName, x.description, x.centerType, x.accreditations, x.services, x.city, x.state, (x.coverage || {}).areas].join(' ');
            const q = readQuery(f.q);
            const words = q.words.concat(Array.from(q.cats).map(v => (D.CATEGORIES.find(c => c.value === v) || {}).short || v).map(s => lower(s).split(' ')[0]));
            const m = matchQuery(x, { ...q, cats: new Set(), words, empty: q.empty }, hay, () => null);
            if (!m) return null;
            score += m.score;
            why.push(...m.why);
        }
        if (f.loc) {
            const m = coverageMatch(x, f.loc);
            if (m === 'covers') { score += 40; why.push(`Covers ${f.loc}`); }
            else if (m === 'based') { score += 30; why.push(`In ${f.loc}`); }
            else return null;
        }
        if (x.verified === true) score += 15;
        if (x.featured === true) score += 5;
        score += (Number(x.rating) || 0) * 3;
        score += completeness(x);
        return { item: x, score, why };
    }

    const byPos = (a, b) => (Number(a.item.pos) || 9999) - (Number(b.item.pos) || 9999);
    function sortResults(list, sort) {
        const price = r => Number(r.item.priceMin) || Number(r.item.priceMax) || Infinity;
        const exp = r => parseFloat(r.item.experience) || 0;
        const sorters = {
            match: (a, b) => b.score - a.score || byPos(a, b),
            price: (a, b) => price(a) - price(b) || b.score - a.score,
            rating: (a, b) => (Number(b.item.rating) || 0) - (Number(a.item.rating) || 0) || b.score - a.score,
            experience: (a, b) => exp(b) - exp(a) || b.score - a.score
        };
        return list.sort(sorters[sort] || sorters.match);
    }

    // ---------- render ----------
    let all = null;
    function render() {
        if (!all) return;
        const f = filters();
        syncURL(f);
        showFilterCount();
        const scored = all.map(x => (kind === 'pros' ? scorePro(x, f) : scoreCenter(x, f))).filter(Boolean);
        const list = sortResults(scored, f.sort);
        const noun = kind === 'pros' ? 'professional' : 'center';
        countEl.innerHTML = `<strong>${list.length}</strong> ${noun}${list.length === 1 ? '' : 's'}${f.loc ? ` for ${esc(f.loc)}` : ''}`;
        // nobody listed in the discipline someone searched for: say so, and offer a recommendation instead of a dead end
        const asked = kind === 'pros' && f.q ? Array.from(readQuery(f.q).cats).map(v => (D.CATEGORIES.find(c => c.value === v) || {}).label).filter(Boolean) : [];
        const recommend = ` <a href="#" data-recommend>Ask RehabVerve to recommend someone</a>.`;
        results.innerHTML = list.length
            ? list.map(r => (kind === 'pros' ? cards.pro(r.item, { why: r.why }) : cards.center(r.item))).join('')
            : RV.empty(kind === 'pros'
                ? (asked.length
                    ? `No ${esc(asked.join(' or '))}s are listed yet.${recommend}`
                    : `No one matches every filter yet. Try fewer words, a nearby area, or “Teletherapy” to see people who work online.${recommend}`)
                : 'No centers match these filters yet. Try a nearby area or another type.');
        const rec = results.querySelector('[data-recommend]');
        if (rec) RV.config().then(cfg => { rec.href = RV.waLink(cfg.whatsapp, `Hello RehabVerve! Please recommend ${asked.length ? `a ${asked[0].toLowerCase()}` : 'a rehab professional'}${f.q ? ` (I searched for "${f.q}")` : ''}.`); rec.target = '_blank'; rec.rel = 'noopener'; });
    }

    form.addEventListener('input', RV.debounce(render, 180));
    form.addEventListener('change', render);
    form.addEventListener('submit', e => { e.preventDefault(); render(); });
    $('#reset').addEventListener('click', () => {
        form.reset();
        if (form.cur) form.cur.value = 'NGN';
        render();
    });

    RV.config().then(cfg => {
        const wa = $('#ask-wa');
        if (wa) wa.href = RV.waLink(cfg.whatsapp, 'Hello RehabVerve! Please recommend a rehab professional for my needs.');
    });

    results.innerHTML = RV.skeletons(6, kind === 'pros' ? 'profile' : 'card');
    const fb = RV.fb;
    if (!fb) { results.innerHTML = RV.empty('We could not load the directory. Check your connection and refresh.'); return; }
    fb.db.ref(kind === 'pros' ? 'professionals' : 'centers').once('value').then(snap => {
        all = RV.list(snap.val()).filter(RV.isLive);
        PLACES = placeList(all);
        render();
    }).catch(err => {
        console.error(err);
        results.innerHTML = RV.empty('We could not load the directory right now. Please refresh to try again.');
        countEl.textContent = '';
    });
})();
