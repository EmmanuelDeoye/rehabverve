// tools/captions.js: live captions. Each device listens to its own microphone with the browser's speech
// recognition and sends the words to the other person, who sees them over the video. Nothing is recorded or stored.
import { h, clear } from '../util.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const captionsSupported = () => !!SR;

export class Captions {
    constructor(session, stage) {
        this.session = session;
        this.box = h('div', { class: 'captions', 'aria-live': 'polite' });
        stage.append(this.box);
        this.on = false;
        this.timer = null;
        session.addEventListener('data', e => { const m = e.detail.msg; if (m.t === 'cap') this.#show(m.text, m.final); });
    }
    #show(text, final) {
        if (!this.on) return;
        clear(this.box);
        if (text) this.box.append(h('p', null, text));
        clearTimeout(this.timer);
        this.timer = setTimeout(() => clear(this.box), final ? 4500 : 7000);
    }
    start() {
        this.on = true;
        if (!SR || this.rec) return;
        const rec = (this.rec = new SR());
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = navigator.language || 'en-NG';
        rec.onresult = e => {
            const res = e.results[e.results.length - 1];
            this.session.send('cap', { text: res[0].transcript.trim().slice(0, 240), final: res.isFinal });
        };
        rec.onend = () => { if (this.on && this.rec === rec) { try { rec.start(); } catch (err) { /* already running */ } } };
        rec.onerror = () => {};
        try { rec.start(); } catch (e) { /* needs a tap first */ }
    }
    stop() {
        this.on = false;
        clear(this.box);
        if (this.rec) { const r = this.rec; this.rec = null; try { r.onend = null; r.stop(); } catch (e) { /* ignore */ } }
    }
}
