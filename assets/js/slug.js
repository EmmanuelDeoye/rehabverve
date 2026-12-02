// slug.js — the one place that decides the address of a listing's or article's search-engine page.
// Used by the site build (tools/seo) and by the app (to share links that search engines and chat apps can read),
// so both always agree. Works in the browser (RV.slug) and in Node (require).
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else { const RV = (root.RV = root.RV || {}); RV.slug = api; }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';
    const slugify = (s, max = 60) => String(s == null ? '' : s)
        .normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
        .slice(0, max).replace(/-+$/g, '');
    const tail = id => String(id == null ? '' : id).replace(/[^A-Za-z0-9]/g, '').slice(-6).toLowerCase() || 'x';

    // /professionals/<slug>/ and /centers/<slug>/
    const listing = (name, job, city, id) => `${slugify([name, job, city].filter(Boolean).join(' '), 70) || 'member'}-${tail(id)}`;
    // /updates/<slug>/
    const article = (title, id) => `${slugify(title, 70) || 'update'}-${tail(id)}`;
    // /classes/<slug>/ (not generated, kept for completeness)
    const klass = (title, id) => `${slugify(title, 60) || 'class'}-${tail(id)}`;

    return { slugify, tail, listing, article, klass };
});
