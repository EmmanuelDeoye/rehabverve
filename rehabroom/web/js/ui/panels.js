// ui/panels.js: the tabs of the side panel. Therapist: Waiting room, Notes, Check-in, Scales, Board, Chat, Send.
// Client: Chat, Support, For you. Each builder returns { el, onShow? }.
import { h, icon, mmss, copyText, download, svg } from '../util.js';
import { CONFIG } from '../config.js';
import { PATTERNS } from '../tools/moment.js';
import { SCALES, OPTIONS, score } from '../tools/scales.js';

const fmtClock = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/* ---------- Waiting room (therapist) ---------- */
export function waitingPanel(ctx) {
    const { session } = ctx;
    const list = h('div', { class: 'list' });
    const url = ctx.shareUrl;
    const render = () => {
        list.replaceChildren();
        if (!session.lobby.length) { list.append(h('p', { class: 'muted small' }, 'Nobody is waiting yet. Send your client the link below.')); return; }
        session.lobby.forEach(l => list.append(h('div', { class: 'list-item' },
            h('div', { class: 'avatar' }, (l.name || '?').slice(0, 1).toUpperCase()),
            h('div', { class: 'grow' }, h('b', null, l.name || 'Guest'), h('div', { class: 'small muted' }, `Waiting since ${l.at ? fmtClock(l.at) : 'now'}`)),
            h('button', { class: 'btn btn--sm btn--primary', onclick: () => session.admit(l.uid) }, 'Admit'),
            h('button', { class: 'btn btn--sm btn--icon', 'aria-label': 'Decline', onclick: () => session.decline(l.uid) }, icon('x')))));
    };
    session.addEventListener('lobby', render);
    render();
    const el = h('div', { class: 'stack' },
        h('h3', null, 'Waiting room'),
        list,
        h('hr', { class: 'hr' }),
        h('h3', null, 'Invite your client'),
        h('div', { class: 'card inset', style: { padding: '14px', wordBreak: 'break-all' } }, h('b', { style: { fontFamily: 'var(--font-display)', letterSpacing: '.08em' } }, session.roomId), h('div', { class: 'small muted' }, url)),
        h('div', { class: 'row wrap' },
            h('button', { class: 'btn btn--sm', onclick: async () => { ctx.toast(await copyText(url) ? 'Link copied' : 'Copy failed'); } }, icon('copy'), 'Copy link'),
            h('button', { class: 'btn btn--sm', onclick: () => ctx.share(url) }, icon('share-alt'), 'Share'),
            h('a', { class: 'btn btn--sm', href: `https://wa.me/?text=${encodeURIComponent(`Your RehabRoom session link: ${url}`)}`, target: '_blank', rel: 'noopener' }, icon('whatsapp', 'bx bxl-whatsapp'), 'WhatsApp')),
        h('p', { class: 'small muted' }, 'Your client waits in a private waiting room until you admit them. Only one person can join: sessions are one-to-one.'));
    return { el };
}

/* ---------- Notes (therapist) ---------- */
const TEMPLATES = {
    SOAP: 'Subjective:\n\nObjective:\n\nAssessment:\n\nPlan:\n',
    DAP: 'Data:\n\nAssessment:\n\nPlan:\n',
    BIRP: 'Behaviour:\n\nIntervention:\n\nResponse:\n\nPlan:\n'
};
export function notesPanel(ctx) {
    const { session } = ctx;
    const area = h('textarea', { class: 'textarea notes-area', placeholder: 'Private notes. Only you can see them. They stay on this device.', 'aria-label': 'Session notes' });
    area.value = session.record.notes || '';
    let timer;
    area.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => session.setNotes(area.value), 400); });
    const insert = text => { area.value = (area.value ? area.value.replace(/\s*$/, '\n\n') : '') + text; session.setNotes(area.value); area.focus(); };
    const el = h('div', { class: 'stack' },
        h('h3', null, 'Session notes'),
        h('div', { class: 'row wrap' }, Object.entries(TEMPLATES).map(([name, text]) => h('button', { class: 'chip', onclick: () => insert(text) }, name))),
        area,
        h('div', { class: 'row wrap' },
            h('button', { class: 'btn btn--sm', onclick: () => download(`session-notes-${session.roomId}.txt`, `${session.peer ? session.peer.name : 'Client'} · ${new Date().toLocaleString()}\n\n${area.value}`) }, icon('download'), 'Save as text')),
        h('p', { class: 'small muted' }, 'Notes are saved on this device only and are never sent to the client or to RehabVerve.'));
    return { el };
}

