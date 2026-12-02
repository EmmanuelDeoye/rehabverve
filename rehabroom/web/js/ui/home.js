// ui/home.js: the front door. Two big, obvious choices.
import { h, icon, normalizeRoomId, toast } from '../util.js';
import { recent, settings } from '../store.js';

const FEATURES = [
    ['lock-alt', 'Private by design', 'Not recorded. Video goes straight between the two of you.'],
    ['door-open', 'A calm waiting room', 'Your client waits peacefully until you let them in.'],
    ['heart', 'Take a moment', 'One tap to pause and breathe together.'],
    ['slider-alt', 'Therapy tools built in', 'Check-ins, PHQ-9 and GAD-7, notes, whiteboard, practice to send home.'],
    ['signal-3', 'Works on weak data', 'Data saver and audio-first when the network struggles.'],
    ['log-out-circle', 'Quick exit', 'Leave at once with Esc twice, for safety.']
];

export function homeView({ go, install }) {
    const code = h('input', { class: 'input code-input', placeholder: 'xxxx-xxxx-xx', 'aria-label': 'Session code or link', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'go' });
    const join = () => {
        const id = normalizeRoomId(code.value);
        if (!id) { toast('Enter the code or paste the link your therapist sent you.', { kind: 'warn', icon: 'error' }); code.focus(); return; }
        go(`#/join/${id}`);
    };
    code.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });

    const list = recent.list();
    const el = h('div', { class: 'stack-lg' },
        h('section', { class: 'hero' },
            h('h1', null, 'Therapy, ', h('span', null, 'face to face.')),
            h('p', null, 'A calm, private video room made for therapy sessions. No downloads, no accounts to fuss with. Works on any phone or computer.')),
        h('section', { class: 'choices' },
            h('div', { class: 'card choice' },
                h('div', { class: 'ico' }, icon('video')),
                h('div', null, h('h2', null, 'I’m the therapist'), h('p', { class: 'muted', style: { marginTop: '4px' } }, 'Create a private room and send your client the link.')),
                h('button', { class: 'btn btn--primary btn--lg btn--block', onclick: () => go('#/start') }, 'Start a session', icon('right-arrow-alt'))),
            h('div', { class: 'card choice' },
                h('div', { class: 'ico' }, icon('log-in-circle')),
                h('div', null, h('h2', null, 'I have a session code'), h('p', { class: 'muted', style: { marginTop: '4px' } }, 'Type the code, or paste the link you were sent.')),
                code,
                h('button', { class: 'btn btn--lg btn--block', onclick: join }, 'Join', icon('right-arrow-alt')))),
        list.length ? h('section', { class: 'recent' }, h('h3', null, 'Recent sessions'), h('div', { class: 'list' }, list.map(r => h('div', { class: 'list-item' },
            h('div', { class: 'avatar' }, icon(r.role === 'host' ? 'video' : 'user')),
            h('div', { class: 'grow' }, h('b', null, r.role === 'host' ? 'Your room' : 'Session'), h('div', { class: 'small muted' }, `${r.id} · ${new Date(r.at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`)),
            h('button', { class: 'btn btn--sm', onclick: () => go(r.role === 'host' ? `#/resume/${r.id}` : `#/join/${r.id}`) }, r.role === 'host' ? 'Reopen' : 'Rejoin'),
            h('button', { class: 'btn btn--sm btn--icon btn--ghost', 'aria-label': 'Remove', onclick: e => { recent.remove(r.id); e.currentTarget.closest('.list-item').remove(); } }, icon('x')))))) : null,
        h('section', { class: 'features' }, FEATURES.map(([ico, title, text]) => h('div', { class: 'feature' }, icon(ico), h('strong', null, title), h('span', null, text)))),
        install ? h('div', { class: 'center' }, install) : null);
    return { el };
}
