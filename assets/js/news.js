// news.js — Rehab updates list: categories, search, featured story.
(function () {
    'use strict';
    const { $, esc, lower, cards } = RV;
    const fb = RV.fb;
    let all = [];
    let cat = RV.params.get('category') || 'All';

    function render() {
        const q = lower($('#q').value.trim());
        const list = all.filter(p => (cat === 'All' || lower(p.category) === lower(cat)) &&
            (!q || lower(p.title).includes(q) || lower(p.description).includes(q) || lower(p.content).includes(q)));
        const feature = cat === 'All' && !q && list.length > 2 ? list[0] : null;
        const host = $('#featured');
        host.hidden = !feature;
        if (feature) {
            host.dataset.href = `#/article?id=${encodeURIComponent(cards.postId(feature))}`;
            host.innerHTML = `
                <div class="bf-media"><img src="${esc(RV.img(feature.img, 'assets/img/blog-placeholder.jpg'))}" alt="" onerror="this.src='assets/img/blog-placeholder.jpg'"></div>
                <div class="bf-body">
                    <span class="vv-eyebrow">Latest story${feature.category ? ' · ' + esc(feature.category) : ''}</span>
                    <h2>${esc(feature.title || '')}</h2>
                    <p>${esc(String(feature.description || '').slice(0, 220))}</p>
                    <div class="cc-meta"><i class='bx bx-calendar'></i><span>${esc(RV.date(feature.timestamp))}</span></div>
                    <span class="vv-btn vv-btn--primary">Read the story <i class='bx bx-right-arrow-alt'></i></span>
                </div>`;
        }
        const rest = feature ? list.slice(1) : list;
        $('#count').innerHTML = `<b>${list.length}</b> ${list.length === 1 ? 'story' : 'stories'}`;
        $('#posts').innerHTML = rest.length ? rest.map(cards.post).join('') : (feature ? '' : RV.empty('No stories match that search yet.', 'bx-news'));
    }

    function renderCats() {
        const cats = ['All', ...new Set(all.map(p => String(p.category || '').trim()).filter(Boolean))];
        $('#cats').innerHTML = cats.map(c => `<button type="button" class="vv-chip${c === cat ? ' is-active' : ''}" aria-pressed="${c === cat}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    }

    $('#cats').hidden = false;
    $('#featured').addEventListener('click', () => RV.go($('#featured').dataset.href));
    $('#featured').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); RV.go(e.currentTarget.dataset.href); } });
    $('#cats').addEventListener('click', e => {
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        cat = b.dataset.cat;
        renderCats();
        render();
    });
    $('#q').addEventListener('input', RV.debounce(render, 160));

    $('#posts').innerHTML = RV.skeletons(3);
    if (!fb) return;
    fb.db.ref('blogPosts').once('value').then(snap => {
        all = RV.list(snap.val()).filter(p => p.published !== false).sort((a, b) => RV.ts(b.timestamp) - RV.ts(a.timestamp));
        renderCats();
        render();
    }).catch(() => { $('#posts').innerHTML = RV.empty('Updates could not be loaded. Please refresh.', 'bx-news'); });
})();
