// home.js — homepage: the "Find your care" finder and the animated network stats.
(function () {
    'use strict';

    // Matches the filters used on professionals.html (see professionals.js)
    const NEEDS = {
        'Physiotherapist':        { match: 'physio',      noun: 'physiotherapist' },
        'Speech':                 { match: 'speech',      noun: 'speech therapist' },
        'Occupational':           { match: 'occupational', noun: 'occupational therapist' },
        'Psychologist':           { match: 'psycholog',   noun: 'psychologist' },
        'Behavioural':            { match: 'behavio',     noun: 'behavioural therapist' },
        'Prosthesis and Orthosis': { match: 'prosthe',    noun: 'prosthetics & orthotics specialist' }
    };

    let people = [];
    let centerCount = null;

    const form = () => document.getElementById('care-finder');
    const val = name => { const el = form() && form().querySelector(`input[name="${name}"]:checked`); return el ? el.value : ''; };

    function countFor(need) {
        const cfg = NEEDS[need];
        if (!cfg) return 0;
        return people.filter(p => p && String(p.job || '').toLowerCase().includes(cfg.match)).length;
    }

    function updateHint() {
        const hint = document.getElementById('cf-hint');
        const go = document.getElementById('cf-go');
        if (!hint || !form()) return;
        const need = val('need'), mode = val('mode');
        const cfg = NEEDS[need] || { noun: 'specialist' };

        if (mode === 'online') {
            hint.textContent = `Book a secure video session with a licensed ${cfg.noun}.`;
            if (go) go.firstChild.textContent = 'Book online session ';
        } else if (mode === 'center') {
            hint.textContent = centerCount ? `${centerCount} care centers across the network.` : 'Browse rehabilitation centers, hospitals and home-care teams.';
            if (go) go.firstChild.textContent = 'Browse centers ';
        } else {
            const n = countFor(need);
            hint.textContent = people.length
                ? (n ? `${n} verified ${cfg.noun}${n === 1 ? '' : 's'} on the network.` : `We’ll help you find a ${cfg.noun}.`)
                : `Find a verified ${cfg.noun}.`;
            if (go) go.firstChild.textContent = 'Show me specialists ';
        }
    }

    function go(e) {
        e.preventDefault();
        const need = val('need'), mode = val('mode');
        let url;
        if (mode === 'online') url = 'teletherapy.html#book';
        else if (mode === 'center') url = 'centers.html';
        else url = `professionals.html?category=${encodeURIComponent(need)}`;
        window.location.href = url;
    }

    function init() {
        const f = form();
        if (f) {
            f.addEventListener('change', updateHint);
            f.addEventListener('submit', go);
            updateHint();
        }
    }

    document.addEventListener('vv:professionals', e => {
        const data = e.detail || {};
        people = Object.values(data);
        const el = document.getElementById('stat-pros');
        if (el && window.vvCount) window.vvCount(el, people.length);
        updateHint();
    });

    document.addEventListener('vv:centers', e => {
        const n = Object.keys(e.detail || {}).length;
        centerCount = n;
        const el = document.getElementById('stat-centers');
        if (el && window.vvCount) window.vvCount(el, n);
        updateHint();
    });

    if (document.body) init();
    else document.addEventListener('DOMContentLoaded', init);
})();