/* ---------- Check-in (therapist) ---------- */
const PRESETS = [
    ['How distressed do you feel right now?', 'Distress (0 = calm, 10 = worst)'],
    ['How is your mood right now?', 'Mood (0 = very low, 10 = very good)'],
    ['How strong is the urge right now?', 'Urge strength (0 = none, 10 = very strong)'],
    ['How safe do you feel right now?', 'Feeling safe (0 = not safe, 10 = very safe)']
];
export function chart(points, w = 300, hgt = 130) {
    const pad = 22;
    const n = points.length;
    const el = svg('svg', { viewBox: `0 0 ${w} ${hgt}`, class: 'chart', role: 'img', 'aria-label': 'Check-in scores over time' },
        svg('defs', null, svg('linearGradient', { id: 'rrGrad', x1: 0, x2: 1 }, svg('stop', { offset: 0, 'stop-color': '#22d3ee' }), svg('stop', { offset: 1, 'stop-color': '#34d399' }))));
    [0, 5, 10].forEach(v => {
        const y = hgt - pad - (v / 10) * (hgt - pad * 2);
        el.append(svg('line', { class: 'grid', x1: pad, x2: w - 8, y1: y, y2: y }), svg('text', { x: 2, y: y + 4 }, v));
    });
    if (!n) return el;
    const xy = (p, i) => [pad + (n === 1 ? (w - pad - 8) / 2 : (i / (n - 1)) * (w - pad - 16)), hgt - pad - (Number(p.value) / 10) * (hgt - pad * 2)];
    if (n > 1) el.append(svg('polyline', { class: 'line', points: points.map((p, i) => xy(p, i).join(',')).join(' ') }));
    points.forEach((p, i) => { const [x, y] = xy(p, i); el.append(svg('circle', { class: 'pt', cx: x, cy: y, r: 5 })); });
    return el;
}
export function checkinPanel(ctx) {
    const { session } = ctx;
    const history = h('div', { class: 'stack' });
    const custom = h('input', { class: 'input', placeholder: 'Or write your own question…', maxlength: 120, 'aria-label': 'Custom check-in question' });
    const draw = () => {
        history.replaceChildren();
        const rows = (session.record.checkins || []).filter(c => typeof c.value === 'number');
        if (!rows.length) { history.append(h('p', { class: 'muted small' }, 'Answers will appear here, and in the summary at the end.')); return; }
        history.append(chart(rows.map(r => ({ value: r.value }))), ...rows.slice(-6).reverse().map(r => h('div', { class: 'list-item' }, h('b', { style: { fontFamily: 'var(--font-display)', fontSize: '1.2rem', minWidth: '28px' } }, r.value), h('div', { class: 'grow small' }, r.label), h('span', { class: 'small muted' }, fmtClock(r.at)))));
    };
    ctx.onCheckin = draw;
    draw();
    const ask = (question, label) => { const id = Math.random().toString(36).slice(2, 8); ctx.pendingAsk = { id, label: label || question }; session.send('ask', { id, question }); ctx.toast('Sent to your client'); };
    const el = h('div', { class: 'stack' },
        h('h3', null, 'Ask for a rating'),
        h('p', { class: 'small muted' }, 'Your client answers with a slider from 0 to 10. A quick, gentle way to track how they feel across the session.'),
        h('div', { class: 'list' }, PRESETS.map(([q, label]) => h('button', { class: 'tool', style: { gridTemplateColumns: 'auto 1fr' }, onclick: () => ask(q, label) }, icon('slider-alt'), h('div', null, h('b', null, q), h('span', { class: 'small' }, label))))),
        h('div', { class: 'row' }, custom, h('button', { class: 'btn btn--primary btn--icon', 'aria-label': 'Send question', onclick: () => { if (custom.value.trim()) { ask(custom.value.trim()); custom.value = ''; } } }, icon('send'))),
        h('hr', { class: 'hr' }), h('h3', null, 'This session'), history);
    return { el };
}

