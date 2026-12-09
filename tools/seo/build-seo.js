#!/usr/bin/env node
'use strict';
// Builds the crawlable, search-engine-friendly pages of rehabverve.com.ng.
//
// The app itself lives behind #/ addresses that search engines do not index as separate pages, so this
// generator writes real HTML pages (one folder each) for: every type of professional, every condition guide,
// every city, the main services, about/contact, and, from the live database, each article, verified
// professional and verified center. It also writes sitemap.xml, robots.txt and the news feed.
//
//   node tools/seo/build-seo.js                 writes the pages that need no database (works offline)
//   node tools/seo/build-seo.js --fetch         also reads the public listings and articles and writes their pages
//   node tools/seo/build-seo.js --data f.json   same, from a saved JSON file (professionals, centers, blogPosts)
//   node tools/seo/build-seo.js --check         fails if the fixed pages on disk are out of date (used by CI)
//
// Fixed pages are deterministic (no dates or counts), so --check is stable. Database pages are produced by
// .github/workflows/seo-refresh.yml and committed like everything else.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { esc, trunc, plain, httpsUrl, safeHtml, money, dateISO } = require('./lib');
const slugs = require('../../assets/js/slug.js');
const DISCIPLINES = require('./content-disciplines');
const CONDITIONS = require('./content-conditions');
const { CITIES, SERVICES } = require('./content-places');

const ROOT = path.resolve(__dirname, '../..');
const BASE = 'https://www.rehabverve.com.ng';
const DB_URL = 'https://tolexars-ac868-default-rtdb.firebaseio.com';
const args = new Set(process.argv.slice(2));
const dataFile = (process.argv.find(a => a.startsWith('--data=')) || '').slice(7) || (args.has('--data') ? process.argv[process.argv.indexOf('--data') + 1] : '');

/* ---------- reference data shared with the app ---------- */
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/js/data.js'), 'utf8'), sandbox);
const DATA = sandbox.window.RV.data;
const CFG = DATA.DEFAULT_CONFIG;
const CAT = Object.fromEntries(DATA.CATEGORIES.map(c => [c.value, c]));
const DISC_BY_SLUG = Object.fromEntries(DISCIPLINES.map(d => [d.slug, d]));
const COND_BY_SLUG = Object.fromEntries(CONDITIONS.map(c => [c.slug, c]));
const CITY_BY_SLUG = Object.fromEntries(CITIES.map(c => [c.slug, c]));
// Same order as the app (occupational therapy first)
const ORDERED = DATA.CATEGORIES.map(c => DISCIPLINES.find(d => d.value === c.value)).filter(Boolean);
for (const d of DISCIPLINES) if (!CAT[d.value]) throw new Error(`discipline ${d.slug}: unknown category ${d.value}`);
for (const d of DISCIPLINES) for (const c of d.conditions) if (!COND_BY_SLUG[c]) throw new Error(`discipline ${d.slug}: unknown condition ${c}`);
for (const c of CONDITIONS) for (const [s] of c.helps) if (!DISC_BY_SLUG[s]) throw new Error(`condition ${c.slug}: unknown discipline ${s}`);
const COMBO_CITIES = ['lagos', 'abuja', 'port-harcourt', 'ibadan', 'kano'];
const COMBO_DISCS = ['occupational-therapists', 'physiotherapists', 'speech-therapists', 'psychologists-counsellors', 'behaviour-therapists', 'rehabilitation-nurses'];

const ORG = {
    '@type': ['Organization', 'MedicalOrganization'],
    '@id': `${BASE}/#org`,
    name: 'RehabVerve',
    url: `${BASE}/`,
    logo: `${BASE}/assets/img/icon-512.png`,
    image: `${BASE}/assets/img/og-card.png`,
    description: 'A rehabilitation and mental health network connecting families with verified therapists, doctors and care centers across Africa.',
    email: CFG.email,
    telephone: CFG.phone,
    address: { '@type': 'PostalAddress', streetAddress: '44 Shonola Street, Ogba', addressLocality: 'Ikeja', addressRegion: 'Lagos', addressCountry: 'NG' },
    areaServed: [{ '@type': 'Country', name: 'Nigeria' }, { '@type': 'Place', name: 'Africa' }],
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: CFG.email, telephone: CFG.phone, availableLanguage: 'English' }
};

/* ---------- page shell ---------- */
const CSS = ['app.css', 'ui-core.css', 'ui-directory.css', 'ui-home.css', 'ui-tele.css', 'ui-article.css', 'neo-ui.css', 'neo.css', 'seo.css'];
const LOGO = '<img src="/assets/img/logo-96.png" width="36" height="36" alt="" decoding="async">';
const BRAND = `<span class="vv-logo">${LOGO}</span><span class="vv-word">Rehab<b>Verve</b></span>`;
const app = hash => `/#/${hash}`;

const NAV = [['/professionals/', 'Find care'], ['/online-therapy/', 'Online therapy'], ['/conditions/', 'Conditions'], ['/rehabilitation-centers/', 'Centers'], ['/updates/', 'News']];
function header() {
    const links = NAV.map(([h, l]) => `<a href="${h}">${l}</a>`).join('');
    return `<a class="skip-link" href="#content">Skip to content</a>
<header class="seo-header"><div class="vv-container seo-header-in">
<a class="vv-brand" href="/" aria-label="RehabVerve home">${BRAND}</a>
<nav class="seo-nav" aria-label="Main">${links}</nav>
<button type="button" class="vv-btn vv-btn--ghost vv-btn--sm seo-theme" data-theme-toggle aria-label="Switch to dark mode" title="Dark mode"><i class='bx bx-moon'></i></button>
<a class="vv-btn vv-btn--primary vv-btn--sm seo-open" href="${app('')}">Open app</a>
<details class="seo-menu"><summary aria-label="Menu"><i class='bx bx-menu-alt-right'></i></summary><nav aria-label="Menu">${links}<a href="${app('assessment')}">Free AI check</a><a href="/contact/">Contact</a><button type="button" data-theme-toggle><i class='bx bx-moon'></i> <span class="theme-label">Dark mode</span></button></nav></details>
</div></header>`;
}
function footer() {
    const col = (title, items) => `<div class="footer-column"><h4>${title}</h4><ul>${items.map(([h, l]) => `<li><a href="${h}">${esc(l)}</a></li>`).join('')}</ul></div>`;
    return `<footer class="modern-footer seo-footer"><div class="footer-grid seo-footer-grid">
<div class="footer-column"><div class="footer-brand-row">${BRAND}</div><p>The rehabilitation and mental health network for Africa: verified therapists, doctors and care centers, private online therapy and classes for children.</p>
<p class="seo-nap">${esc(CFG.address)}<br><a href="tel:${esc(CFG.phone.replace(/[^\d+]/g, ''))}">${esc(CFG.phone)}</a><br><a href="mailto:${esc(CFG.email)}">${esc(CFG.email)}</a></p></div>
${col('Specialists', ORDERED.map(d => [`/${d.slug}/`, d.plural]))}
${col('Conditions', CONDITIONS.slice(0, 10).map(c => [`/conditions/${c.slug}/`, c.name]).concat([['/conditions/', 'All conditions']]))}
${col('Places', CITIES.map(c => [`/locations/${c.slug}/`, c.name]).concat([['/locations/', 'All locations']]))}
${col('Services', SERVICES.map(s => [`/${s.slug}/`, s.name]).concat([['/updates/', 'Health news'], ['/about/', 'About RehabVerve'], ['/contact/', 'Contact']]))}
</div><div class="footer-bottom"><p>&copy; RehabVerve. General information only, not medical advice. In an emergency call 112.</p><div class="legal-links"><a href="/privacy/">Privacy Policy</a><a href="/terms/">Terms of Service</a><a href="${app('')}">Open the app</a></div></div></footer>`;
}

