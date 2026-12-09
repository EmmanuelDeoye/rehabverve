// article.js — a single Rehab update, with a house ad mid-article and related posts.
(function () {
    'use strict';
    const { $, esc, cards } = RV;
    const fb = RV.fb;
    const host = $('#article');
    const id = RV.params.get('id');
    const notFound = () => {
        host.innerHTML = `<div class="no-results"><i class='bx bx-news'></i><h2>Story not found</h2><p>It may have been moved or removed.</p><a class="vv-btn vv-btn--primary" href="#/updates">Back to health news</a></div>`;
    };
    if (!id || !fb) { notFound(); return; }

    (async () => {
        let snap = await fb.db.ref('blogPosts/' + id).once('value').catch(() => null);
        if (!snap || !snap.exists()) {
            // Older links use the post's `push` field rather than its key
            const q = await fb.db.ref('blogPosts').orderByChild('push').equalTo(id).limitToFirst(1).once('value').catch(() => null);
            snap = q && q.exists() ? { val: () => Object.values(q.val())[0], key: Object.keys(q.val())[0] } : null;
        }
        const post = snap && snap.val();
        if (!post || post.published === false) { notFound(); return; }
        const key = snap.key;
        const words = String(post.content || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
        document.title = `${post.title || 'Rehab update'} — RehabVerve`;
        const meta = document.querySelector('meta[name="description"]');
        if (meta && post.description) meta.setAttribute('content', String(post.description).slice(0, 160));

        // The address page of this story (tools/seo): chat apps and search engines read its title and picture
        const url = RV.slug ? `${location.origin}/updates/${RV.slug.article(post.title, post.push || key)}/` : location.href;
        const share = [
            ['bxl-whatsapp', `https://wa.me/?text=${encodeURIComponent(`${post.title} ${url}`)}`, 'WhatsApp'],
            ['bxl-facebook', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, 'Facebook'],
            ['bxl-twitter', `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(post.title || '')}`, 'X'],
            ['bxl-linkedin', `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, 'LinkedIn']
        ];

        host.innerHTML = `
            <header class="article-hero">
                <img src="${esc(RV.img(post.img, 'assets/img/blog-placeholder.jpg'))}" alt="" class="blog-header-image" onerror="this.src='assets/img/blog-placeholder.jpg'">
                <div class="article-hero-body">
                    <a href="#/updates" class="article-back"><i class='bx bx-arrow-back'></i> Health news</a>
                    <h1 class="blog-title">${esc(post.title || 'Untitled')}</h1>
                    <div class="blog-meta">
                        <span class="blog-author"><i class='bx bx-user-circle'></i>${esc(post.author || 'RehabVerve Team')}</span>
                        <span class="blog-date"><i class='bx bx-calendar'></i>${esc(RV.date(post.timestamp) || 'Recent')}</span>
                        <span class="blog-read"><i class='bx bx-time-five'></i>${Math.max(1, Math.round(words / 220))} min read</span>
                        ${post.category ? `<span class="blog-category"><i class='bx bx-purchase-tag'></i>${esc(post.category)}</span>` : ''}
                    </div>
                </div>
            </header>
            <div class="blog-content"><div class="blog-text" id="content">${RV.richText(post.content || post.description || '')}</div></div>`;
        const names = { 'bxl-whatsapp': 'whatsapp', 'bxl-facebook': 'facebook', 'bxl-twitter': 'twitter', 'bxl-linkedin': 'linkedin' };
        $('#share').innerHTML = share.map(([icon, href, label]) => `<a class="social-share-btn ${names[icon]}" href="${esc(href)}" target="_blank" rel="noopener" aria-label="Share on ${label}"><i class='bx ${icon}'></i></a>`).join('')
            + `<button type="button" class="social-share-btn copy" id="copy" aria-label="Copy link"><i class='bx bx-link'></i></button>`;
        $('#share-bar').hidden = false;

        // Place a house ad after the third paragraph of longer articles
        const paras = host.querySelectorAll('#content > p');
        if (paras.length > 5) paras[2].insertAdjacentHTML('afterend', '<div class="ad-slot" data-ad-slot="article"></div>');
        RV.renderAds();

        $('#copy').addEventListener('click', () => navigator.clipboard.writeText(url).then(() => RV.toast('Link copied', 'success'), () => RV.toast(url)));

        const all = await fb.db.ref('blogPosts').once('value').then(s => RV.list(s.val())).catch(() => []);
        const related = all.filter(p => p.id !== key && p.published !== false && (!post.category || p.category === post.category))
            .sort((a, b) => RV.ts(b.timestamp) - RV.ts(a.timestamp)).slice(0, 3);
        if (related.length) {
            $('#related').innerHTML = related.map(p => `<a class="related-post-card" href="#/article?id=${encodeURIComponent(cards.postId(p))}">
                <img src="${esc(RV.img(p.img, 'assets/img/blog-placeholder.jpg'))}" alt="" loading="lazy" onerror="this.src='assets/img/blog-placeholder.jpg'">
                <div class="related-post-content"><h4 class="related-post-title">${esc(p.title || '')}</h4><p class="related-post-excerpt">${esc(String(p.description || '').slice(0, 120))}</p><span class="read-more-btn">Read more</span></div></a>`).join('');
            $('#related-wrap').hidden = false;
        }
    })().catch(err => { console.error(err); notFound(); });
})();