/* ---------- Scales (therapist) ---------- */
export function scalesPanel(ctx) {
    const { session } = ctx;
    const results = h('div', { class: 'stack' });
    const draw = () => {
        results.replaceChildren();
        const rows = session.record.scales || [];
        if (!rows.length) { results.append(h('p', { class: 'muted small' }, 'Results appear here when your client finishes. Only you see the scores.')); return; }
        rows.slice().reverse().forEach(r => results.append(h('div', { class: 'score' },
            h('b', null, `${r.total}/${r.max}`), h('div', { class: 'grow' }, h('b', null, SCALES[r.scale] ? SCALES[r.scale].name : r.scale), h('div', { class: 'small muted' }, r.band)),
            r.flag ? h('span', { class: 'badge warn' }, icon('error'), 'Item 9') : null)));
    };
    ctx.onScale = draw;
    draw();
    const el = h('div', { class: 'stack' },
        h('h3', null, 'Send a questionnaire'),
        h('p', { class: 'small muted' }, 'The client fills it in on their screen. You see the score. These are screening tools to support your clinical judgement, not a diagnosis.'),
        h('div', { class: 'tool-grid' }, Object.values(SCALES).map(s => h('button', { class: 'tool', onclick: () => { session.send('scale', { id: s.id }); ctx.toast(`${s.name} sent`); } }, icon('clipboard'), h('b', null, s.name), h('span', null, `${s.topic} · ${s.items.length} questions`)))),
        h('hr', { class: 'hr' }), h('h3', null, 'Results'), results,
        h('p', { class: 'small muted' }, 'PHQ-9 and GAD-7 were developed by Drs Spitzer, Williams, Kroenke and colleagues, with an educational grant from Pfizer Inc., and are free to use.'));
    return { el };
}

/* ---------- Questionnaire form shown to the client ---------- */
export function scaleForm(scaleId, onSubmit, onSkip) {
    const s = SCALES[scaleId];
    const answers = new Array(s.items.length).fill(null);
    const submit = h('button', { class: 'btn btn--primary btn--block', disabled: true, onclick: () => onSubmit(answers) }, 'Send to my therapist');
    const update = () => { submit.disabled = answers.some(a => a === null); };
    return h('div', { class: 'modal-card', style: { width: 'min(100%, 580px)', textAlign: 'left', maxHeight: '100%' } },
        h('h2', null, `${s.name}: ${s.topic} check`),
        h('p', { class: 'muted small' }, s.intro),
        ...s.items.map((text, i) => h('div', { class: 'q' }, h('p', null, `${i + 1}. ${text}`),
            h('div', { class: 'opts', role: 'radiogroup' }, OPTIONS.map((label, v) => h('label', { class: 'opt' }, h('input', { type: 'radio', name: `q${i}`, onchange: () => { answers[i] = v; update(); } }), h('span', null, label)))))),
        submit,
        h('button', { class: 'btn btn--ghost btn--block', onclick: onSkip }, 'Not now'),
        h('p', { class: 'small muted center' }, 'Your answers go only to your therapist.'));
}

/* ---------- Board ---------- */
export function boardPanel(ctx) { return { el: h('div', { class: 'stack' }, h('h3', null, 'Whiteboard'), ctx.board.render(), h('p', { class: 'small muted' }, 'Both of you can draw. Nothing is stored.')) }; }

/* ---------- Chat ---------- */
export function chatPanel(ctx) {
    const { session } = ctx;
    const log = h('div', { class: 'chat-log', 'aria-live': 'polite' });
    const input = h('input', { class: 'input', placeholder: 'Type a message…', maxlength: 500, 'aria-label': 'Message' });
    const add = (text, mine, at = Date.now()) => {
        log.append(h('div', { class: `msg ${mine ? 'me' : ''}` }, text, h('small', null, fmtClock(at))));
        log.scrollTop = log.scrollHeight;
    };
    (ctx.chatLog || []).forEach(m => add(m.text, m.mine, m.at));
    ctx.onChat = (text, mine) => add(text, mine);
    const send = () => { const text = input.value.trim(); if (!text) return; session.send('chat', { text }); ctx.chatLog.push({ text, mine: true, at: Date.now() }); add(text, true); input.value = ''; };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
    const el = h('div', { class: 'chat' }, log, h('div', { class: 'chat-form' }, input, h('button', { class: 'btn btn--primary btn--icon', 'aria-label': 'Send', onclick: send }, icon('send'))));
    return { el, onShow: () => { log.scrollTop = log.scrollHeight; input.focus({ preventScroll: true }); } };
}