// scripts/check.js allows at most 75 characters (long AI-written headlines are cut at a word)
function titleFor(t) { return t.length + 14 <= 62 ? `${t} | RehabVerve` : trunc(t, 72); }

function layout(p) {
    const url = BASE + p.path;
    const title = titleFor(p.title);
    const desc = trunc(p.desc, 158);
    const image = p.image || `${BASE}/assets/img/og-card.png`;
    const crumbs = p.crumbs || [];
    const graph = [ORG, ...(p.jsonld || [])];
    if (crumbs.length) {
        graph.push({
            '@type': 'BreadcrumbList',
            itemListElement: [['Home', '/'], ...crumbs].map(([n, h], i, a) => ({ '@type': 'ListItem', position: i + 1, name: n, item: BASE + (i === a.length - 1 ? p.path : h) }))
        });
    }
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
    const crumbHtml = crumbs.length ? `<nav class="seo-crumbs" aria-label="Breadcrumb"><a href="/">Home</a>${crumbs.map(([n, h], i) => i === crumbs.length - 1 ? `<span aria-current="page">${esc(n)}</span>` : `<a href="${h}">${esc(n)}</a>`).join('')}</nav>` : '';
    return `<!DOCTYPE html>
<html lang="en-NG">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script src="/assets/js/theme.js"></script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="${p.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'}">
<meta name="theme-color" content="#e4e9f1">
<meta property="og:type" content="${p.type === 'article' ? 'article' : 'website'}">
<meta property="og:site_name" content="RehabVerve">
<meta property="og:locale" content="en_NG">
<meta property="og:title" content="${esc(trunc(p.title, 90))}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(image)}">
${p.published ? `<meta property="article:published_time" content="${esc(p.published)}">\n` : ''}${p.modified ? `<meta property="article:modified_time" content="${esc(p.modified)}">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(trunc(p.title, 70))}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/img/favicon-32.png">
<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
<link rel="alternate" type="application/rss+xml" title="RehabVerve health news" href="/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://unpkg.com" crossorigin>
${CSS.map(c => `<link rel="stylesheet" href="/assets/css/${c}">`).join('\n')}
<link rel="stylesheet" href="https://unpkg.com/boxicons@2.1.4/css/boxicons.min.css">
<script type="application/ld+json">${ld}</script>
</head>
<body class="seo">
${header()}
<main id="content">
${crumbHtml}
${p.body}
</main>
${footer()}
<script src="/assets/js/seo-page.js" defer></script>
</body>
</html>
`;
}

/* ---------- building blocks ---------- */
const ul = items => `<ul class="seo-list">${items.map(i => `<li><i class='bx bx-check-circle'></i><span>${i}</span></li>`).join('')}</ul>`;
const ol = items => `<ol class="seo-steps">${items.map(i => `<li>${i}</li>`).join('')}</ol>`;
const section = (h, inner, cls = '') => `<section class="seo-section ${cls}"><div class="vv-container seo-narrow"><h2 class="seo-h2">${h}</h2>${inner}</div></section>`;
const wide = (h, inner, cls = '') => `<section class="seo-section ${cls}"><div class="vv-container"><h2 class="seo-h2">${h}</h2>${inner}</div></section>`;
const btn = (href, label, kind = '') => `<a class="vv-btn ${kind} vv-btn--lg" href="${href}">${label}</a>`;
const hero = ({ eyebrow, h1, lead, actions }) => `<section class="seo-hero"><div class="vv-container seo-narrow"><span class="vv-eyebrow">${esc(eyebrow)}</span><h1 class="vv-title seo-h1">${esc(h1)}</h1><p class="vv-lead">${lead}</p>${actions ? `<div class="hx-cta">${actions}</div>` : ''}</div></section>`;
const faqHtml = faqs => `<div class="th-faq seo-faq">${faqs.map(([q, a]) => `<details class="th-q"><summary><span>${esc(q)}</span><i class='bx bx-plus'></i></summary><div class="th-a"><p>${esc(a)}</p></div></details>`).join('')}</div>`;
const faqLd = faqs => ({ '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const cards = items => `<div class="seo-cards">${items.map(i => `<a class="seo-card" href="${i.href}">${i.icon ? `<i class='bx ${i.icon}'></i>` : ''}<strong>${esc(i.title)}</strong>${i.text ? `<span>${esc(i.text)}</span>` : ''}</a>`).join('')}</div>`;
const chips = items => `<div class="seo-chips">${items.map(([h, l]) => `<a class="vv-chip" href="${h}">${esc(l)}</a>`).join('')}</div>`;
const note = text => `<p class="seo-note"><i class='bx bx-info-circle'></i><span>${text}</span></p>`;
const urgent = text => text ? `<p class="seo-urgent" role="note"><i class='bx bx-heart-circle'></i><span><strong>Urgent help.</strong> ${esc(text)}</span></p>` : '';
const cta = (title, text, actions) => `<section class="seo-section"><div class="vv-container"><div class="seo-cta vv-card"><div><h2 class="seo-h2">${esc(title)}</h2><p>${esc(text)}</p></div><div class="hx-cta">${actions}</div></div></div></section>`;
const DISCLAIMER = note('This page gives general information to help you decide what kind of help to look for. It is not medical advice or a diagnosis. In an emergency call 112 (Nigeria) or your local emergency number, or go to the nearest hospital.');
const ls = (arr, f) => arr.map(f).join('');

const personName = p => p.name || p.centerName || 'RehabVerve member';
const placeOf = x => [x.city, x.state].filter(Boolean).join(', ') || x.location || x.address || '';
const feeOf = x => {
    const lo = money(x.priceMin, x.currency), hi = money(x.priceMax, x.currency);
    const unit = DATA.PRICE_UNITS[x.priceUnit] ? ` per ${DATA.PRICE_UNITS[x.priceUnit]}` : '';
    return lo && hi && Number(x.priceMax) > Number(x.priceMin) ? `${lo} – ${hi}${unit}` : lo ? `from ${lo}${unit}` : '';
};
const proSlug = p => slugs.listing(p.name, p.job, p.city, p.id);
const ctrSlug = c => slugs.listing(c.centerName, c.centerType, c.city, c.id);
const proPath = p => `/professionals/${proSlug(p)}/`;
const ctrPath = c => `/rehabilitation-centers/${ctrSlug(c)}/`;
const artPath = a => `/updates/${slugs.article(a.title, a.id)}/`;

function listingCards(list, kind) {
    return `<div class="seo-cards seo-listings">${ls(list, x => {
        const isC = kind === 'center';
        const href = isC ? ctrPath(x) : proPath(x);
        const sub = isC ? (x.centerType || 'Care center') : (x.job || (DATA.listingCategory(x) || {}).label || 'Rehabilitation professional');
        return `<a class="seo-card" href="${href}"><i class='bx ${isC ? 'bx-buildings' : 'bx-user-circle'}'></i><strong>${esc(personName(x))}${x.verified === true ? " <i class='bx bxs-badge-check seo-verified' title='Verified'></i>" : ''}</strong><span>${esc(sub)}${placeOf(x) ? ' · ' + esc(placeOf(x)) : ''}</span>${feeOf(x) ? `<em>${esc(feeOf(x))}</em>` : ''}</a>`;
    })}</div>`;
}

/* ---------- pages that need no database ---------- */
function disciplinePage(d, live) {
    const cat = CAT[d.value];
    const list = (live.pros || []).filter(p => (DATA.listingCategory(p) || {}).value === d.value).slice(0, 6);
    const ldPage = { '@type': 'WebPage', '@id': `${BASE}/${d.slug}/#page`, url: `${BASE}/${d.slug}/`, name: d.h1, description: d.desc, isPartOf: { '@id': `${BASE}/#org` }, about: { '@type': 'MedicalSpecialty', name: cat.short } };
    const body = hero({ eyebrow: `${cat.short} · Nigeria`, h1: d.h1, lead: esc(d.intro), actions: btn(app(`professionals?category=${d.value}`), `Browse verified ${d.plural.toLowerCase()}`, 'vv-btn--primary') + btn(app('assessment'), 'Free AI check') })
        + section(`What does a ${d.singular} do?`, ul(d.does.map(esc)))
        + section(`What a ${d.singular} can help with`, ul(d.treats.map(esc)))
        + section(`When to see a ${d.singular}`, ul(d.when.map(esc)))
        + section('What to expect at your first visit', `<p>${esc(d.expect)}</p>`)
        + (list.length ? wide(`${d.plural} on RehabVerve`, listingCards(list, 'pro') + `<p class="seo-more"><a href="${app(`professionals?category=${d.value}`)}">See all ${esc(d.plural.toLowerCase())} in the app →</a></p>`) : '')
        + wide(`Find a ${d.singular} near you`, chips(CITIES.map(c => [(live.combos || new Set()).has(`${c.slug}/${d.slug}`) ? `/locations/${c.slug}/${d.slug}/` : `/locations/${c.slug}/`, `${c.name}`])) + `<p class="seo-more">Or <a href="${app(`professionals?category=${d.value}`)}">search all locations in the app</a> and filter by fees, home visits and online sessions.</p>`)
        + wide('Related conditions', cards(d.conditions.map(s => ({ href: `/conditions/${s}/`, title: COND_BY_SLUG[s].name, text: trunc(COND_BY_SLUG[s].intro, 110), icon: 'bx-book-heart' }))))
        + section('Frequently asked questions', faqHtml(d.faqs))
        + wide('Other specialists', chips(ORDERED.filter(o => o.slug !== d.slug).map(o => [`/${o.slug}/`, o.plural])))
        + cta(`Ready to book a ${d.singular}?`, 'Compare verified professionals by location, fees and whether they offer home visits or online sessions, then book in minutes.', btn(app(`professionals?category=${d.value}`), 'Find and book', 'vv-btn--primary'))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: `/${d.slug}/`, title: d.title, desc: d.desc, body, crumbs: [['Find care', '/professionals/'], [d.plural, `/${d.slug}/`]], jsonld: [ldPage, faqLd(d.faqs)] };
}

