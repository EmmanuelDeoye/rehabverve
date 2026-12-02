// tools/board.js: a shared whiteboard. Both people can draw; strokes travel over the call's data channel.
import { h, icon } from '../util.js';

const COLORS = ['#0a8aa3', '#12a373', '#6a4bd6', '#e11d48', '#f59e0b', '#1f2a3d'];
const MAX_SEGMENTS = 8000;

export class Board {
    constructor(session) {
        this.session = session;
        this.segs = [];          // [x1, y1, x2, y2, color, width, erase] with x, y from 0 to 1
        this.color = COLORS[0];
        this.erase = false;
        this.pending = [];
        session.addEventListener('data', e => this.#onData(e.detail.msg));
    }

    #onData(msg) {
        if (msg.t === 'board' && Array.isArray(msg.s)) { msg.s.forEach(s => this.#add(s)); this.#redraw(); this.#badge(); }
        else if (msg.t === 'board-clear') { this.segs = []; this.#redraw(); this.#badge(); }
    }
    #badge() { if (this.onRemote) this.onRemote(); }
    #add(s) { this.segs.push(s); if (this.segs.length > MAX_SEGMENTS) this.segs.shift(); }

    #drawSeg(ctx, s, w, hgt) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = (s[5] || 3) * (w / 600);
        if (s[6]) { ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; ctx.lineWidth *= 5; } else ctx.strokeStyle = s[4];
        ctx.beginPath(); ctx.moveTo(s[0] * w, s[1] * hgt); ctx.lineTo(s[2] * w, s[3] * hgt); ctx.stroke();
        ctx.restore();
    }
    #redraw() {
        if (!this.canvas) return;
        const { width, height } = this.canvas;
        const ctx = this.canvas.getContext('2d');
        ctx.clearRect(0, 0, width, height);
        this.segs.forEach(s => this.#drawSeg(ctx, s, width, height));
    }
    #fit() {
        const r = this.wrap.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(10, Math.round(r.width * dpr)), hgt = Math.max(10, Math.round(r.height * dpr));
        if (this.canvas.width !== w || this.canvas.height !== hgt) { this.canvas.width = w; this.canvas.height = hgt; this.#redraw(); }
    }

    #flush() {
        if (this.pending.length) { this.session.send('board', { s: this.pending }); this.pending = []; }
        this.flushTimer = null;
    }

    // The panel's content. Call again when the tab is re-opened; strokes are kept.
    render() {
        this.canvas = h('canvas', { 'aria-label': 'Shared whiteboard' });
        this.wrap = h('div', { class: 'board-wrap' }, this.canvas);
        const swatches = h('div', { class: 'swatches' }, COLORS.map(c => h('button', {
            class: `sw ${c === this.color && !this.erase ? 'is-on' : ''}`, style: { background: c }, 'aria-label': `Pen colour ${c}`,
            onclick: e => { this.color = c; this.erase = false; this.#syncTools(swatches, eraser, e.currentTarget); }
        })));
        const eraser = h('button', { class: `btn btn--sm btn--icon ${this.erase ? 'is-on' : ''}`, 'aria-label': 'Eraser', onclick: () => { this.erase = !this.erase; this.#syncTools(swatches, eraser); } }, icon('eraser'));
        const clearBtn = h('button', { class: 'btn btn--sm', onclick: () => { this.segs = []; this.#redraw(); this.session.send('board-clear'); } }, icon('trash'), 'Clear');
        const save = h('button', { class: 'btn btn--sm', onclick: () => this.#save() }, icon('image'), 'Save');
        const box = h('div', { class: 'stack' }, h('div', { class: 'row wrap' }, swatches, eraser), this.wrap, h('div', { class: 'row wrap' }, clearBtn, save));
        queueMicrotask(() => { this.#fit(); this.#bind(); });
        new ResizeObserver(() => this.#fit()).observe(this.wrap);
        return box;
    }
    #syncTools(swatches, eraser) {
        swatches.querySelectorAll('.sw').forEach((b, i) => b.classList.toggle('is-on', !this.erase && COLORS[i] === this.color));
        eraser.classList.toggle('is-on', this.erase);
    }

    #bind() {
        let last = null;
        const pos = e => { const r = this.canvas.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
        this.canvas.addEventListener('pointerdown', e => { this.canvas.setPointerCapture(e.pointerId); last = pos(e); this.#stroke(last, last); });
        this.canvas.addEventListener('pointermove', e => { if (!last) return; const p = pos(e); this.#stroke(last, p); last = p; });
        const end = () => { last = null; this.#flush(); };
        this.canvas.addEventListener('pointerup', end);
        this.canvas.addEventListener('pointercancel', end);
    }
    #stroke(a, b) {
        const s = [a[0], a[1], b[0], b[1], this.color, 3, this.erase ? 1 : 0].map(v => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : v));
        this.#add(s);
        this.#drawSeg(this.canvas.getContext('2d'), s, this.canvas.width, this.canvas.height);
        this.pending.push(s);
        if (!this.flushTimer) this.flushTimer = setTimeout(() => this.#flush(), 60);
    }
    #save() {
        const out = document.createElement('canvas');
        out.width = this.canvas.width; out.height = this.canvas.height;
        const ctx = out.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(this.canvas, 0, 0);
        out.toBlob(blob => {
            const url = URL.createObjectURL(blob);
            const a = h('a', { href: url, download: 'whiteboard.png' });
            document.body.append(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        });
    }
}
