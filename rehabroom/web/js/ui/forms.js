// ui/forms.js: Start (therapist) and Join (client).
import { h, icon, newRoomId, normalizeRoomId, toast } from '../util.js';
import { settings } from '../store.js';

export function startView({ go, setPending }) {
    const name = h('input', { class: 'input', value: settings.get('name'), placeholder: 'e.g. Dr. Ada Okafor', maxlength: 60, autocomplete: 'name', 'aria-label': 'Your name' });
    let minutes = 50;
    const seg = h('div', { class: 'seg' }, [30, 45, 50, 60].map(m => h('label', null, h('input', { type: 'radio', name: 'mins', value: m, checked: m === minutes, onchange: () => { minutes = m; } }), h('span', null, `${m} min`))));
    const go2 = () => {
        const n = name.value.trim();
        if (n.length < 2) { toast('Please enter your name so your client sees who they are meeting.', { kind: 'warn', icon: 'error' }); name.focus(); return; }
        settings.set({ name: n });
        const id = newRoomId();
        setPending({ role: 'host', name: n, minutes, roomId: id });
        go(`#/check/${id}`);
    };
    name.addEventListener('keydown', e => { if (e.key === 'Enter') go2(); });
    const el = h('div', { class: 'card pad-lg stack-lg' },
        h('div', null, h('h1', { style: { fontSize: '1.7rem' } }, 'Start a session'), h('p', { class: 'muted', style: { marginTop: '6px' } }, 'We’ll make a private room. You choose when to let your client in.')),
        h('label', { class: 'field' }, h('span', null, 'Your name'), name),
        h('div', { class: 'field' }, h('span', null, 'Planned session length'), seg, h('p', { class: 'small muted' }, 'A soft chime tells you both when 5 minutes remain. The call never cuts off on its own.')),
        h('button', { class: 'btn btn--primary btn--lg btn--block', onclick: go2 }, 'Continue', icon('right-arrow-alt')),
        h('button', { class: 'btn btn--ghost btn--block', onclick: () => go('#/') }, 'Back'));
    queueMicrotask(() => name.focus());
    return { el };
}

export function joinView({ go, setPending, code: initial }) {
    const id0 = initial ? normalizeRoomId(initial) : '';
    const code = h('input', { class: 'input code-input', value: id0, placeholder: 'xxxx-xxxx-xx', 'aria-label': 'Session code', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    const name = h('input', { class: 'input', value: settings.get('name'), placeholder: 'Your first name', maxlength: 60, autocomplete: 'given-name', 'aria-label': 'Your name' });
    const go2 = () => {
        const id = normalizeRoomId(code.value);
        if (!id) { toast('That code does not look right. It has 10 letters and numbers.', { kind: 'warn', icon: 'error' }); code.focus(); return; }
        const n = name.value.trim();
        if (n.length < 1) { toast('Please tell your therapist your name.', { kind: 'warn', icon: 'error' }); name.focus(); return; }
        settings.set({ name: n });
        setPending({ role: 'guest', name: n, roomId: id });
        go(`#/check/${id}`);
    };
    [code, name].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go2(); }));
    const el = h('div', { class: 'card pad-lg stack-lg' },
        h('div', null, h('h1', { style: { fontSize: '1.7rem' } }, 'Join your session'), h('p', { class: 'muted', style: { marginTop: '6px' } }, 'You’ll wait in a private waiting room until your therapist lets you in.')),
        h('label', { class: 'field' }, h('span', null, 'Session code'), code),
        h('label', { class: 'field' }, h('span', null, 'Your name'), name),
        h('button', { class: 'btn btn--primary btn--lg btn--block', onclick: go2 }, 'Continue', icon('right-arrow-alt')),
        h('button', { class: 'btn btn--ghost btn--block', onclick: () => go('#/') }, 'Back'));
    queueMicrotask(() => (id0 ? name : code).focus());
    return { el };
}