function conditionPage(c) {
    const helps = c.helps.map(([s, how]) => ({ href: `/${s}/`, title: DISC_BY_SLUG[s].plural, text: how, icon: CAT[DISC_BY_SLUG[s].value].icon }));
    const first = DISC_BY_SLUG[c.helps[0][0]];
    const related = CONDITIONS.filter(o => o.slug !== c.slug && o.helps.some(([s]) => c.helps.some(([t]) => t === s))).slice(0, 4);
    const ldPage = { '@type': 'MedicalWebPage', '@id': `${BASE}/conditions/${c.slug}/#page`, url: `${BASE}/conditions/${c.slug}/`, name: c.h1, description: c.desc, isPartOf: { '@id': `${BASE}/#org` }, about: { '@type': 'MedicalCondition', name: c.name } };
    const body = hero({ eyebrow: 'Condition guide', h1: c.h1, lead: esc(c.intro), actions: btn(app(`professionals?category=${first.value}`), `Find a ${first.singular}`, 'vv-btn--primary') + btn('/online-therapy/', 'Online therapy') })
        + section('Common signs', ul(c.signs.map(esc)))
        + (c.urgent ? `<div class="vv-container seo-narrow">${urgent(c.urgent)}</div>` : '')
        + wide('Who can help', cards(helps))
        + section('What support usually involves', `<p>${esc(c.approach)}</p>`)
        + section('Frequently asked questions', faqHtml(c.faqs))
        + (related.length ? wide('Related guides', cards(related.map(r => ({ href: `/conditions/${r.slug}/`, title: r.name, text: trunc(r.intro, 100), icon: 'bx-book-heart' })))) : '')
        + cta('Take the next step', 'Compare verified professionals, or take a free three-minute check to see which type of help suits you.', btn(app(`professionals?category=${first.value}`), 'Find a professional', 'vv-btn--primary') + btn(app('assessment'), 'Free AI check'))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: `/conditions/${c.slug}/`, title: c.title, desc: c.desc, body, crumbs: [['Conditions', '/conditions/'], [c.name, `/conditions/${c.slug}/`]], jsonld: [ldPage, faqLd(c.faqs)] };
}

