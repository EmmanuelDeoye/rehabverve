// tele.js — online therapy page: audience tabs, services, plans and booking.
// The online service is focused on mental health, behaviour and substance use.
(function () {
    'use strict';
    const { $, $$, esc, data: D } = RV;

    const AUDIENCES = {
        individual: {
            title: 'Support that fits your life',
            list: ['Depression, anxiety, stress and burnout', 'Trauma, grief and big life changes', 'Alcohol, drug or pill use you want to change', 'Sleep, worry and low motivation', 'ADHD and focus in adults'],
            cta: 'Book for myself', audience: 'Myself'
        },
        loved: {
            title: 'Help for someone you care about',
            list: ['Worried about their drinking or drug use', 'Living with someone who is depressed or anxious', 'Learning how to talk to them without conflict', 'Setting healthy limits while looking after yourself'],
            cta: 'Book for a loved one', audience: 'A family member'
        },
        child: {
            title: 'Helping children and teens',
            list: ['ADHD, autism and learning stress', 'Anger, defiance and school refusal', 'Anxiety, low mood and confidence', 'Parent coaching to continue support at home'],
            cta: 'Book for my child', audience: 'My child'
        },
        couple: {
            title: 'Grow closer, together',
            list: ['Communication and conflict', 'Rebuilding trust', 'When one partner struggles with drinking or drug use', 'Stress, grief and caring for each other'],
            cta: 'Book for us', audience: 'Couple'
        }
    };

    // Names must match the list in booking.js
    const SERVICES = [
        ['bx-chat', 'Instant consultation (15 min)', 'A quick call to understand what you need and point you to the right therapist.'],
        ['bx-heart-circle', 'Mental health counselling', 'Support for depression, anxiety, stress, mood and adjustment.'],
        ['bx-leaf', 'Substance use counselling', 'Alcohol, drugs and pills: change plans, coping skills and relapse prevention.'],
        ['bx-shield-quarter', 'Trauma & PTSD therapy', 'Safe, paced therapy after frightening or painful experiences.'],
        ['bx-brain', 'Behaviour therapy', 'Structured behaviour support for children, teens and adults.'],
        ['bx-bulb', 'ADHD & autism support', 'Focus, routines and social skills, with parent and family coaching.'],
        ['bx-group', 'Family & couples therapy', 'Strengthen relationships and support a loved one through recovery.'],
        ['bx-sun', 'Grief & life transitions', 'Support through loss, separation, illness and change.']
    ];
    // Links from the home page: #/teletherapy/book?service=substance
    const DEEP = { mental: 'Mental health counselling', substance: 'Substance use counselling', behaviour: 'Behaviour therapy' };

    const AUD_ICONS = { individual: 'bx-user', loved: 'bx-donate-heart', child: 'bx-child', couple: 'bx-heart' };
    let audience = 'individual';
    const moveInk = () => {
        const ink = $('.th-tab-ink'), tab = $('#aud-tabs .th-tab.is-active');
        if (!ink || !tab || !tab.offsetWidth) return;
        ink.style.width = `${tab.offsetWidth}px`;
        ink.style.transform = `translateX(${tab.offsetLeft - 5}px)`;
    };
    function renderAudience() {
        const a = AUDIENCES[audience];
        $$('#aud-tabs [role=tab]').forEach(t => {
            const on = t.dataset.aud === audience;
            t.setAttribute('aria-selected', String(on));
            t.classList.toggle('is-active', on);
        });
        $('#aud-panel').innerHTML = `
            <div class="th-aud-copy th-aud-fade">
                <h3>${esc(a.title)}</h3>
                <ul class="th-aud-list">${a.list.map(x => `<li><i class='bx bx-check-circle'></i>${esc(x)}</li>`).join('')}</ul>
                <button type="button" class="vv-btn vv-btn--primary" data-book data-audience="${esc(a.audience)}"><i class='bx bx-calendar-plus'></i> <span>${esc(a.cta)}</span></button>
            </div>
            <div class="th-aud-visual" aria-hidden="true">
                <div class="th-aud-orb"><i class='bx ${AUD_ICONS[audience]}'></i></div>
                <span class="ring r1"></span><span class="ring r2"></span><span class="ring r3"></span>
            </div>`;
        moveInk();
    }
    $('#aud-tabs').addEventListener('click', e => {
        const t = e.target.closest('[data-aud]');
        if (t) { audience = t.dataset.aud; renderAudience(); }
    });
    renderAudience();
    window.addEventListener('resize', moveInk);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveInk);
    setTimeout(moveInk, 120);

    // Tap a service to book it
    $('#services').innerHTML = SERVICES.map(([icon, name, text]) => `
        <article class="th-service vv-card">
            <span class="th-service-icon"><i class='bx ${icon}'></i></span>
            ${name.includes('15 min') ? '<span class="th-pill">15 min</span>' : ''}
            <h3>${esc(name.replace(' (15 min)', ''))}</h3>
            <p>${esc(text)}</p>
            <button type="button" class="th-service-cta" data-book data-service="${esc(name)}">Book this <i class='bx bx-right-arrow-alt'></i></button>
        </article>`).join('');

    RV.config().then(cfg => {
        $('#plans').innerHTML = cfg.plans.map(p => `
            <article class="th-plan vv-card${p.featured ? ' th-plan--hot' : ''}">
                ${p.featured ? '<span class="th-plan-badge">Best value</span>' : ''}
                <h3>${esc(p.name)}</h3>
                <div class="th-price"><span class="amt">${esc(RV.money(p.price, p.currency || 'NGN'))}</span><span class="per">/ ${esc(D.PRICE_UNITS[p.unit] || p.unit || 'session')}</span></div>
                ${p.note ? `<p class="th-save">${esc(p.note)}</p>` : ''}
                <ul>${(p.features || []).map(f => `<li><i class='bx bx-check'></i>${esc(f)}</li>`).join('')}</ul>
                <button type="button" class="vv-btn ${p.featured ? 'vv-btn--primary ' : ''}vv-btn--block" data-book data-plan="${esc(p.name)}">Choose ${esc(p.name)}</button>
            </article>`).join('');
        $('#wa-cta').href = RV.waLink(cfg.whatsapp, 'Hello RehabVerve! I have a question about online therapy.');
        $('#wa-hero').href = RV.waLink(cfg.whatsapp, "Hello RehabVerve! I'd like to speak with a specialist about online therapy.");
    });

    document.addEventListener('click', e => {
        const b = e.target.closest('[data-book]');
        if (!b) return;
        RV.book({ mode: 'tele', service: b.dataset.service, plan: b.dataset.plan, audience: b.dataset.audience });
    });
    if (RV.route.sub === 'book') RV.book({ mode: 'tele', service: DEEP[RV.params.get('service')] });
})();
