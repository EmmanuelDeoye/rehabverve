// cards.js — card templates shared by the home page, directories and profiles.
// Every value from the database goes through RV.esc / RV.safeUrl.
(function () {
    'use strict';
    const RV = window.RV;
    const D = RV.data;
    const esc = RV.esc;

    const isLive = item => item && item.status !== 'suspended';
    RV.isLive = isLive;

    function modeBadges(modes, labels) {
        return Object.keys(labels).filter(k => modes && modes[k])
            .map(k => `<span class="badge badge-primary"><i class='bx ${D.MODE_ICONS[k]}'></i>${esc(labels[k])}</span>`).join('');
    }
    RV.modeBadges = modeBadges;
    // Icon-only version for cards; the label is kept for screen readers and as a tooltip
    function modeIcons(modes, labels) {
        return Object.keys(labels).filter(k => modes && modes[k])
            .map(k => `<span class="mode-ico" title="${esc(labels[k])}"><i class='bx ${D.MODE_ICONS[k]}' aria-hidden="true"></i><span class="sr-only">${esc(labels[k])}</span></span>`).join('');
    }
    RV.modeIcons = modeIcons;

    const shortPlace = p => [p && p.city, p && p.state].filter(Boolean).join(', ') || RV.place(p);
    const ratingChip = p => {
        const r = Number(p.rating);
        return r ? `<span class="rate"><i class='bx bxs-star'></i>${r.toFixed(1)}</span>` : '';
    };
    const unitOf = p => (D.PRICE_UNITS[p.priceUnit] ? `<small>/${esc(D.PRICE_UNITS[p.priceUnit])}</small>` : '');
    // "₦10,000 – ₦25,000" without the unit, which the card shows smaller
    const priceOnly = p => {
        const cur = p.currency || 'NGN';
        const lo = RV.money(p.priceMin, cur), hi = RV.money(p.priceMax, cur);
        if (lo && hi && Number(p.priceMax) > Number(p.priceMin)) return `${lo} – ${hi}`;
        return lo ? `From ${lo}` : hi ? `Up to ${hi}` : '';
    };

    function pro(p, opts = {}) {
        const cat = D.listingCategory(p);
        const href = `#/profile?id=${encodeURIComponent(p.id)}`;
        const price = priceOnly(p);
        const place = shortPlace(p);
        const why = (opts.why || []).map(w => `<span class="badge badge-success"><i class='bx bx-check'></i>${esc(w)}</span>`).join('');
        const wa = RV.waLink(p.phone, `Hello ${p.name || ''}, I found you on RehabVerve.`);
        const bio = String(p.bio || '').replace(/\s+/g, ' ').slice(0, 140);
        return `
        <article class="pf-card" data-href="${href}" tabindex="0" role="link" aria-label="View ${esc(p.name || 'professional')}'s profile">
            <div class="pc-cover"></div>
            <div class="pc-avatar">
                <img src="${esc(RV.img(p.img || p.ing))}" alt="" loading="lazy" onerror="this.src='assets/img/profile.png'">
                ${p.verified === true ? `<span class="pc-verified" title="Verified by RehabVerve"><i class='bx bxs-badge-check'></i></span>` : ''}
            </div>
            <h3 class="pc-name">${esc(p.name || 'RehabVerve professional')}</h3>
            <p class="pc-role">${esc(p.job || (cat && cat.label) || 'Rehabilitation professional')}</p>
            <p class="pc-bio">${esc(bio || (place ? `Based in ${place}.` : 'Licensed specialist on the RehabVerve network.'))}</p>
            <div class="pc-meta">${place ? `<span><i class='bx bx-map'></i>${esc(place)}</span>` : ''}${ratingChip(p)}<span class="modes">${modeIcons(p.serviceModes, D.PRO_MODES)}</span></div>
            ${why ? `<div class="match-why">${why}</div>` : ''}
            <div class="pc-price ${price ? '' : 'muted'}">${price ? `${esc(price)}${unitOf(p)}` : 'Fees on request'}</div>
            <div class="pc-actions">
                ${wa ? `<a class="pc-icon wa" href="${esc(wa)}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(p.name || '')}"><i class='bx bxl-whatsapp'></i></a>` : ''}
                <a class="pc-cta" href="${href}&book=1">Book <i class='bx bx-right-arrow-alt'></i></a>
            </div>
        </article>`;
    }

    function center(c) {
        const type = D.centerTypeOf(c.centerType || c.category);
        const href = `#/profile?id=${encodeURIComponent(c.id)}`;
        const price = priceOnly(c);
        const place = shortPlace(c) || c.address;
        const desc = String(c.description || '').replace(/\s+/g, ' ').slice(0, 160);
        return `
        <article class="center-card" data-href="${href}" tabindex="0" role="link" aria-label="View ${esc(c.centerName || 'center')}">
            <div class="cc-media">
                <img src="${esc(RV.img(c.img || c.ing, 'assets/img/center.jpg'))}" alt="" loading="lazy" onerror="this.src='assets/img/center.jpg'">
                <span class="cc-tag">${esc(c.centerType || type.value)}</span>
            </div>
            <div class="cc-body">
                <h3>${esc(c.centerName || 'Care center')}${c.verified === true ? ` <i class='bx bxs-badge-check verified' title="Verified by RehabVerve"></i>` : ''}</h3>
                ${place ? `<div class="cc-meta"><i class='bx bx-map'></i><span>${esc(String(place).slice(0, 60))}</span></div>` : ''}
                ${desc ? `<p>${esc(desc)}</p>` : `<p class="${price ? '' : 'muted'}">${price ? `${esc(price)}${unitOf(c)}` : 'Fees on request'}</p>`}
                <span class="cc-link">View center <i class='bx bx-right-arrow-alt'></i></span>
            </div>
        </article>`;
    }

    const postId = p => p.push || p.id;
    const readTime = p => `${Math.max(1, Math.round(String(p.content || p.description || '').split(/\s+/).length / 220))} min read`;
    function post(p) {
        const href = `#/article?id=${encodeURIComponent(postId(p))}`;
        return `
        <article class="blog-card" data-href="${href}" tabindex="0" role="link" aria-label="${esc(p.title || 'Article')}">
            <div class="cc-media">
                <img src="${esc(RV.img(p.img, 'assets/img/blog-placeholder.jpg'))}" alt="" loading="lazy" onerror="this.src='assets/img/blog-placeholder.jpg'">
                ${p.category ? `<span class="cc-tag">${esc(p.category)}</span>` : ''}
            </div>
            <div class="cc-body">
                <div class="cc-meta"><i class='bx bx-calendar'></i><span>${esc(RV.date(p.timestamp) || 'Recent')} · ${readTime(p)}</span></div>
                <h3>${esc(p.title || 'Untitled')}</h3>
                <p>${esc(String(p.description || '').slice(0, 160))}</p>
                <span class="cc-link">Read story <i class='bx bx-right-arrow-alt'></i></span>
            </div>
        </article>`;
    }

    function klass(c, opts = {}) {
        const href = `#/class?id=${encodeURIComponent(c.id)}`;
        const price = RV.money(c.price, c.currency || 'NGN');
        const status = c.status === 'open' ? 'Enrolling' : c.status === 'full' ? 'Full' : 'Closed';
        return `
        <article class="center-card" data-href="${href}" tabindex="0" role="link" aria-label="${esc(c.title || 'Class')}">
            <div class="cc-media">
                <img src="${esc(RV.img(c.img, 'assets/img/blog-placeholder.jpg'))}" alt="" loading="lazy" onerror="this.src='assets/img/blog-placeholder.jpg'">
                <span class="cc-tag">${esc(c.subject || status)}</span>
            </div>
            <div class="cc-body">
                <h3>${esc(c.title || 'Class')}</h3>
                <div class="cc-meta"><i class='bx bx-child'></i><span>${esc(c.ageGroup || 'All ages')}${c.schedule ? ' · ' + esc(c.schedule) : ''}</span></div>
                <p class="cc-price">${price ? `<b>${esc(price)}</b>${c.priceUnit ? `<small>/${esc(D.PRICE_UNITS[c.priceUnit] || c.priceUnit)}</small>` : ''}` : '<b>Free</b>'} · ${status}</p>
                ${opts.action || `<span class="cc-link">${c.status === 'open' ? 'Enrol' : 'View class'} <i class='bx bx-right-arrow-alt'></i></span>`}
            </div>
        </article>`;
    }

    RV.cards = { pro, center, post, klass, postId };

    // Whole-card clicks for cards marked with data-href (links inside still work normally)
    document.addEventListener('click', e => {
        const card = e.target.closest('[data-href]');
        if (!card || e.target.closest('a, button')) return;
        RV.go(card.dataset.href);
    });

    document.addEventListener('keydown', e => {
        const card = e.target.closest && e.target.closest('[data-href][role="link"]');
        if (card && e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); RV.go(card.dataset.href); }
    });

    RV.skeletons = (n = 4, kind = 'card') => Array.from({ length: n }, () => `<div class="${kind}-skel vv-skel"></div>`).join('');
    RV.empty = (text, icon = 'bx-search-alt') => `<p class="no-results" style="grid-column:1/-1"><i class='bx ${icon}'></i> ${text}</p>`;
})();
