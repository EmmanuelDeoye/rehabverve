// ui/summary.js: after the session. The therapist gets a private summary; the client gets their practice and next steps.
import { h, icon, mmss, download, confirmDialog, toast } from '../util.js';
import { records, recent } from '../store.js';
import { CONFIG } from '../config.js';
import { SCALES } from '../tools/scales.js';
import { chart } from './panels.js';

const FEEL = [['😞', 'Not great'], ['😕', 'So-so'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];

function report(rec) {
    const when = rec.startedAt ? new Date(rec.startedAt).toLocaleString() : new Date().toLocaleString();
    const dur = rec.startedAt && rec.endedAt ? mmss((rec.endedAt - rec.startedAt) / 1000) : '–';
    const lines = [`RehabRoom session summary`, `${when} · ${dur}${rec.peerName ? ` · with ${rec.peerName}` : ''}`, ''];
    if ((rec.checkins || []).length) { lines.push('Check-ins'); rec.checkins.forEach(c => lines.push(`  ${new Date(c.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}  ${c.label}: ${c.value}`)); lines.push(''); }
    if ((rec.scales || []).length) { lines.push('Questionnaires'); rec.scales.forEach(s => lines.push(`  ${(SCALES[s.scale] || {}).name || s.scale}: ${s.total}/${s.max} (${s.band})${s.flag ? '  *item 9 answered*' : ''}`)); lines.push(''); }
    if (rec.notes) { lines.push('Notes', rec.notes, ''); }
    if ((rec.homework || []).length) { lines.push('Practice sent'); rec.homework.forEach(x => lines.push(`  ${x.title}\n  ${x.text}`)); }
    return lines.join('\n');
}

export function summaryView({ roomId, role, go }) {
    const rid = `${roomId}.${role}`;
    const rec = records.load(rid);
    if (!rec) return { el: h('div', { class: 'card pad-lg stack center' }, h('h1', { style: { fontSize: '1.6rem' } }, 'Nothing to show'), h('p', { class: 'muted' }, 'This session’s summary is not on this device.'), h('button', { class: 'btn btn--primary', onclick: () => go('#/') }, 'Back home')) };
    const host = rec.role === 'host';
    const dur = rec.startedAt && rec.endedAt ? (rec.endedAt - rec.startedAt) / 1000 : 0;

    const remove = async () => {
        if (!(await confirmDialog({ title: 'Delete this session’s data?', text: 'Notes, check-ins and practice kept on this device will be removed. This cannot be undone.', ok: 'Delete', danger: true }))) return;
        records.remove(rid); recent.remove(roomId); toast('Deleted from this device'); go('#/');
    };

    if (host) {
        const notes = h('textarea', { class: 'textarea notes-area', 'aria-label': 'Session notes' });
        notes.value = rec.notes || '';
        let t;
        notes.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => records.update(rid, r => { r.notes = notes.value; }), 300); });
        const checkins = (rec.checkins || []).filter(c => typeof c.value === 'number');
        const el = h('div', { class: 'stack-lg' },
            h('div', null, h('h1', { style: { fontSize: '1.8rem' } }, 'Session complete'), h('p', { class: 'muted', style: { marginTop: '4px' } }, 'Private to you, saved on this device only.')),
            h('div', { class: 'stat-grid' },
                h('div', { class: 'stat' }, h('b', null, dur ? mmss(dur) : '–'), h('span', null, 'Time together')),
                h('div', { class: 'stat' }, h('b', null, checkins.length), h('span', null, 'Check-ins')),
                h('div', { class: 'stat' }, h('b', null, (rec.scales || []).length), h('span', null, 'Questionnaires')),
                h('div', { class: 'stat' }, h('b', null, rec.helpRequests || 0), h('span', null, 'Support requests'))),
            checkins.length ? h('div', { class: 'card stack' }, h('h3', null, 'How they felt during the session'), chart(checkins.map(c => ({ value: c.value })), 560, 160), h('div', { class: 'small muted' }, checkins.map(c => `${c.label}: ${c.value}`).join(' · '))) : null,
            (rec.scales || []).length ? h('div', { class: 'card stack' }, h('h3', null, 'Questionnaires'), ...rec.scales.map(s => h('div', { class: 'score' }, h('b', null, `${s.total}/${s.max}`), h('div', { class: 'grow' }, h('b', null, (SCALES[s.scale] || {}).name || s.scale), h('div', { class: 'small muted' }, s.band)), s.flag ? h('span', { class: 'badge warn' }, icon('error'), 'Item 9') : null))) : null,
            h('div', { class: 'card stack' }, h('h3', null, 'Notes'), notes),
            (rec.homework || []).length ? h('div', { class: 'card stack' }, h('h3', null, 'Practice you sent'), ...rec.homework.map(x => h('div', { class: 'hw-card' }, h('h4', null, x.title), h('p', null, x.text)))) : null,
            h('div', { class: 'row wrap' },
                h('button', { class: 'btn btn--primary', onclick: () => { records.update(rid, r => { r.notes = notes.value; }); download(`rehabroom-${roomId}.txt`, report({ ...rec, notes: notes.value })); } }, icon('download'), 'Save summary'),
                h('button', { class: 'btn', onclick: () => go('#/start') }, icon('video'), 'New session'),
                h('button', { class: 'btn btn--ghost', onclick: () => go('#/') }, 'Home'),
                h('button', { class: 'btn btn--ghost', onclick: remove }, icon('trash'), 'Delete data')));
        return { el };
    }

    let feeling = rec.feedback;
    const faces = h('div', { class: 'mood-row' }, FEEL.map(([e, label], i) => h('button', { class: `mood ${feeling === i ? 'is-on' : ''}`, 'aria-label': label, title: label, onclick: ev => { feeling = i; faces.querySelectorAll('.mood').forEach(b => b.classList.remove('is-on')); ev.currentTarget.classList.add('is-on'); records.update(rid, r => { r.feedback = i; }); toast('Thank you'); } }, e)));
    const el = h('div', { class: 'stack-lg' },
        h('div', { class: 'center stack' }, h('div', { class: 'breath-orb', style: { width: '96px', height: '96px', margin: '0 auto' }, 'aria-hidden': 'true' }), h('h1', { style: { fontSize: '1.8rem' } }, 'Well done for showing up'), h('p', { class: 'muted' }, dur ? `You spent ${mmss(dur)} looking after yourself today.` : 'Taking time for yourself matters.')),
        h('div', { class: 'card stack center' }, h('h3', null, 'How are you feeling now?'), faces),
        (rec.homework || []).length ? h('div', { class: 'card stack' }, h('h3', null, 'From your therapist'), ...rec.homework.map(x => h('div', { class: 'hw-card' }, h('h4', null, x.title), h('p', null, x.text), h('button', { class: 'btn btn--sm', onclick: () => download(`${(x.title || 'practice').replace(/[^\w]+/g, '-').toLowerCase()}.txt`, `${x.title}\n\n${x.text}`) }, icon('download'), 'Save')))) : null,
        h('div', { class: 'card stack' }, h('h3', null, 'If things feel hard before your next session'),
            ...CONFIG.helplines.map(l => h('a', { class: 'list-item', href: `tel:${l.tel}`, style: { color: 'var(--text)', textDecoration: 'none', fontWeight: 700 } }, icon('phone-call'), h('div', { class: 'grow' }, `${l.name}: ${l.tel}`, l.note ? h('div', { class: 'small muted', style: { fontWeight: 500 } }, l.note) : null)))),
        h('div', { class: 'row wrap', style: { justifyContent: 'center' } },
            h('a', { class: 'btn btn--primary', href: CONFIG.bookUrl, target: '_blank', rel: 'noopener' }, icon('calendar-plus'), 'Book your next session'),
            h('button', { class: 'btn', onclick: () => go('#/') }, 'Home'),
            h('button', { class: 'btn btn--ghost', onclick: remove }, icon('trash'), 'Delete data')));
    return { el };
}
