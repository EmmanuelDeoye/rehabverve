// home.js — home page: care finder, spotlight, featured and mobile professionals, classes, centers, news.
(function () {
    'use strict';
    const { $, esc, data: D, cards } = RV;

    $('#stat-disc').textContent = D.CATEGORIES.length;
    $('#disciplines').innerHTML = D.CATEGORIES.map(c => `
        <a class="vv-chip" href="#/professionals?category=${c.value}"><i class='bx ${c.icon}'></i>${esc(c.short.replace(/ & .*/, ''))}</a>`).join('');

    /* ---------- Find your care: what do you need → how would you like care ---------- */
    // "online" for the first three opens the teletherapy booking (mental health is what we offer online);
    // for the rest it opens the directory filtered to professionals who work online.
    // Occupational therapy first: most of the network, and what most families need (daily life, children).
    const NEEDS = {
        daily:     { cat: 'occupational-therapy', one: 'occupational therapist',     many: 'occupational therapists' },
        child:     { cat: 'occupational-therapy', one: 'occupational therapist',     many: 'occupational therapists',       q: 'child' },
        speech:    { cat: 'speech-therapy',       one: 'speech therapist',           many: 'speech therapists' },
        mental:    { cat: 'psychology',           one: 'psychologist or counsellor', many: 'psychologists and counsellors', tele: 'mental', centerType: 'Rehabilitation Center' },
        substance: { cat: 'psychology',           one: 'counsellor',                 many: 'counsellors',                   tele: 'substance', centerType: 'Rehabilitation Center' },
        behaviour: { cat: 'behaviour-therapy',    one: 'behaviour therapist',        many: 'behaviour therapists',          tele: 'behaviour' },
        movement:  { cat: 'physiotherapy',        one: 'physiotherapist',            many: 'physiotherapists' }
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
            hint.textContent = n ? `${n} ${n === 1 ? need.one : need.many} on RehabVerve.`
                : n === 0 ? `No ${need.many} listed yet — we’ll recommend one for you.` : `Find a verified ${need.one}.`;
            go.firstChild.textContent = 'Show me specialists ';
        }
    }
    finder.addEventListener('change', finderHint);
    finder.addEventListener('submit', e => {
        e.preventDefault();
        const key = pick('need'), need = NEEDS[key], how = pick('how');
        if (how === 'center') RV.go('#/centers' + (need.centerType ? `?type=${encodeURIComponent(need.centerType)}` : ''));
        else if (how === 'online') RV.go(need.tele ? `#/teletherapy/book?service=${need.tele}` : `#/professionals?category=${need.cat}&mode=tele`);
        else RV.go(`#/professionals?category=${need.cat}${need.q ? `&q=${encodeURIComponent(need.q)}` : ''}`);
    });
    finderHint();

    ['#featured', '#mobile'].forEach(id => { $(id).innerHTML = RV.skeletons(4, 'profile'); });
    $('#centers').innerHTML = RV.skeletons(4);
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
        $('#stat-pros').textContent = pros.length;
        $('#stat-centers').textContent = centers.length;
        const open = classes.filter(c => c.status === 'open');

        // Featured first, then verified, then the admin's order
        const featured = pros.slice().sort((a, b) => (b.featured === true) - (a.featured === true) || (b.verified === true) - (a.verified === true) || byPos(a, b)).slice(0, 10);
        $('#featured').innerHTML = featured.length ? featured.map(p => cards.pro(p)).join('') : RV.empty('Professionals will appear here soon.');

        const mobilePros = pros.filter(p => p.serviceModes && p.serviceModes.home).sort(byPos);
        const mobileCenters = centers.filter(c => (c.serviceModes && c.serviceModes.home) || /mobile|home/i.test(c.centerType || ''));
        const mobile = mobilePros.slice(0, 8).map(p => cards.pro(p)).concat(mobileCenters.slice(0, 4).map(c => cards.center(c)));
        if (mobile.length) $('#mobile').innerHTML = mobile.join('');
        else $('#mobile-section').hidden = true;

        $('#centers').innerHTML = centers.length ? centers.sort(byPos).slice(0, 8).map(cards.center).join('') : RV.empty('Centers will appear here soon.', 'bx-buildings');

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

    // Spotlight slider (admin-managed slides)
    get('slider').then(slides => {
        slides = slides.filter(s => s.active !== false && RV.img(s.imageUrl || s.image, '')).sort(byPos);
        if (!slides.length) return;
        const track = $('#slider-container'), dotsHost = $('#hero-slider .slider-dots');
        track.innerHTML = slides.map(s => {
            const link = RV.safeUrl(s.link);
            return `<${link ? 'a' : 'div'} class="slide"${link ? ` href="${esc(link)}"` : ''}>
                <img src="${esc(RV.img(s.imageUrl || s.image))}" alt="${esc(s.title || '')}" loading="lazy">
                ${s.title ? `<div class="slide-content"><h2>${esc(s.title)}</h2>${s.description ? `<p>${esc(s.description)}</p>` : ''}</div>` : ''}
            </${link ? 'a' : 'div'}>`;
        }).join('');
        dotsHost.innerHTML = slides.map((_, i) => `<span class="slider-dot${i ? '' : ' active'}" data-i="${i}"></span>`).join('');
        $('#spotlight-section').hidden = false;
        let at = 0;
        const show = i => {
            at = (i + slides.length) % slides.length;
            track.style.transform = `translateX(-${at * 100}%)`;
            dotsHost.querySelectorAll('.slider-dot').forEach((d, k) => d.classList.toggle('active', k === at));
        };
        $('#hero-slider .slider-prev').addEventListener('click', () => show(at - 1));
        $('#hero-slider .slider-next').addEventListener('click', () => show(at + 1));
        dotsHost.addEventListener('click', e => { const d = e.target.closest('[data-i]'); if (d) show(Number(d.dataset.i)); });
        if (slides.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            let paused = false;
            const box = $('#hero-slider');
            box.addEventListener('pointerenter', () => { paused = true; });
            box.addEventListener('pointerleave', () => { paused = false; });
            setInterval(() => { if (!paused && !document.hidden) show(at + 1); }, 6000);
        }
    });

    // Signed-in professionals don't need the "join" pitch
    RV.onAuth(s => { $('#join-section').hidden = !!(s.profile && /practitioner|center|tutor/.test(s.profile.role || '')); });
})();