function cityFaqs(city) {
    return [[`How do I find a therapist in ${city.name}?`, `Open the RehabVerve directory, choose the type of professional and enter ${city.name} as the location. You can compare fees, see which areas each professional covers and choose a clinic, home-visit or online session.`], [`Can I get therapy at home in ${city.name}?`, `Many professionals offer home visits in ${city.name} and nearby areas, and many also offer online sessions. Check each profile for the areas covered and fees per visit.`], ['How do I know a professional is genuine?', 'Professionals apply with their licence or registration, which our team checks before a listing goes live. Verified listings show a Verified badge, and you can read reviews before you book.']];
}
function cityPage(city, live) {
    const pros = (live.pros || []).filter(p => [p.city, p.state, p.location].join(' ').toLowerCase().includes(city.name.toLowerCase())).slice(0, 6);
    const faqs = cityFaqs(city);
    const ldPage = { '@type': 'WebPage', '@id': `${BASE}/locations/${city.slug}/#page`, url: `${BASE}/locations/${city.slug}/`, name: `Rehabilitation and therapy in ${city.name}`, isPartOf: { '@id': `${BASE}/#org` }, about: { '@type': 'City', name: city.name } };
    const specs = ORDERED.map(d => ({ href: (live.combos || new Set()).has(`${city.slug}/${d.slug}`) ? `/locations/${city.slug}/${d.slug}/` : app(`professionals?category=${d.value}&loc=${encodeURIComponent(city.name)}`), title: `${d.plural} in ${city.name}`, text: trunc(d.desc, 95), icon: CAT[d.value].icon }));
    const body = hero({ eyebrow: `${city.state}, ${city.country}`, h1: `Rehabilitation and therapy in ${city.name}`, lead: esc(`${city.blurb} Find verified occupational therapists, physiotherapists, speech therapists, psychologists, counsellors and care centers in ${city.name}.`), actions: btn(app(`professionals?loc=${encodeURIComponent(city.name)}`), `Browse professionals in ${city.name}`, 'vv-btn--primary') + btn('/online-therapy/', 'Online therapy') })
        + wide(`Specialists in ${city.name}`, cards(specs))
        + (pros.length ? wide(`Verified professionals in ${city.name}`, listingCards(pros, 'pro')) : '')
        + section(`Areas of ${city.name}`, `<p>Professionals on RehabVerve cover areas including ${esc(city.areas.join(', '))}. Each profile lists the areas and states covered, so you can choose someone close to you or who can visit you at home.</p>`)
        + section('Online therapy from anywhere', `<p>If a specialist is not nearby, or traffic makes travel hard, you can have <a href="/online-therapy/">private online therapy</a> for mental health, behaviour and substance use, and online speech and parent-coaching sessions with many professionals.</p>`)
        + section('Frequently asked questions', faqHtml(faqs))
        + wide('Other cities', chips(CITIES.filter(o => o.slug !== city.slug).map(o => [`/locations/${o.slug}/`, o.name])))
        + cta(`Find care in ${city.name}`, 'Compare verified professionals by fees, areas covered and how they work, then book.', btn(app(`professionals?loc=${encodeURIComponent(city.name)}`), 'Find care now', 'vv-btn--primary'))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: `/locations/${city.slug}/`, title: `Therapists & Rehab in ${city.name}, ${city.country}`, desc: `Find verified occupational therapists, physiotherapists, speech therapists, psychologists and rehab centers in ${city.name}. Compare fees and book.`, body, crumbs: [['Locations', '/locations/'], [city.name, `/locations/${city.slug}/`]], jsonld: [ldPage, faqLd(faqs)] };
}

function comboPage(city, d, list) {
    const cat = CAT[d.value];
    const faqs = [[`How much does a ${d.singular} cost in ${city.name}?`, `Fees are set by each professional and shown on their profile, usually per session or home visit. They vary with experience, location and whether the session is at a clinic, at home or online, so compare a few profiles.`], [`Can a ${d.singular} come to my home in ${city.name}?`, `Many can. Each profile lists whether they offer home visits and the areas they cover, so you can choose someone near ${city.areas[0]}, ${city.areas[1]} or wherever you live.`], faqVerifiedQ()];
    const ldPage = { '@type': 'CollectionPage', '@id': `${BASE}/locations/${city.slug}/${d.slug}/#page`, url: `${BASE}/locations/${city.slug}/${d.slug}/`, name: `${d.plural} in ${city.name}`, isPartOf: { '@id': `${BASE}/#org` }, about: { '@type': 'MedicalSpecialty', name: cat.short } };
    const body = hero({ eyebrow: `${cat.short} · ${city.name}`, h1: `${d.plural} in ${city.name}`, lead: esc(`Compare verified ${d.plural.toLowerCase()} in ${city.name}, see their fees and the areas they cover, then book a clinic, home-visit or online session. ${d.intro.split('. ')[0]}.`), actions: btn(app(`professionals?category=${d.value}&loc=${encodeURIComponent(city.name)}`), `See all in the app`, 'vv-btn--primary') })
        + wide(`Verified ${d.plural.toLowerCase()} in ${city.name}`, listingCards(list, 'pro'))
        + section(`When to see a ${d.singular}`, ul(d.when.map(esc)))
        + section(`Areas of ${city.name} covered`, `<p>${esc(d.plural)} on RehabVerve cover areas including ${esc(city.areas.slice(0, 8).join(', '))}. Check each profile for the exact areas and whether home visits are offered.</p>`)
        + section('Frequently asked questions', faqHtml(faqs))
        + wide('Related', chips([[`/${d.slug}/`, `About ${d.plural.toLowerCase()}`], [`/locations/${city.slug}/`, `All care in ${city.name}`], ['/online-therapy/', 'Online therapy']].concat(d.conditions.slice(0, 3).map(s => [`/conditions/${s}/`, COND_BY_SLUG[s].name]))))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: `/locations/${city.slug}/${d.slug}/`, title: `${d.plural} in ${city.name} — Find & Book`, desc: `Verified ${d.plural.toLowerCase()} in ${city.name}: compare fees, areas covered and home visits, then book. Clinic, home and online sessions.`, body, crumbs: [['Locations', '/locations/'], [city.name, `/locations/${city.slug}/`], [d.plural, `/locations/${city.slug}/${d.slug}/`]], jsonld: [ldPage, faqLd(faqs)] };
}
function faqVerifiedQ() { return ['How do I know a professional is genuine?', 'Professionals apply with their licence or registration, which our team checks before a listing goes live. Verified listings show a Verified badge, and you can read reviews before you book.']; }

function servicePage(s) {
    const ld = { '@type': 'Service', '@id': `${BASE}/${s.slug}/#service`, name: s.name, description: s.desc, provider: { '@id': `${BASE}/#org` }, areaServed: { '@type': 'Country', name: 'Nigeria' }, serviceType: s.name };
    const body = hero({ eyebrow: s.name, h1: s.h1, lead: esc(s.intro), actions: btn(s.cta.href, s.cta.label, 'vv-btn--primary') + btn(app('assessment'), 'Free AI check') })
        + ls(s.sections, x => section(esc(x.h), x.ul ? ul(x.ul.map(esc)) : x.ol ? ol(x.ol.map(esc)) : `<p>${esc(x.p)}</p>`))
        + section('Frequently asked questions', faqHtml(s.faqs))
        + wide('Explore', chips(SERVICES.filter(o => o.slug !== s.slug).map(o => [`/${o.slug}/`, o.name]).concat([['/professionals/', 'Find a professional'], ['/conditions/', 'Condition guides']])))
        + cta('Ready to start?', 'It takes about a minute to find the right professional or service and book.', btn(s.cta.href, s.cta.label, 'vv-btn--primary'))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: `/${s.slug}/`, title: s.title, desc: s.desc, body, crumbs: [[s.name, `/${s.slug}/`]], jsonld: [ld, faqLd(s.faqs)] };
}