/* ---------- Send homework (therapist) ---------- */
export function homeworkSendPanel(ctx) {
    const { session } = ctx;
    const title = h('input', { class: 'input', placeholder: 'Title, e.g. Daily breathing practice', maxlength: 80, 'aria-label': 'Homework title' });
    const text = h('textarea', { class: 'textarea', placeholder: 'What would you like your client to try before the next session?', maxlength: 1500, 'aria-label': 'Homework details' });
    const sent = h('div', { class: 'stack' });
    const draw = () => { sent.replaceChildren(...(session.record.homework || []).slice().reverse().map(x => h('div', { class: 'hw-card' }, h('h4', null, x.title), h('p', null, x.text)))); };
    draw();
    const el = h('div', { class: 'stack' },
        h('h3', null, 'Send practice for later'),
        h('p', { class: 'small muted' }, 'Your client receives it on screen and can save it to keep. It also appears in your summary.'),
        title, text,
        h('button', { class: 'btn btn--primary btn--block', onclick: () => {
            if (!title.value.trim() && !text.value.trim()) return;
            const entry = { title: title.value.trim() || 'Practice for this week', text: text.value.trim() };
            session.send('homework', entry);
            session.addHomework(entry);
            title.value = ''; text.value = ''; draw(); ctx.toast('Sent to your client');
        } }, icon('send'), 'Send'),
        sent);
    return { el };
}

/* ---------- Support (client) ---------- */
export function supportPanel(ctx) {
    const { session } = ctx;
    const el = h('div', { class: 'stack' },
        h('h3', null, 'Look after yourself'),
        h('div', { class: 'tool-grid' },
            h('button', { class: 'tool', onclick: () => ctx.moment.start('pause') }, icon('heart'), h('b', null, 'Take a moment'), h('span', null, 'Pause together and breathe')),
            h('button', { class: 'tool', onclick: () => ctx.moment.start('breathe', { pattern: 'calm' }) }, icon('wind'), h('b', null, 'Breathing'), h('span', null, PATTERNS.calm.hint)),
            h('button', { class: 'tool', onclick: () => ctx.moment.start('ground') }, icon('leaf'), h('b', null, 'Grounding'), h('span', null, '5-4-3-2-1 senses')),
            h('button', { class: 'tool', onclick: () => ctx.togglePrivacy() }, icon('hide'), h('b', null, 'Hide my video'), h('span', null, 'Blur yourself on screen'))),
        h('hr', { class: 'hr' }),
        h('h3', null, 'I need help'),
        h('div', { class: 'help-card' },
            h('button', { class: 'btn btn--block', onclick: () => { session.send('help'); ctx.toast('Your therapist has been told', { icon: 'check-circle' }); session.save(r => { r.helpRequests = (r.helpRequests || 0) + 1; }); } }, icon('support'), 'Tell my therapist I am struggling'),
            ...CONFIG.helplines.map(l => h('a', { class: 'line', href: `tel:${l.tel}` }, icon('phone-call'), h('div', null, h('div', null, `${l.name}: ${l.tel}`), l.note ? h('div', { class: 'small muted', style: { fontWeight: 500 } }, l.note) : null))),
            h('p', { class: 'small muted' }, 'If you are in danger, call emergency services now.')),
        h('hr', { class: 'hr' }),
        h('button', { class: 'btn btn--block', onclick: () => ctx.quickExit() }, icon('log-out-circle'), 'Quick exit'),
        h('p', { class: 'small muted' }, 'Quick exit closes the session at once and clears what this device kept. You can also press Esc twice.'));
    return { el };
}

/* ---------- For you: practice from the therapist (client) ---------- */
export function forYouPanel(ctx) {
    const { session } = ctx;
    const list = h('div', { class: 'stack' });
    const draw = () => {
        list.replaceChildren();
        const rows = session.record.homework || [];
        if (!rows.length) { list.append(h('p', { class: 'muted small' }, 'Anything your therapist sends you appears here. You can save it to keep.')); return; }
        rows.slice().reverse().forEach(x => list.append(h('div', { class: 'hw-card' }, h('h4', null, x.title), h('p', null, x.text),
            h('button', { class: 'btn btn--sm', onclick: () => download(`${(x.title || 'practice').replace(/[^\w]+/g, '-').toLowerCase()}.txt`, `${x.title}\n\n${x.text}`) }, icon('download'), 'Save'))));
    };
    ctx.onHomework = draw;
    draw();
    return { el: h('div', { class: 'stack' }, h('h3', null, 'For you'), list) };
}
