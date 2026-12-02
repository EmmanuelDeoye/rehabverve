// tools/moment.js: "Take a moment", guided breathing and 5-4-3-2-1 grounding.
// Both people see the same calm screen at the same time. Either person can start it or end it.
import { h, icon, clear } from '../util.js';

export const PATTERNS = {
    calm: { name: 'Calm breathing', hint: 'In for 4, out for 6', steps: [['Breathe in', 4], ['Breathe out', 6]] },
    box: { name: 'Box breathing', hint: 'In 4, hold 4, out 4, hold 4', steps: [['Breathe in', 4], ['Hold', 4], ['Breathe out', 4], ['Hold', 4]] },
    relax: { name: '4-7-8 breathing', hint: 'In 4, hold 7, out 8', steps: [['Breathe in', 4], ['Hold', 7], ['Breathe out', 8]] }
};
const GROUND = [
    ['5', 'things you can see'],
    ['4', 'things you can feel or touch'],
    ['3', 'things you can hear'],
    ['2', 'things you can smell'],
    ['1', 'thing you can taste']
];

export class Moment {
    constructor(session, stage) {
        this.session = session;
        this.stage = stage;
        this.node = null;
        this.timers = [];
        this.mode = null;
        session.addEventListener('data', e => this.#onData(e.detail.msg));
    }

    get active() { return !!this.mode; }

    #onData(msg) {
        if (msg.t !== 'moment') return;
        if (!msg.on) { this.stop(false); return; }
        this.start(msg.mode, { pattern: msg.pattern, step: msg.step, by: 'peer' }, false);
    }

    // mode: 'pause' | 'breathe' | 'ground'
    start(mode, opts = {}, broadcast = true) {
        this.stop(false);
        this.mode = mode;
        this.opts = opts;
        if (broadcast) this.session.send('moment', { on: true, mode, pattern: opts.pattern, step: opts.step });
        this.node = h('div', { class: 'overlay', role: 'dialog', 'aria-label': 'Take a moment' });
        this.stage.append(this.node);
        if (mode === 'ground') this.#ground(opts.step || 0);
        else this.#breathe(mode === 'pause' ? 'calm' : opts.pattern || 'calm', mode === 'pause');
    }

    stop(broadcast = true) {
        this.timers.forEach(clearTimeout);
        this.timers = [];
        if (this.node) { this.node.remove(); this.node = null; }
        const was = this.mode;
        this.mode = null;
        if (was && broadcast) this.session.send('moment', { on: false });
    }

    #close() { return h('button', { class: 'btn btn--primary', onclick: () => this.stop(true) }, icon('check'), 'I feel ready to continue'); }

    #breathe(patternKey, isPause) {
        const pattern = PATTERNS[patternKey] || PATTERNS.calm;
        const label = h('b', null, '');
        const orb = h('div', { class: 'orb' }, label);
        const title = h('h2', null, isPause ? 'Let’s take a moment together' : pattern.name);
        const sub = h('p', null, isPause ? 'No rush. Follow the circle and breathe with it. Your session is paused.' : pattern.hint);
        clear(this.node);
        this.node.append(title, orb, sub, h('div', { class: 'row wrap' }, this.#close()));
        let i = 0;
        const step = () => {
            if (!this.node) return;
            const [text, secs] = pattern.steps[i % pattern.steps.length];
            label.textContent = text;
            orb.style.setProperty('--dur', `${secs}s`);
            // the circle grows while breathing in, stays while holding, shrinks while breathing out
            if (/in/i.test(text)) orb.classList.add('big'); else if (/out/i.test(text)) orb.classList.remove('big');
            i++;
            this.timers.push(setTimeout(step, secs * 1000));
        };
        requestAnimationFrame(step);
    }

    #ground(index) {
        const [n, what] = GROUND[Math.min(index, GROUND.length - 1)];
        const last = index >= GROUND.length - 1;
        clear(this.node);
        this.node.append(
            h('h2', null, 'Grounding: 5-4-3-2-1'),
            h('div', { class: 'ground-step' }, h('div', { class: 'n' }, n), h('p', null, `Name ${n} ${what}.`)),
            h('p', { class: 'small' }, 'Take your time. Say them out loud or silently.'),
            h('div', { class: 'row wrap' },
                last ? this.#close() : h('button', { class: 'btn btn--primary', onclick: () => this.start('ground', { step: index + 1 }, true) }, 'Next', icon('right-arrow-alt')),
                h('button', { class: 'btn', onclick: () => this.stop(true) }, 'Stop'))
        );
    }
}