function hubProfessionals(live) {
    const list = (live.pros || []).slice(0, 12);
    const body = hero({ eyebrow: 'Find care', h1: 'Find verified rehab and mental health professionals in Nigeria', lead: 'Occupational therapists, physiotherapists, speech therapists, psychologists, counsellors, nurses, doctors and more. Compare fees, areas covered and home or online sessions, then book.', actions: btn(app('professionals'), 'Open the full directory', 'vv-btn--primary') + btn('/online-therapy/', 'Online therapy') })
        + wide('Choose a type of professional', cards(ORDERED.map(d => ({ href: `/${d.slug}/`, title: d.plural, text: trunc(d.desc, 105), icon: CAT[d.value].icon }))))
        + (list.length ? wide('Verified professionals', listingCards(list, 'pro')) : '')
        + wide('Choose a city', chips(CITIES.map(c => [`/locations/${c.slug}/`, c.name])))
        + wide('Common needs', cards(CONDITIONS.slice(0, 6).map(c => ({ href: `/conditions/${c.slug}/`, title: c.name, text: trunc(c.intro, 100), icon: 'bx-book-heart' }))))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: '/professionals/', title: 'Find Rehab & Mental Health Professionals in Nigeria', desc: 'Find verified occupational therapists, physiotherapists, speech therapists, psychologists and more in Nigeria. Compare fees, home visits and online sessions.', body, crumbs: [['Find care', '/professionals/']], jsonld: [{ '@type': 'CollectionPage', name: 'Rehab and mental health professionals in Nigeria', url: `${BASE}/professionals/`, isPartOf: { '@id': `${BASE}/#org` } }] };
}
function hubConditions() {
    const body = hero({ eyebrow: 'Condition guides', h1: 'Condition guides: rehabilitation and mental health', lead: 'Plain-language guides to common conditions, the signs to look for, who can help and what support involves, with links to verified professionals.' })
        + wide('All guides', cards(CONDITIONS.map(c => ({ href: `/conditions/${c.slug}/`, title: c.name, text: trunc(c.intro, 120), icon: 'bx-book-heart' }))))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: '/conditions/', title: 'Condition Guides — Rehab & Mental Health', desc: 'Guides to stroke, autism, ADHD, cerebral palsy, depression, anxiety, substance use, back pain and more: signs, who can help, and how to find care in Nigeria.', body, crumbs: [['Conditions', '/conditions/']], jsonld: [{ '@type': 'CollectionPage', name: 'Condition guides', url: `${BASE}/conditions/`, isPartOf: { '@id': `${BASE}/#org` } }] };
}
function hubLocations() {
    const body = hero({ eyebrow: 'Locations', h1: 'Find rehabilitation and therapy near you', lead: 'RehabVerve serves families across Nigeria and Africa. Choose your city to find verified therapists, counsellors and care centers, or have private online therapy from anywhere.' })
        + wide('Cities', cards(CITIES.map(c => ({ href: `/locations/${c.slug}/`, title: c.name, text: `${c.state}, ${c.country}`, icon: 'bx-map' }))))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: '/locations/', title: 'Therapists & Rehab Centers by City — Nigeria & Africa', desc: 'Find verified therapists and rehabilitation centers in Lagos, Abuja, Port Harcourt, Ibadan, Kano, Enugu, Kaduna, Benin City, Accra and Nairobi.', body, crumbs: [['Locations', '/locations/']], jsonld: [{ '@type': 'CollectionPage', name: 'Locations', url: `${BASE}/locations/`, isPartOf: { '@id': `${BASE}/#org` } }] };
}

function aboutPage() {
    const faqs = [['What is RehabVerve?', 'RehabVerve is a rehabilitation and mental health network that helps patients and families find, compare and book verified therapists, doctors and care centers, and offers private online therapy and classes for children.'], ['How are professionals verified?', 'Professionals and centers apply with their licence, registration or accreditation. Our team checks the documents before a listing goes live, and verified listings show a Verified badge.'], ['Does RehabVerve provide medical advice?', 'No. Our guides and tools give general information. Only a qualified professional who knows you can give medical advice or a diagnosis.']];
    const body = hero({ eyebrow: 'About', h1: 'About RehabVerve', lead: 'We connect families with verified rehabilitation and mental health professionals across Africa, and make it simple to compare, book and get started.' })
        + section('What we do', ul(['List verified occupational therapists, physiotherapists, speech therapists, psychologists, counsellors, nurses, doctors and care centers', 'Offer private online therapy for mental health, behaviour and substance use', 'Run small online classes and tutoring for children who learn differently', 'Share plain-language health news and guides', 'Provide a free AI check that points you to the right type of help']))
        + section('How we verify professionals', `<p>Every professional and center applies with a licence, registration or accreditation. Our team checks these before the listing goes live and shows a Verified badge on checked listings. Reviews come from people who have used the service, and we can suspend listings that break our rules.</p>`)
        + section('How we write health information', `<p>Guides on this site use well-established knowledge and are written for families, not as a replacement for professional advice. We avoid unsupported claims, give no medicine doses and always point to emergency help when it may be needed. AI tools on RehabVerve are labelled, and their answers are general information only.</p>`)
        + section('Frequently asked questions', faqHtml(faqs))
        + cta('Join the network', 'Are you a professional, a center, a tutor or a supplier? Create your profile and reach families looking for your expertise.', btn(app('join'), 'Join the network', 'vv-btn--primary'));
    return { path: '/about/', title: 'About RehabVerve — Verified Rehab & Mental Health Care', desc: 'RehabVerve connects families with verified rehabilitation and mental health professionals across Africa. Learn how we verify professionals and write health information.', body, crumbs: [['About', '/about/']], jsonld: [{ '@type': 'AboutPage', name: 'About RehabVerve', url: `${BASE}/about/`, isPartOf: { '@id': `${BASE}/#org` } }, faqLd(faqs)] };
}
function contactPage() {
    const body = hero({ eyebrow: 'Contact', h1: 'Contact RehabVerve', lead: 'Questions about booking, listing your practice or a service? Message the care team and we will help.', actions: btn(`https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent('Hello RehabVerve!')}`, 'Chat on WhatsApp', 'vv-btn--primary') + btn(app(''), 'Open the app') })
        + section('Care team', `<ul class="seo-list"><li><i class='bx bx-map'></i><span>${esc(CFG.address)}</span></li><li><i class='bx bx-phone'></i><span><a href="tel:${esc(CFG.phone.replace(/[^\d+]/g, ''))}">${esc(CFG.phone)}</a></span></li><li><i class='bx bx-envelope'></i><span><a href="mailto:${esc(CFG.email)}">${esc(CFG.email)}</a></span></li><li><i class='bx bxl-whatsapp'></i><span><a href="https://wa.me/${CFG.whatsapp}">WhatsApp ${esc(CFG.phone)}</a></span></li></ul>`)
        + section('In an emergency', `<p>RehabVerve is not an emergency service. If you or someone else is in immediate danger, or you are thinking about harming yourself, call <a href="tel:112">112</a> (Nigeria) or your local emergency number, or go to the nearest hospital.</p>`);
    return { path: '/contact/', title: 'Contact RehabVerve — Care Team in Lagos', desc: 'Contact the RehabVerve care team in Lagos by WhatsApp, phone or email for help with booking, listing your practice or using the app.', body, crumbs: [['Contact', '/contact/']], jsonld: [{ '@type': 'ContactPage', name: 'Contact RehabVerve', url: `${BASE}/contact/`, isPartOf: { '@id': `${BASE}/#org` } }] };
}
function updatesHub(live) {
    const posts = (live.posts || []).slice(0, 60);
    const body = hero({ eyebrow: 'Health news', h1: 'Rehab and mental health news and guides', lead: 'Research, guidance and practical stories on rehabilitation, therapy, mental health and recovery, written for patients, families and professionals.', actions: btn(app('updates'), 'Open in the app', 'vv-btn--primary') })
        + (posts.length ? wide('Latest stories', `<div class="seo-cards seo-listings">${ls(posts, a => `<a class="seo-card" href="${artPath(a)}"><i class='bx bx-news'></i><strong>${esc(a.title)}</strong><span>${esc(trunc(a.description || plain(a.content), 140))}</span><em>${esc(dateISO(a.timestamp))}${a.category ? ' · ' + esc(a.category) : ''}</em></a>`)}</div>`)
            : section('Stories', '<p>New stories are added regularly. <a href="/#/updates">Read the latest in the app</a>, or browse our <a href="/conditions/">condition guides</a>.</p>'))
        + wide('Guides', cards(CONDITIONS.slice(0, 6).map(c => ({ href: `/conditions/${c.slug}/`, title: c.name, text: trunc(c.intro, 100), icon: 'bx-book-heart' }))));
    return { path: '/updates/', title: 'Rehab & Mental Health News and Guides', desc: 'Read the latest rehabilitation, therapy and mental health news, research summaries and practical guides for patients, families and professionals.', body, crumbs: [['Health news', '/updates/']], jsonld: [{ '@type': 'Blog', name: 'RehabVerve health news', url: `${BASE}/updates/`, publisher: { '@id': `${BASE}/#org` } }] };
}

