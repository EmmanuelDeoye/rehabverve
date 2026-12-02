// home.js — home page: disciplines, spotlight, featured and mobile professionals, classes, centers, news.
(function () {
    'use strict';
    const { $, esc, data: D, cards } = RV;

    $('#home-category').insertAdjacentHTML('beforeend', RV.optionList(D.CATEGORIES.map(c => ({ value: c.value, label: c.label }))));
    $('#disciplines').innerHTML = D.CATEGORIES.map(c => `
        <a class="disc" href="#/professionals?category=${c.value}"><i class='bx ${c.icon}'></i><span>${esc(c.short.replace(/ & .*/, ''))}</span></a>`).join('');
    // Phones show the first eight; the rest open on request
    const more = $('#disc-more');
    more.hidden = D.CATEGORIES.length <= 8;
    more.addEventListener('click', () => { $('#disciplines').classList.add('open'); more.hidden = true; });

    /* ---------- Find your care: what do you need → how would you like care ---------- */
    // "online" for the first three opens the teletherapy booking (mental health is what we offer online);
    // for the rest it opens the directory filtered to professionals who work online.
    const NEEDS = {
        mental:    { cat: 'psychology',           one: 'psychologist or counsellor', many: 'psychologists and counsellors', tele: 'mental' },
        substance: { cat: 'psychology',           one: 'counsellor',                 many: 'counsellors',                   tele: 'substance', centerType: 'Rehabilitation Center' },
        behaviour: { cat: 'behaviour-therapy',    one: 'behaviour therapist',        many: 'behaviour therapists',          tele: 'behaviour' },
        movement:  { cat: 'physiotherapy',        one: 'physiotherapist',            many: 'physiotherapists' },
        speech:    { cat: 'speech-therapy',       one: 'speech therapist',           many: 'speech therapists' },
        child:     { cat: 'occupational-therapy', one: 'occupational therapist',     many: 'occupational therapists' }
    };
    const finder = $('#finder');
    let proCounts = null;
    const pick = name => { const el = finder.querySelector(`input[name="${name}"]:checked`); return el ? el.value : ''; };
    function finderHint() {
        const need = NEEDS[pick('need')], how = pick('how');
        const hint = $('#finder-hint'), go = $('#finder-go');
        if (how === 'online') {
            hint.textContent = need.tele ? `Private video sessions with a licensed ${need.one}.` : `${need.many[0].toUpperCase() + need.many.slice(1)} who work online.`;
            go.firstChild.textContent = need.tele ? 'Book an online session ' : 'Show online specialists ';
        } else if (how === 'center') {
            hint.textContent = 'Rehabilitation centers, clinics and mobile services.';
            go.firstChild.textContent = 'Browse centers ';
        } else {
            const n = proCounts ? (proCounts[need.cat] || 0) : null;
            hint.textContent = n ? `${n} ${n === 1 ? need.one : need.many} on RehabVerve.` : `Find a verified ${need.one}.`;
            go.firstChild.textContent = 'Show me specialists ';
        }
    }
    finder.addEventListener('change', finderHint);
    finder.addEventListener('submit', e => {
        e.preventDefault();
        const key = pick('need'), need = NEEDS[key], how = pick('how');
        if (how === 'center') RV.go('#/centers' + (need.centerType ? `?type=${encodeURIComponent(need.centerType)}` : ''));
        else if (how === 'online') RV.go(need.tele ? `#/teletherapy/book?service=${need.tele}` : `#/professionals?category=${need.cat}&mode=tele`);
        else RV.go(`#/professionals?category=${need.cat}`);
    });
    finderHint();

    ['#featured', '#mobile', '#centers'].forEach(id => { $(id).innerHTML = RV.skeletons(4); });
    $('#news').innerHTML = RV.skeletons(3);

    const byPos = (a, b) => (Number(a.pos) || 9999) - (Number(b.pos) || 9999);
    const fb = RV.fb;
    if (!fb) return;
    const get = path => fb.db.ref(path).once('value').then(s => RV.list(s.val())).catch(() => []);

    Promise.all([get('professionals'), get('centers'), get('classes')]).then(([pros, centers, classes]) => {
        pros = pros.filter(RV.isLive);
        proCounts = {};
        pros.forEach(p => { const c = D.listingCategory(p); if (c) proCounts[c.value] = (proCounts[c.value] || 0) + 1; });
        finderHint();
        centers = centers.filter(RV.isLive);
        const open = classes.filter(c => c.status === 'open');

        // Featured first, then verified, then the admin's order
        const featured = pros.slice().sort((a, b) => (b.featured === true) - (a.featured === true) || (b.verified === true) - (a.verified === true) || byPos(a, b)).slice(0, 10);
        $('#featured').innerHTML = featured.length ? featured.map(p => cards.pro(p)).join('') : `<div class="container">${RV.empty('Professionals will appear here soon.')}</div>`;

        const mobilePros = pros.filter(p => p.serviceModes && p.serviceModes.home).sort(byPos);
        const mobileCenters = centers.filter(c => (c.serviceModes && c.serviceModes.home) || /mobile|home/i.test(c.centerType || ''));
        const mobile = mobilePros.slice(0, 8).map(p => cards.pro(p)).concat(mobileCenters.slice(0, 4).map(c => cards.center(c)));
        if (mobile.length) $('#mobile').innerHTML = mobile.join('');
        else $('#mobile-section').hidden = true;

        $('#centers').innerHTML = centers.length ? centers.sort(byPos).slice(0, 8).map(cards.center).join('') : `<div class="container">${RV.empty('Centers will appear here soon.', 'bx-buildings')}</div>`;

        if (open.length) {
            $('#classes-section').hidden = false;
            $('#home-classes').innerHTML = open.sort((a, b) => RV.ts(b.createdAt) - RV.ts(a.createdAt)).slice(0, 3).map(c => cards.klass(c)).join('');
        }
    });

    get('blogPosts').then(posts => {
        posts = posts.filter(p => p.published !== false).sort((a, b) => RV.ts(b.timestamp) - RV.ts(a.timestamp)).slice(0, 3);
        if (posts.length) $('#news').innerHTML = posts.map(cards.post).join('');
        else $('#news-section').hidden = true;
    });

    // Spotlight carousel (admin-managed slides)
    get('slider').then(slides => {
        slides = slides.filter(s => s.active !== false && RV.img(s.imageUrl || s.image, '')).sort(byPos);
        if (!slides.length) return;
        const track = $('#spotlight');
        track.innerHTML = slides.map(s => {
            const link = RV.safeUrl(s.link);
            const tag = link ? 'a' : 'div';
            return `<${tag} class="slide"${link ? ` href="${esc(link)}"` : ''}>
                <img src="${esc(RV.img(s.imageUrl || s.image))}" alt="${esc(s.title || '')}" loading="lazy">
                ${s.title ? `<div class="slide-copy"><h3>${esc(s.title)}</h3>${s.description ? `<p>${esc(s.description)}</p>` : ''}</div>` : ''}
            </${tag}>`;
        }).join('');
        $('#spotlight-section').hidden = false;
        const go = dir => track.scrollBy({ left: dir * track.clientWidth, behavior: 'smooth' });
        document.querySelectorAll('.spotlight-nav button').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.dir))));
        if (slides.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            let paused = false;
            track.addEventListener('pointerenter', () => { paused = true; });
            track.addEventListener('pointerleave', () => { paused = false; });
            setInterval(() => {
                if (paused || document.hidden) return;
                const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
                if (atEnd) track.scrollTo({ left: 0, behavior: 'smooth' }); else go(1);
            }, 6000);
        }
    });

    // Signed-in professionals don't need the "join" pitch
    RV.onAuth(s => { $('#join-section').hidden = !!(s.profile && /practitioner|center|tutor/.test(s.profile.role || '')); });
})();
