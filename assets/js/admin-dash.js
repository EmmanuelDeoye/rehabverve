// admin-dash.js — chart and animation toolkit for the admin dashboard. No libraries: every chart is
// plain SVG/HTML, drawn from numbers the admin console already has, and animated with CSS.
// Loaded before admin.js (see the "admin" route in router.js). Exposes RV.dash.
(function () {
    'use strict';
    const RV = window.RV;
    const esc = RV.esc;
    const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    let seq = 0;
    const charts = new Map();

    const fmt = n => Number(n || 0).toLocaleString();
    const compact = n => {
        n = Number(n || 0);
        if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
        if (n >= 1e4) return Math.round(n / 1e3) + 'k';
        if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
        return String(Math.round(n));
    };
    const sum = a => a.reduce((x, y) => x + (Number(y) || 0), 0);

    /* ---------- dates (UTC days, to match analytics/daily keys) ---------- */
    const dayKey = ms => new Date(ms).toISOString().slice(0, 10);
    const lastDays = (n, endMs = Date.now()) => Array.from({ length: n }, (_, i) => dayKey(endMs - (n - 1 - i) * 86400000));
    const shortDay = key => RV.date(key + 'T12:00:00Z', { day: 'numeric', month: 'short' });
    const ago = ms => {
        const t = RV.ts(ms);
        if (!t) return '';
        const s = Math.max(0, (Date.now() - t) / 1000);
        if (s < 60) return 'just now';
        if (s < 3600) return `${Math.floor(s / 60)} min ago`;
        if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
        if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
        return RV.date(t, { day: 'numeric', month: 'short' });
    };

    // Change between the latest period and the one before it, e.g. { pct: 12, dir: 'up' }
    function delta(current, previous) {
        if (!previous && !current) return { pct: 0, dir: 'flat', text: '–' };
        if (!previous) return { pct: null, dir: 'up', text: 'new' };
        const pct = Math.round(((current - previous) / previous) * 100);
        return { pct, dir: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat', text: `${pct > 0 ? '+' : ''}${pct}%` };
    }
    const deltaHTML = (d, goodWhenUp = true) => {
        const good = d.dir === 'flat' ? '' : (d.dir === 'up') === goodWhenUp ? ' good' : ' bad';
        const arrow = d.dir === 'up' ? 'bx-up-arrow-alt' : d.dir === 'down' ? 'bx-down-arrow-alt' : 'bx-minus';
        return `<span class="delta ${d.dir}${good}" title="Compared with the previous period"><i class='bx ${arrow}'></i>${esc(d.text)}</span>`;
    };

    /* ---------- animated numbers ---------- */
    function countUp(el, to, { dur = 900, dec = 0, suffix = '' } = {}) {
        const target = Number(to) || 0;
        const show = v => { el.textContent = (dec ? v.toFixed(dec) : fmt(Math.round(v))) + suffix; };
        if (reduced() || target === 0) { show(target); return; }
        const start = performance.now();
        const ease = t => 1 - Math.pow(1 - t, 3);
        (function step(now) {
            if (!el.isConnected) return;
            const t = Math.min(1, (now - start) / dur);
            show(target * ease(t));
            if (t < 1) requestAnimationFrame(step); else show(target);
        })(start);
    }

    /* ---------- sparkline ---------- */
    function spark(values, cls = 's1') {
        const v = values.length > 1 ? values : [0, ...values, 0];
        const max = Math.max(1, ...v);
        const pts = v.map((n, i) => [(i / (v.length - 1)) * 100, 30 - (n / max) * 26 - 2]);
        const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ');
        const id = `sg${++seq}`;
        return `<svg class="spark ${cls}" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="stop-a"/><stop offset="1" class="stop-b"/></linearGradient></defs>
            <path d="${line} L100 30 L0 30 Z" fill="url(#${id})" class="spark-fill"/>
            <path d="${line}" class="spark-line draw" pathLength="1" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
    }

    /* ---------- area / line chart with hover tooltip ---------- */
    // labels: x labels; series: [{ name, values, cls }]; cls picks the colour (s1..s4)
    function area({ labels, series, height = 220, unit = '' }) {
        const id = `ch${++seq}`;
        const max = Math.max(1, ...series.flatMap(s => s.values));
        const top = niceMax(max);
        const n = labels.length;
        const x = i => (n === 1 ? 50 : (i / (n - 1)) * 100);
        const y = v => 100 - (v / top) * 92 - 4;
        const gid = name => `${id}-${name}`;
        const paths = series.map((s, k) => {
            const pts = s.values.map((v, i) => [x(i), y(v)]);
            // smooth curve through the points
            let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
            for (let i = 1; i < pts.length; i++) {
                const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2;
                d += ` C${cx.toFixed(2)} ${y0.toFixed(2)} ${cx.toFixed(2)} ${y1.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
            }
            const fill = k === 0 ? `<path d="${d} L100 100 L0 100 Z" fill="url(#${gid(k)})" class="area-fill"/>` : '';
            return `${fill}<path d="${d}" class="area-line draw ${s.cls || 's' + (k + 1)}" pathLength="1" fill="none" vector-effect="non-scaling-stroke"/>`;
        }).join('');
        const defs = `<defs>${series.slice(0, 1).map((s, k) => `<linearGradient id="${gid(k)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="stop-a ${s.cls || 's1'}"/><stop offset="1" class="stop-b ${s.cls || 's1'}"/></linearGradient>`).join('')}</defs>`;
        const grid = [0, 1, 2, 3].map(g => `<line x1="0" x2="100" y1="${4 + g * 30.67}" y2="${4 + g * 30.67}" class="gridline" vector-effect="non-scaling-stroke"/>`).join('');
        const ticks = pickTicks(labels, 6).map(i => `<span style="left:${x(i)}%">${esc(labels[i])}</span>`).join('');
        charts.set(id, { labels, series, top, x, y, unit });
        return `<div class="chart" data-chart="${id}" style="--h:${height}px">
            <div class="chart-y"><span>${fmt(top)}</span><span>${fmt(Math.round(top * 2 / 3))}</span><span>${fmt(Math.round(top / 3))}</span><span>0</span></div>
            <div class="chart-plot" tabindex="0" aria-label="Chart. Move across it to read values.">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${defs}${grid}${paths}</svg>
                <i class="chart-cursor" hidden></i>
                ${series.map((s, k) => `<i class="chart-dot ${s.cls || 's' + (k + 1)}" hidden></i>`).join('')}
                <div class="chart-tip" hidden></div>
            </div>
            <div class="chart-x">${ticks}</div>
        </div>`;
    }
    function niceMax(v) {
        if (v <= 4) return 4;
        const p = Math.pow(10, Math.floor(Math.log10(v)));
        const f = v / p;
        return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 3 ? 3 : f <= 5 ? 5 : 10) * p;
    }
    function pickTicks(labels, count) {
        if (labels.length <= count) return labels.map((_, i) => i);
        const out = [];
        for (let i = 0; i < count; i++) out.push(Math.round((i / (count - 1)) * (labels.length - 1)));
        return out;
    }
    function wireChart(root) {
        const id = root.dataset.chart, c = charts.get(id);
        if (!c) return;
        const plot = root.querySelector('.chart-plot');
        const tip = root.querySelector('.chart-tip');
        const cursor = root.querySelector('.chart-cursor');
        const dots = Array.from(root.querySelectorAll('.chart-dot'));
        const n = c.labels.length;
        const hide = () => { tip.hidden = true; cursor.hidden = true; dots.forEach(d => { d.hidden = true; }); };
        const show = i => {
            i = Math.max(0, Math.min(n - 1, i));
            const px = c.x(i);
            cursor.hidden = false; cursor.style.left = px + '%';
            dots.forEach((d, k) => { d.hidden = false; d.style.left = px + '%'; d.style.top = c.y(c.series[k].values[i]) + '%'; });
            tip.hidden = false;
            tip.innerHTML = `<strong>${esc(c.labels[i])}</strong>` + c.series.map((s, k) => `<span class="tip-row"><i class="${s.cls || 's' + (k + 1)}"></i>${esc(s.name)} <b>${fmt(s.values[i])}</b>${esc(c.unit)}</span>`).join('');
            tip.style.left = px + '%';
            tip.classList.toggle('flip', px > 62);
        };
        const at = e => { const r = plot.getBoundingClientRect(); return Math.round(((e.clientX - r.left) / r.width) * (n - 1)); };
        plot.addEventListener('pointermove', e => show(at(e)));
        plot.addEventListener('pointerdown', e => show(at(e)));
        plot.addEventListener('pointerleave', hide);
        plot.addEventListener('blur', hide);
        let cur = n - 1;
        plot.addEventListener('keydown', e => {
            if (e.key === 'ArrowLeft') { cur = Math.max(0, cur - 1); show(cur); e.preventDefault(); }
            if (e.key === 'ArrowRight') { cur = Math.min(n - 1, cur + 1); show(cur); e.preventDefault(); }
        });
    }

    /* ---------- donut ---------- */
    function donut(parts, { center = '', label = '' } = {}) {
        const total = sum(parts.map(p => p.value));
        let offset = 25; // start at 12 o'clock
        const segs = parts.filter(p => p.value > 0).map(p => {
            const pct = (p.value / total) * 100;
            const seg = `<circle class="donut-seg ${p.cls}" cx="21" cy="21" r="15.915" fill="none" stroke-width="5" stroke-dasharray="${pct.toFixed(3)} ${(100 - pct).toFixed(3)}" stroke-dashoffset="${offset.toFixed(3)}"><title>${esc(p.label)}: ${fmt(p.value)}</title></circle>`;
            offset -= pct;
            return seg;
        }).join('');
        const legend = parts.map(p => `<li><i class="${p.cls}"></i><span>${esc(p.label)}</span><b>${fmt(p.value)}</b>${total ? `<small>${Math.round((p.value / total) * 100)}%</small>` : ''}</li>`).join('');
        return `<div class="donut-wrap">
            <div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="${esc(label)}"><circle cx="21" cy="21" r="15.915" fill="none" class="donut-bg" stroke-width="5"/>${segs}</svg>
            <div class="donut-center"><strong>${esc(center || fmt(total))}</strong><span>${esc(label)}</span></div></div>
            <ul class="legend">${legend}</ul></div>`;
    }

    /* ---------- horizontal bars ---------- */
    function bars(items, { max, cls = 's1', href } = {}) {
        if (!items.length) return '<p class="muted mb-0">Nothing to show yet.</p>';
        const top = max || Math.max(1, ...items.map(i => i.value));
        return `<div class="hbars">${items.map((it, i) => {
            const inner = `<span class="hb-label" title="${esc(it.label)}">${esc(it.label)}</span><span class="hb-track"><i class="${it.cls || cls}" style="--w:${Math.max(2, (it.value / top) * 100).toFixed(1)}%;--d:${i * 60}ms"></i></span><span class="hb-val">${fmt(it.value)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>`;
            return it.href ? `<a class="hbar" href="${esc(it.href)}">${inner}</a>` : `<div class="hbar">${inner}</div>`;
        }).join('')}</div>`;
    }

    /* ---------- funnel ---------- */
    function funnel(steps) {
        const top = Math.max(1, steps[0] ? steps[0].value : 1);
        return `<ol class="funnel">${steps.map((s, i) => `<li style="--w:${Math.max(6, (s.value / top) * 100).toFixed(1)}%;--d:${i * 90}ms"><span class="fn-bar ${s.cls || 's1'}"><b>${fmt(s.value)}</b></span><span class="fn-label">${esc(s.label)}</span><small>${i === 0 ? 'all requests' : `${steps[i - 1].value ? Math.round((s.value / steps[i - 1].value) * 100) : 0}% of previous`}</small></li>`).join('')}</ol>`;
    }

    /* ---------- weekday columns ---------- */
    function weekdays(values) {
        const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const max = Math.max(1, ...values);
        const best = values.indexOf(Math.max(...values));
        return `<div class="cols">${values.map((v, i) => `<div class="col${i === best && v ? ' best' : ''}"><span class="col-val">${v}</span><span class="col-bar"><i style="--h:${Math.max(4, (v / max) * 100).toFixed(0)}%;--d:${i * 60}ms"></i></span><span class="col-day">${names[i]}</span></div>`).join('')}</div>`;
    }

    /* ---------- bring a dashboard to life ---------- */
    // Adds the entrance animation, starts the counters and wires every chart's tooltip.
    function enter(root, { animate = true } = {}) {
        root.classList.toggle('no-anim', !animate || reduced());
        requestAnimationFrame(() => root.classList.add('in'));
        root.querySelectorAll('[data-count]').forEach(el => countUp(el, el.dataset.count, { dec: Number(el.dataset.dec) || 0, suffix: el.dataset.suffix || '' }));
        root.querySelectorAll('.chart[data-chart]').forEach(wireChart);
    }

    const wire = root => root.querySelectorAll('.chart[data-chart]').forEach(wireChart);

    RV.dash = { wire, fmt, compact, sum, dayKey, lastDays, shortDay, ago, delta, deltaHTML, countUp, spark, area, donut, bars, funnel, weekdays, enter };
})();