// Privacy and Terms: the same text the app shows, as crawlable pages
function legalPage(name, title, desc) {
    const html = read(path.join(ROOT, 'pages', `${name}.html`));
    const m = html.match(/<div class="card card-pad prose">([\s\S]*)<\/div>\s*<\/article>/);
    if (!m) throw new Error(`pages/${name}.html: legal text not found`);
    const text = m[1].replace(/href="#\/(privacy|terms)"/g, 'href="/$1/"').replace(/href="#\/([^"]*)"/g, 'href="/#/$1"');
    const body = `<section class="seo-hero"><div class="vv-container seo-narrow"><span class="vv-eyebrow">Legal</span><h1 class="vv-title seo-h1">${esc(title)}</h1></div></section><article class="seo-article"><div class="vv-container seo-narrow seo-prose">${text}</div></article>`;
    return { path: `/${name}/`, title, desc, body, crumbs: [[title, `/${name}/`]], jsonld: [{ '@type': 'WebPage', name: title, url: `${BASE}/${name}/`, isPartOf: { '@id': `${BASE}/#org` } }] };
}

function staticPages() {
    const live = {};
    return [
        hubProfessionals(live), hubConditions(), hubLocations(), aboutPage(), contactPage(), updatesHub(live),
        legalPage('privacy', 'Privacy Policy', 'How RehabVerve collects, uses and protects your information, including health and booking details, and the choices you have.'),
        legalPage('terms', 'Terms of Service', 'The terms for using RehabVerve: bookings, listings, online therapy, classes, payments and your responsibilities.'),
        ...ORDERED.map(d => disciplinePage(d, live)),
        ...CONDITIONS.map(conditionPage),
        ...CITIES.map(c => cityPage(c, live)),
        ...SERVICES.map(servicePage)
    ];
}

