// ui/waiting.js: the client's waiting room. Quiet, warm, a little breathing exercise, and an optional mood check.
import { h, icon } from '../util.js';
import { CONFIG } from '../config.js';

const MOODS = [['😞', 'Very low'], ['😕', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];

export function waitingView({ session, onLeave, setArrival }) {
    const hostName = (session.peer && session.peer.name) || 'Your therapist';
    const status = h('p', { class: 'muted' }, `${hostName} will let you in shortly.`);
    const mood = h('div', { class: 'mood-row', role: 'radiogroup', 'aria-label': 'How are you feeling right now?' }, MOODS.map(([e, label], i) => h('button', { class: 'mood', 'aria-label': label, title: label, onclick: ev => {
        mood.querySelectorAll('.mood').forEach(b => b.classList.remove('is-on'));
        ev.currentTarget.classList.add('is-on');
        setArrival([1, 3, 5, 7, 10][i]);
    } }, e)));
    const el = h('div', { class: 'page narrow', style: { width: 'min(100% - 32px, 560px)' } },
        h('div', { class: 'card pad-lg calm' },
            h('div', { class: 'breath-orb', 'aria-hidden': 'true' }),
            h('div', { class: 'stack' }, h('h1', { style: { fontSize: '1.7rem' } }, 'You’re in the waiting room'), status),
            h('div', { class: 'stack', style: { width: '100%' } }, h('p', { class: 'small muted' }, 'How are you feeling right now? (optional)'), mood),
            h('div', { class: 'notice', style: { textAlign: 'left' } }, icon('bulb'), h('span', null, 'A few things that help: a quiet place, your camera at eye level, headphones if you have them. Take a slow breath in… and out.')),
            h('div', { class: 'row wrap', style: { justifyContent: 'center' } },
                h('button', { class: 'btn', onclick: onLeave }, icon('arrow-back'), 'Leave'))));
    const onState = () => { if (session.state === 'connecting') status.textContent = 'You’re in. Connecting you now…'; };
    session.addEventListener('state', onState);
    session.addEventListener('declined', () => { status.textContent = 'Your therapist could not take you in right now. Please check with them.'; });
    return { el, destroy: () => session.removeEventListener('state', onState) };
}