/* ---------- pages from the database ---------- */
function articlePage(a) {
    const body0 = safeHtml(a.content || a.description || '');
    const words = plain(body0).split(/\s+/).filter(Boolean).length;
    const img = httpsUrl(a.img);
    const published = dateISO(a.timestamp);
    const related = [];
    const ld = { '@type': 'Article', headline: trunc(a.title, 110), description: trunc(a.description || plain(body0), 200), datePublished: published || undefined, dateModified: published || undefined, image: img ? [img] : [`${BASE}/assets/img/og-card.png`], author: { '@type': 'Organization', name: a.author && !/@|team/i.test(a.author) ? 'RehabVerve' : 'RehabVerve Team', url: BASE + '/' }, publisher: { '@id': `${BASE}/#org` }, mainEntityOfPage: `${BASE}${artPath(a)}`, articleSection: a.category || undefined, wordCount: words };
    const body = `<article class="seo-article"><header class="vv-container seo-narrow seo-article-head"><span class="vv-eyebrow">${esc(a.category || 'Health news')}</span><h1 class="vv-title seo-h1">${esc(a.title)}</h1><p class="seo-meta">${esc(a.author || 'RehabVerve Team')}${published ? ` · <time datetime="${published}">${published}</time>` : ''} · ${Math.max(1, Math.round(words / 220))} min read</p></header>
${img ? `<div class="vv-container seo-narrow"><img class="seo-cover" src="${esc(img)}" alt="${esc(a.title)}" width="1200" height="800" loading="eager" decoding="async"></div>` : ''}
<div class="vv-container seo-narrow seo-prose">${body0}</div></article>
${cta('Need help with this?', 'Compare verified professionals or start a free private check.', btn(app('professionals'), 'Find a professional', 'vv-btn--primary') + btn(app(`article?id=${encodeURIComponent(a.id)}`), 'Open in the app'))}
<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    void related;
    const d0 = String(a.description || '').trim();
    return { path: artPath(a), title: a.title, desc: d0.length >= 90 ? d0 : `${d0} ${plain(body0)}`.trim(), body, image: img, type: 'article', published, modified: published, crumbs: [['Health news', '/updates/'], [trunc(a.title, 50), artPath(a)]], jsonld: [ld] };
}
function professionalPage(p0) {
    const p = { ...p0, bio: plain(p0.bio) };
    const cat = DATA.listingCategory(p);
    const disc = cat ? ORDERED.find(d => d.value === cat.value) : null;
    const name = personName(p), job = p.job || (cat && cat.label) || 'Rehabilitation professional';
    const place = placeOf(p);
    const modes = Object.keys(p.serviceModes || {}).filter(k => p.serviceModes[k] === true).map(k => DATA.PRO_MODES[k]).filter(Boolean);
    const img = httpsUrl(p.img || p.ing);
    const facts = [[`Profession`, job], place && ['Based in', place], p.coverage && p.coverage.areas && ['Areas covered', trunc(p.coverage.areas, 160)], modes.length && ['Sessions', modes.join(', ')], feeOf(p) && ['Fees', feeOf(p)], p.languages && ['Languages', trunc(p.languages, 80)], p.experience && ['Experience', /^\d+(\.\d+)?$/.test(String(p.experience)) ? `${p.experience} years` : trunc(p.experience, 60)], p.education && ['Qualifications', trunc(p.education, 120)]].filter(Boolean);
    const ld = { '@type': 'ProfilePage', url: `${BASE}${proPath(p)}`, mainEntity: { '@type': 'Person', name, jobTitle: job, description: trunc(p.bio, 300), image: img || undefined, address: place ? { '@type': 'PostalAddress', addressLocality: p.city || undefined, addressRegion: p.state || undefined, addressCountry: p.country === 'Ghana' ? 'GH' : p.country === 'Kenya' ? 'KE' : 'NG' } : undefined, worksFor: { '@id': `${BASE}/#org` } } };
    const body = hero({ eyebrow: `${disc ? disc.plural.replace(/s$/, '') : 'Professional'}${place ? ' · ' + place : ''}`, h1: `${name}, ${job}${place ? ' in ' + (p.city || place) : ''}`, lead: esc(trunc(p.bio || `${name} is a verified ${job.toLowerCase()} on RehabVerve.`, 220)), actions: btn(app(`profile?id=${encodeURIComponent(p.id)}&book=1`), 'Book a session', 'vv-btn--primary') + btn(app(`profile?id=${encodeURIComponent(p.id)}`), 'View full profile') })
        + section('Profile', `${img ? `<img class="seo-avatar" src="${esc(img)}" alt="${esc(name)}" width="120" height="120" loading="lazy" decoding="async">` : ''}<dl class="seo-dl">${ls(facts, ([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)}</dl>${p.bio ? `<h3 class="seo-h3">About ${esc(name)}</h3><p>${esc(trunc(p.bio, 1200))}</p>` : ''}`)
        + (disc ? wide('Learn more', chips([[`/${disc.slug}/`, `About ${disc.plural.toLowerCase()}`], ...(p.city ? CITIES.filter(c => c.name.toLowerCase() === String(p.city).toLowerCase()).map(c => [`/locations/${c.slug}/`, `Care in ${c.name}`]) : []), ['/online-therapy/', 'Online therapy']])) : '')
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: proPath(p), title: `${name} — ${job}${p.city ? ' in ' + p.city : ''}`, desc: `${name}, verified ${job.toLowerCase()}${place ? ' in ' + place : ''} on RehabVerve.${feeOf(p) ? ' Fees ' + feeOf(p) + '.' : ''} ${p.bio ? trunc(p.bio, 90) : 'View the profile and book a session.'}`, body, image: img, crumbs: [['Find care', '/professionals/'], disc ? [disc.plural, `/${disc.slug}/`] : null, [name, proPath(p)]].filter(Boolean), jsonld: [ld] };
}
function centerPage(c0) {
    const c = { ...c0, description: plain(c0.description) };
    const name = personName(c), type = c.centerType || 'Care center';
    const place = placeOf(c);
    const modes = Object.keys(c.serviceModes || {}).filter(k => c.serviceModes[k] === true).map(k => DATA.CENTER_MODES[k]).filter(Boolean);
    const img = httpsUrl(c.img || c.ing);
    const facts = [['Type', type], place && ['Location', place], modes.length && ['Services', modes.join(', ')], feeOf(c) && ['Fees', feeOf(c)], c.accreditations && ['Accreditations', trunc(c.accreditations, 160)], c.operatingHours && ['Hours', trunc(c.operatingHours, 100)]].filter(Boolean);
    const ld = { '@type': 'MedicalBusiness', '@id': `${BASE}${ctrPath(c)}#center`, name, description: trunc(c.description, 300), image: img || undefined, url: `${BASE}${ctrPath(c)}`, address: place ? { '@type': 'PostalAddress', streetAddress: c.address ? trunc(c.address, 120) : undefined, addressLocality: c.city || undefined, addressRegion: c.state || undefined } : undefined };
    const body = hero({ eyebrow: `${type}${place ? ' · ' + place : ''}`, h1: `${name}${place ? ', ' + (c.city || place) : ''}`, lead: esc(trunc(c.description || `${name} is a ${type.toLowerCase()} listed on RehabVerve.`, 240)), actions: btn(app(`profile?id=${encodeURIComponent(c.id)}`), 'View full profile and contact', 'vv-btn--primary') })
        + section('About this center', `${img ? `<img class="seo-avatar" src="${esc(img)}" alt="${esc(name)}" width="120" height="120" loading="lazy" decoding="async">` : ''}<dl class="seo-dl">${ls(facts, ([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)}</dl>${c.description ? `<p>${esc(trunc(c.description, 1500))}</p>` : ''}`)
        + wide('Learn more', chips([['/rehabilitation-centers/', 'All rehabilitation centers'], ['/professionals/', 'Find a professional'], ['/online-therapy/', 'Online therapy']]))
        + `<div class="vv-container seo-narrow">${DISCLAIMER}</div>`;
    return { path: ctrPath(c), title: `${name} — ${type}${c.city ? ' in ' + c.city : ''}`, desc: `${name}, ${type.toLowerCase()}${place ? ' in ' + place : ''}, listed on RehabVerve. ${c.description ? trunc(c.description, 100) : 'See services, location and how to get in touch.'}`, body, image: img, crumbs: [['Centers', '/rehabilitation-centers/'], [name, ctrPath(c)]], jsonld: [ld] };
}

function dynamicPages(data) {
    const verified = x => x && typeof x === 'object' && x.status !== 'suspended';
    const list = obj => Object.entries(obj || {}).filter(([, v]) => verified(v)).map(([id, v]) => ({ ...v, id }));
    const pros = list(data.professionals).filter(p => p.verified === true && (p.name || '').trim().length > 2);
    const centers = list(data.centers).filter(c => c.verified === true && (c.centerName || '').trim().length > 2);
    const posts = list(data.blogPosts).filter(p => p.published !== false && (p.title || '').trim().length > 5 && plain(p.content || p.description).length > 200)
        .map(p => ({ ...p, id: p.push || p.id })).sort((a, b) => (Number(b.timestamp) || Date.parse(b.timestamp) || 0) - (Number(a.timestamp) || Date.parse(a.timestamp) || 0));
    const combos = new Set();
    const comboLists = {};
    for (const city of COMBO_CITIES) for (const ds of COMBO_DISCS) {
        const d = DISC_BY_SLUG[ds], c = CITY_BY_SLUG[city];
        const found = pros.filter(p => (DATA.listingCategory(p) || {}).value === d.value && [p.city, p.state, p.location].join(' ').toLowerCase().includes(c.name.toLowerCase()));
        if (found.length) { combos.add(`${city}/${ds}`); comboLists[`${city}/${ds}`] = found.slice(0, 12); }
    }
    const live = { pros: pros.sort((a, b) => (b.featured === true) - (a.featured === true) || (Number(b.rating) || 0) - (Number(a.rating) || 0)), centers, posts, combos };
    const pages = [
        hubProfessionals(live), updatesHub(live),
        ...ORDERED.map(d => disciplinePage(d, live)),
        ...CITIES.map(c => cityPage(c, live)),
        ...Object.keys(comboLists).map(k => { const [city, ds] = k.split('/'); return comboPage(CITY_BY_SLUG[city], DISC_BY_SLUG[ds], comboLists[k]); }),
        ...pros.map(professionalPage), ...centers.map(centerPage), ...posts.map(articlePage)
    ];
    // The centers hub is a service page: add the live list to it
    const hub = servicePage(SERVICES.find(s => s.slug === 'rehabilitation-centers'));
    if (centers.length) hub.body = hub.body.replace('<section class="seo-section "><div class="vv-container seo-narrow"><h2 class="seo-h2">Frequently asked questions', wide('Centers on RehabVerve', listingCards(centers.slice(0, 24), 'center')) + '<section class="seo-section "><div class="vv-container seo-narrow"><h2 class="seo-h2">Frequently asked questions');
    pages.push(hub);
    return { pages, posts, live };
}

/* ---------- files ---------- */
const read = p => fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
const MANIFEST = path.join(__dirname, 'manifest.json');
function sitemap(all, manifest) {
    const rows = ['/', ...all.map(p => p.path)].map(u => {
        const m = manifest.pages[u];
        return `  <url><loc>${BASE}${u}</loc>${m ? `<lastmod>${m.lastmod}</lastmod>` : ''}</url>`;
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`;
}
function feed(posts) {
    const items = posts.slice(0, 30).map(a => `<item><title>${esc(a.title)}</title><link>${BASE}${artPath(a)}</link><guid isPermaLink="true">${BASE}${artPath(a)}</guid>${dateISO(a.timestamp) ? `<pubDate>${new Date(dateISO(a.timestamp)).toUTCString()}</pubDate>` : ''}<description>${esc(trunc(a.description || plain(a.content), 300))}</description>${a.category ? `<category>${esc(a.category)}</category>` : ''}</item>`).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>RehabVerve health news</title><link>${BASE}/updates/</link><description>Rehabilitation, therapy and mental health news and guides.</description><language>en-ng</language>\n${items}\n</channel></rss>\n`;
}
// Links to the crawlable pages, for the app's footer (so search engines can reach them from the home page)
function seoLinks() {
    const data = {
        specialists: ORDERED.map(d => [`/${d.slug}/`, d.plural]),
        conditions: CONDITIONS.map(c => [`/conditions/${c.slug}/`, c.name]),
        places: CITIES.map(c => [`/locations/${c.slug}/`, c.name]),
        services: SERVICES.map(x => [`/${x.slug}/`, x.name]).concat([['/updates/', 'Health news'], ['/about/', 'About RehabVerve'], ['/contact/', 'Contact']])
    };
    return `// seo-links.js — GENERATED by tools/seo/build-seo.js. Do not edit by hand.
(function () {
    'use strict';
    const RV = window.RV = window.RV || {};
    RV.seoLinks = ${JSON.stringify(data)};
})();
`;
}
const ROBOTS = `User-agent: *\nAllow: /\nDisallow: /offline.html\n\nSitemap: ${BASE}/sitemap.xml\n`;

async function fetchData() {
    const get = async node => {
        const res = await fetch(`${DB_URL}/${node}.json`, { signal: AbortSignal.timeout(60000) });
        if (!res.ok) throw new Error(`${node}: HTTP ${res.status}`);
        return res.json();
    };
    const [professionals, centers, blogPosts] = await Promise.all([get('professionals'), get('centers'), get('blogPosts')]);
    return { professionals, centers, blogPosts };
}

(async () => {
    const fixed = staticPages();
    if (args.has('--check')) {
        // pages that the scheduled refresh rewrites with live data are expected to differ from the fixed version
        const live = new Set((JSON.parse(read(MANIFEST) || '{}').live) || []);
        const bad = fixed.filter(p => (live.has(p.path) ? !read(path.join(ROOT, p.path, 'index.html')) : read(path.join(ROOT, p.path, 'index.html')) !== layout(p)));
        if (bad.length) { console.error(`SEO pages out of date (${bad.length}): ${bad.slice(0, 5).map(p => p.path).join(', ')}${bad.length > 5 ? '…' : ''}\nRun: node tools/seo/build-seo.js`); process.exit(1); }
        if (read(path.join(ROOT, 'assets/js/seo-links.js')) !== seoLinks()) { console.error('assets/js/seo-links.js is out of date. Run: node tools/seo/build-seo.js'); process.exit(1); }
        console.log(`SEO pages up to date (${fixed.length})`);
        return;
    }

    let dyn = null;
    if (args.has('--fetch') || dataFile) {
        const data = dataFile ? JSON.parse(fs.readFileSync(path.resolve(dataFile), 'utf8')) : await fetchData();
        dyn = dynamicPages(data);
        // A failed or empty download must never remove pages that already exist
        if (!dyn.live.pros.length && !dyn.live.centers.length && !dyn.posts.length) { console.warn('The database returned no listings or articles; keeping the existing pages.'); dyn = null; }
    }
    const byPath = new Map(fixed.map(p => [p.path, p]));
    if (dyn) dyn.pages.forEach(p => byPath.set(p.path, p));       // pages that use live data replace the fixed versions
    const all = Array.from(byPath.values());

    // manifest keeps each page's last-modified date stable while its content is unchanged
    const old = JSON.parse(read(MANIFEST) || '{"pages":{}}');
    const today = new Date().toISOString().slice(0, 10);
    const manifest = { pages: {}, dynamic: [], live: [] };
    const dynPaths = dyn ? new Set([...dyn.pages.filter(p => /^\/(updates|professionals|rehabilitation-centers|locations\/[^/]+)\/[^/]+\/$/.test(p.path)).map(p => p.path)]) : new Set(old.dynamic || []);
    for (const p of all) {
        const html = layout(p);
        const hash = crypto.createHash('sha1').update(html).digest('hex').slice(0, 12);
        const prev = old.pages[p.path];
        manifest.pages[p.path] = { hash, lastmod: prev && prev.hash === hash ? prev.lastmod : today };
        const file = path.join(ROOT, p.path, 'index.html');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (read(file) !== html) fs.writeFileSync(file, html);
    }
    if (dyn) {
        // remove database pages whose listing or article no longer exists
        for (const stale of (old.dynamic || []).filter(x => !dynPaths.has(x))) {
            const dir = path.join(ROOT, stale);
            if (dir.startsWith(path.join(ROOT, 'updates')) || dir.startsWith(path.join(ROOT, 'professionals')) || dir.startsWith(path.join(ROOT, 'rehabilitation-centers')) || dir.startsWith(path.join(ROOT, 'locations'))) fs.rmSync(dir, { recursive: true, force: true });
        }
        manifest.dynamic = Array.from(dynPaths).sort();
        manifest.live = fixed.filter(f => { const d = dyn.pages.find(x => x.path === f.path); return d && layout(d) !== layout(f); }).map(f => f.path).sort();
    } else { manifest.dynamic = old.dynamic || []; manifest.live = old.live || []; }
    for (const keep of manifest.dynamic) if (!manifest.pages[keep] && old.pages[keep]) manifest.pages[keep] = old.pages[keep];
    const allForMap = all.concat(manifest.dynamic.filter(x => !byPath.has(x)).map(x => ({ path: x })));
    fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap(allForMap.sort((a, b) => a.path.localeCompare(b.path)), manifest));
    fs.writeFileSync(path.join(ROOT, 'robots.txt'), ROBOTS);
    fs.writeFileSync(path.join(ROOT, 'assets/js/seo-links.js'), seoLinks());
    fs.writeFileSync(path.join(ROOT, 'feed.xml'), feed(dyn ? dyn.posts : []));
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
    console.log(`Wrote ${all.length} pages${dyn ? ` (${dyn.posts.length} articles, ${dyn.live.pros.length} professionals, ${dyn.live.centers.length} centers, ${dyn.live.combos.size} city pages)` : ''}, sitemap.xml, robots.txt, feed.xml`);
})().catch(err => { console.error(err); process.exit(1); });
