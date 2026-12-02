// ui/room.js: the session room. One screen for both roles; the therapist gets more tools in the side panel.
import { h, icon, mmss, initials, toast, modal, confirmDialog, copyText } from '../util.js';
import { settings, records, recent } from '../store.js';
import { CONFIG } from '../config.js';
import { chime } from '../media.js';
import { Moment } from '../tools/moment.js';
import { Board } from '../tools/board.js';
import { Captions, captionsSupported } from '../tools/captions.js';
import { score, SCALES } from '../tools/scales.js';
import * as P from './panels.js';

export function roomView({ session, shareUrl, onExit }) {
    const host = session.role === 'host';
    const stageEl = h('div', { class: 'stage', 'data-layout': settings.get('layout') });
    const ctx = {
        session, shareUrl, role: session.role, chatLog: [], pendingAsk: null,
        toast: (m, o) => toast(m, o),
        share: url => { if (navigator.share) navigator.share({ title: 'RehabRoom session', text: 'Join my private session on RehabRoom', url }).catch(() => {}); else copyText(url).then(() => toast('Link copied')); },
        togglePrivacy: () => { stageEl.classList.toggle('privacy'); toast(stageEl.classList.contains('privacy') ? 'Your video is blurred on your screen' : 'Video shown normally'); },
        quickExit: () => panic()
    };
    ctx.moment = new Moment(session, stageEl);
    ctx.board = new Board(session);
    ctx.captions = new Captions(session, stageEl);

    /* ---------- tiles ---------- */
    const remoteVideo = h('video', { autoplay: true, playsinline: true });
    const remotePh = h('div', { class: 'ph' }, h('div', { class: 'orb big', style: { width: '120px', transform: 'scale(1)' } }), h('p', null, host ? 'Waiting for your client to join…' : 'Connecting you with your therapist…'));
    const remoteName = h('span', null, '');
    const remoteMic = h('i', { class: 'bx bx-microphone-off muted-ico', hidden: true });
    const remoteTile = h('div', { class: 'tile remote' }, remoteVideo, remotePh, h('div', { class: 'nametag', hidden: true }, remoteMic, remoteName));
    const selfVideo = h('video', { autoplay: true, playsinline: true, muted: true });
    selfVideo.muted = true;
    const selfPh = h('div', { class: 'ph' }, h('div', { class: 'avatar' }, initials(session.name)));
    const selfTile = h('div', { class: 'tile self', title: 'Drag to move' }, selfVideo, selfPh, h('div', { class: 'nametag' }, icon('user'), 'You'));
    const notes = h('div', { class: 'stage-notes' });
    stageEl.append(h('div', { class: 'tiles' }, remoteTile, selfTile), notes);
    selfVideo.srcObject = session.stream;

    const refreshSelf = () => { selfPh.hidden = session.camOn && !session.sharing; selfVideo.style.visibility = selfPh.hidden ? 'visible' : 'hidden'; };
    const peerMedia = { mic: true, cam: true };
    const refreshRemote = () => {
        const hasStream = remoteVideo.srcObject && remoteVideo.srcObject.getVideoTracks().length > 0;
        const live = session.state === 'live' || session.state === 'reconnecting';
        remotePh.hidden = !!(hasStream && live && peerMedia.cam && !peerAudioOnly);
        remoteTile.querySelector('.nametag').hidden = !live;
        remoteMic.hidden = peerMedia.mic;
        remoteName.textContent = (session.peer && session.peer.name) || '';
        if (live && remotePh.hidden === false) {
            remotePh.replaceChildren(h('div', { class: 'avatar lg' }, initials(session.peer && session.peer.name)), h('p', null, peerMedia.cam ? 'Video is paused to keep the call steady' : `${(session.peer && session.peer.name) || 'They'} turned their camera off`));
        }
    };
    let peerAudioOnly = false;

    /* ---------- banners ---------- */
    function banner({ ico = 'info-circle', text, kind = '', actions = [], ms = 6000, id }) {
        if (id) notes.querySelectorAll(`[data-id="${id}"]`).forEach(n => n.remove());
        const el = h('div', { class: `banner ${kind}`, dataset: id ? { id } : {} }, icon(ico), h('span', null, text), ...actions.map(a => h('button', { class: 'btn btn--sm', onclick: () => { a.run(); el.remove(); } }, a.label)));
        notes.append(el);
        if (ms) setTimeout(() => el.remove(), ms);
        return el;
    }

    /* ---------- top bar ---------- */
    const title = h('div', { class: 'title' }, host ? 'Waiting room' : 'Connecting…');
    const sub = h('div', { class: 'sub' }, '');
    const timerPill = h('span', { class: 'pill timer', hidden: true }, icon('time-five'), h('span', { class: 't' }, '0:00'));
    const qual = h('span', { class: 'quality q3', title: 'Connection quality' }, h('i'), h('i'), h('i'));
    const qualPill = h('span', { class: 'pill hide-s' }, qual, h('span', { class: 'qt' }, 'Good'));
    const lock = h('span', { class: 'pill hide-s', title: 'Not recorded. Video goes directly between you.' }, icon('lock-alt'), 'Private · not recorded');
    const top = h('div', { class: 'room-top' }, h('img', { src: 'assets/icons/favicon-64.png', alt: '', width: 34, height: 34, style: { borderRadius: '11px' } }), h('div', null, title, sub), h('span', { class: 'spacer' }), lock, qualPill, timerPill);

    /* ---------- controls ---------- */
    const dotLobby = h('span', { class: 'dotbadge', hidden: true });
    const btn = (cls, ico, label, onclick, extra) => h('button', { class: `ctl ${cls}`, onclick, 'aria-label': label, title: label }, h('span', { class: 'b' }, icon(ico)), h('span', null, label), extra);
    const micBtn = btn('', 'microphone', 'Mute', () => { session.setMic(!session.micOn); syncControls(); sendMedia(); });
    const camBtn = btn('', 'video', 'Camera', () => { if (!session.hasVideo) { toast('No camera found', { kind: 'warn' }); return; } session.setCamera(!session.camOn); syncControls(); sendMedia(); });
    const momentBtn = btn('', 'heart', 'Take a moment', () => (ctx.moment.active ? ctx.moment.stop() : ctx.moment.start('pause')));
    const helpBtn = host ? null : btn('help', 'support', 'I need help', () => { openTab('support'); session.send('help'); toast('Your therapist has been told. You are not alone.', { icon: 'heart' }); });
    const panelBtn = btn('', 'sidebar', host ? 'Tools' : 'Chat & more', () => togglePanel(), dotLobby);
    const moreBtn = btn('', 'dots-horizontal-rounded', 'More', () => openMore());
    const leaveBtn = btn('leave', 'phone-off', 'Leave', () => leave());
    const bar = h('div', { class: 'control-bar' }, micBtn, camBtn, h('span', { class: 'sep' }), momentBtn, helpBtn, panelBtn, moreBtn, h('span', { class: 'sep' }), leaveBtn);
    const controls = h('div', { class: 'controls' }, bar);

    function syncControls() {
        micBtn.classList.toggle('off', !session.micOn);
        micBtn.querySelector('.b i').className = `bx bx-microphone${session.micOn ? '' : '-off'}`;
        micBtn.querySelector('span:last-of-type').textContent = session.micOn ? 'Mute' : 'Unmute';
        camBtn.classList.toggle('off', !session.camOn);
        camBtn.querySelector('.b i').className = `bx bx-video${session.camOn ? '' : '-off'}`;
        camBtn.querySelector('span:last-of-type').textContent = session.camOn ? 'Camera' : 'Camera off';
        selfTile.querySelector('.nametag').replaceChildren(icon(session.micOn ? 'user' : 'microphone-off', session.micOn ? '' : 'muted-ico'), 'You');
        refreshSelf();
    }
    const sendMedia = () => session.send('media', { mic: session.micOn, cam: session.camOn && session.profile !== 'audio', audioOnly: session.profile === 'audio' });

    /* ---------- panel ---------- */
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const body = h('div', { class: 'panel-body' });
    const closeBtn = h('button', { class: 'btn btn--sm btn--icon btn--ghost', 'aria-label': 'Close panel', onclick: () => togglePanel(false) }, icon('x'));
    const panel = h('aside', { class: 'panel', 'aria-label': 'Session tools' }, h('div', { class: 'panel-head' }, tabs, closeBtn), body);
    const defs = host
        ? [['waiting', 'Waiting', 'door-open', P.waitingPanel], ['notes', 'Notes', 'edit', P.notesPanel], ['checkin', 'Check-in', 'slider-alt', P.checkinPanel], ['scales', 'Scales', 'clipboard', P.scalesPanel], ['board', 'Board', 'pencil', P.boardPanel], ['chat', 'Chat', 'message-rounded-dots', P.chatPanel], ['send', 'Send', 'send', P.homeworkSendPanel]]
        : [['chat', 'Chat', 'message-rounded-dots', P.chatPanel], ['support', 'Support', 'heart', P.supportPanel], ['foryou', 'For you', 'gift', P.forYouPanel]];
    const built = {};
    const tabEls = {};
    let current = null;
    defs.forEach(([id, label, ico]) => {
        const t = h('button', { class: 'tab', role: 'tab', onclick: () => openTab(id) }, icon(ico), label);
        tabEls[id] = t;
        tabs.append(t);
    });
    function openTab(id) {
        if (!tabEls[id]) return;
        current = id;
        togglePanel(true);
        Object.entries(tabEls).forEach(([k, t]) => { t.classList.toggle('is-on', k === id); t.setAttribute('aria-selected', String(k === id)); });
        const def = defs.find(d => d[0] === id);
        if (!built[id]) built[id] = def[3](ctx);
        body.replaceChildren(built[id].el);
        tabEls[id].querySelectorAll('.dotbadge').forEach(d => d.remove());
        if (id === 'waiting') dotLobby.hidden = true;
        if (built[id].onShow) built[id].onShow();
    }
    const badge = id => {
        const shown = bodyBox.classList.contains('has-panel') && current === id;
        if (shown || !tabEls[id]) return;
        if (!tabEls[id].querySelector('.dotbadge')) tabEls[id].append(h('span', { class: 'dotbadge' }));
        if (!bodyBox.classList.contains('has-panel')) dotLobby.hidden = false;
    };
    function togglePanel(force) {
        const on = force === undefined ? !bodyBox.classList.contains('has-panel') : force;
        bodyBox.classList.toggle('has-panel', on);
        panelBtn.classList.toggle('on', on);
        if (on && !current) openTab(defs[0][0]);
        if (on) dotLobby.hidden = true;
    }

    const bodyBox = h('div', { class: 'room-body' }, stageEl, panel, controls);
    const root = h('div', { class: 'room' }, top, bodyBox);
    ctx.openTab = openTab;
    ctx.board.onRemote = () => { if (current !== 'board') badge('board'); };

    /* ---------- the other person's actions ---------- */
    const onData = e => {
        const m = e.detail.msg;
        switch (m.t) {
            case 'chat': ctx.chatLog.push({ text: String(m.text || '').slice(0, 500), mine: false, at: Date.now() }); if (ctx.onChat && current === 'chat' && bodyBox.classList.contains('has-panel')) ctx.onChat(String(m.text).slice(0, 500), false); else { badge('chat'); toast(`${(session.peer && session.peer.name) || 'Message'}: ${String(m.text).slice(0, 60)}`, { icon: 'message-rounded-dots', ms: 2600 }); } break;
            case 'media': peerMedia.mic = m.mic !== false; peerMedia.cam = m.cam !== false; peerAudioOnly = !!m.audioOnly; refreshRemote(); break;
            case 'ask': if (!host) showAsk(m); break;
            case 'answer': if (host) onAnswer(m); break;
            case 'scale': if (!host) showScale(m.id); break;
            case 'scale-result': if (host) onScaleResult(m); break;
            case 'homework': if (!host) { session.addHomework({ title: String(m.title || '').slice(0, 80), text: String(m.text || '').slice(0, 1500) }); if (ctx.onHomework) ctx.onHomework(); badge('foryou'); banner({ ico: 'gift', text: 'Your therapist sent you something to keep', actions: [{ label: 'View', run: () => openTab('foryou') }], ms: 9000 }); } break;
            case 'help': if (host) { session.save(r => { r.helpRequests = (r.helpRequests || 0) + 1; }); chime(); banner({ ico: 'support', kind: 'bad', text: `${(session.peer && session.peer.name) || 'Your client'} asked for support`, id: 'help', ms: 0, actions: [{ label: 'Breathe together', run: () => ctx.moment.start('breathe', { pattern: 'calm' }) }, { label: 'Dismiss', run: () => {} }] }); } break;
            case 'arrival': if (host) { session.addCheckin({ label: 'Mood on arrival (0 low – 10 good)', value: Number(m.mood) }); banner({ ico: 'smile', text: `${(session.peer && session.peer.name) || 'Client'} arrived feeling ${Number(m.mood) >= 7 ? 'good' : Number(m.mood) >= 4 ? 'okay' : 'low'}`, ms: 6000 }); if (ctx.onCheckin) ctx.onCheckin(); } break;
            case 'moment': if (m.on) banner({ ico: 'heart', text: `${(session.peer && session.peer.name) || 'They'} started a calm moment`, ms: 3000 }); break;
            default: break;
        }
    };
    session.addEventListener('data', onData);

    // check-in (client answers a slider question)
    function showAsk(m) {
        const slider = h('input', { class: 'range', type: 'range', min: 0, max: 10, value: 5, 'aria-label': 'Your rating from 0 to 10' });
        const num = h('div', { class: 'big-num' }, '5');
        slider.addEventListener('input', () => { num.textContent = slider.value; });
        const ov = h('div', { class: 'overlay' }, h('div', { class: 'modal-card slider-card', style: { width: 'min(100%, 460px)' } },
            h('h2', null, String(m.question || 'How are you feeling?').slice(0, 120)), num, slider,
            h('div', { class: 'row', style: { justifyContent: 'space-between' }, 'aria-hidden': 'true' }, h('span', { class: 'small muted' }, '0'), h('span', { class: 'small muted' }, '10')),
            h('button', { class: 'btn btn--primary btn--block', onclick: () => { session.send('answer', { id: m.id, value: Number(slider.value) }); ov.remove(); toast('Thank you', { icon: 'check-circle' }); } }, 'Send'),
            h('button', { class: 'btn btn--ghost btn--block', onclick: () => ov.remove() }, 'Skip')));
        stageEl.append(ov);
        chime();
    }
    function onAnswer(m) {
        const label = ctx.pendingAsk && ctx.pendingAsk.id === m.id ? ctx.pendingAsk.label : 'Check-in';
        session.addCheckin({ label, value: Number(m.value) });
        if (ctx.onCheckin) ctx.onCheckin();
        banner({ ico: 'slider-alt', text: `${(session.peer && session.peer.name) || 'Client'} answered: ${m.value}/10`, ms: 6000, actions: [{ label: 'See', run: () => openTab('checkin') }] });
    }
    // questionnaires
    function showScale(id) {
        if (!SCALES[id]) return;
        const ov = h('div', { class: 'overlay scroll' });
        const done = () => ov.remove();
        ov.append(P.scaleForm(id, answers => {
            session.send('scale-result', { id, answers });
            const r = score(id, answers);
            ov.replaceChildren(h('div', { class: 'modal-card', style: { width: 'min(100%, 460px)', textAlign: 'center' } }, h('h2', null, 'Thank you'), h('p', { class: 'muted' }, 'Your therapist will talk through your answers with you.'),
                r.flag ? h('div', { class: 'notice warn' }, icon('error'), h('span', null, 'If you have thoughts of harming yourself, please tell your therapist now. If you are in danger, call emergency services.')) : null,
                h('button', { class: 'btn btn--primary btn--block', onclick: done }, 'Continue')));
        }, done));
        stageEl.append(ov);
    }
    function onScaleResult(m) {
        const s = SCALES[m.id];
        if (!s || !Array.isArray(m.answers)) return;
        const answers = m.answers.slice(0, s.items.length).map(v => (Number.isInteger(v) && v >= 0 && v <= 3 ? v : null));
        const r = score(m.id, answers);
        session.addScale({ scale: m.id, total: r.total, max: r.max, band: r.band, flag: r.flag, answers });
        if (ctx.onScale) ctx.onScale();
        banner({ ico: r.flag ? 'error' : 'clipboard', kind: r.flag ? 'bad' : '', ms: r.flag ? 0 : 8000, id: 'scale', text: `${s.name}: ${r.total}/${r.max} (${r.band})${r.flag ? '. The client reported thoughts of self-harm (item 9). Please follow your safety protocol.' : ''}`, actions: [{ label: 'Results', run: () => openTab('scales') }] });
    }

    /* ---------- session events ---------- */
    session.addEventListener('remote', e => { remoteVideo.srcObject = e.detail.stream; remoteVideo.play().catch(() => banner({ ico: 'volume-full', text: 'Tap to turn on sound', ms: 0, id: 'sound', actions: [{ label: 'Turn on', run: () => remoteVideo.play() }] })); refreshRemote(); });
    session.addEventListener('state', () => {
        const live = session.state === 'live';
        title.textContent = live || session.state === 'reconnecting' ? (session.peer && session.peer.name) || 'Session' : host ? 'Waiting room' : 'Connecting…';
        sub.textContent = session.state === 'reconnecting' ? 'Reconnecting…' : live ? 'Connected' : host ? 'Share your link below' : 'Almost there';
        if (session.state === 'reconnecting') banner({ ico: 'wifi-off', kind: 'warn', text: 'Connection is unstable. Reconnecting…', id: 'net', ms: 0 });
        else notes.querySelectorAll('[data-id="net"]').forEach(n => n.remove());
        if (live) { if (host && current === 'waiting') togglePanel(false); timerPill.hidden = false; tick(); sendMedia(); if (settings.get('captions') && captionsSupported()) ctx.captions.start(); }
        refreshRemote();
    });
    session.addEventListener('peer', () => { title.textContent = (session.peer && session.peer.name) || 'Session'; refreshRemote(); });
    session.addEventListener('peer-left', () => { remotePh.hidden = false; remotePh.replaceChildren(h('div', { class: 'avatar lg' }, initials(session.peer && session.peer.name)), h('p', null, 'They left the session. They can rejoin with the same link.')); });
    session.addEventListener('lobby', e => {
        const n = e.detail.list.length;
        if (!host || !n) return;
        const who = e.detail.list[0];
        if (!bodyBox.classList.contains('has-panel') || current !== 'waiting') dotLobby.hidden = false;
        chime();
        banner({ ico: 'user-plus', text: `${who.name || 'Someone'} is in the waiting room`, id: 'lobby', ms: 0, actions: [{ label: 'Admit', run: () => session.admit(who.uid) }, { label: 'View', run: () => openTab('waiting') }] });
    });
    session.addEventListener('notice', e => { if (e.detail.quiet) return; banner({ ico: e.detail.kind === 'bad' ? 'error' : e.detail.kind === 'ok' ? 'check-circle' : 'info-circle', kind: e.detail.kind === 'bad' ? 'bad' : e.detail.kind === 'warn' ? 'warn' : '', text: e.detail.text, ms: 5200 }); });
    session.addEventListener('quality', e => {
        const q = e.detail;
        const n = q.level === 'good' ? 3 : q.level === 'fair' ? 2 : 1;
        qual.className = `quality q${n}`;
        qualPill.querySelector('.qt').textContent = q.level === 'good' ? 'Good' : q.level === 'fair' ? 'Fair' : 'Weak';
        qualPill.title = `Delay ${q.rtt == null ? '–' : q.rtt + ' ms'} · loss ${q.loss}% · ${q.kbps} kb/s${q.relay ? ' · relayed' : ''}`;
    });
    session.addEventListener('local', () => { syncControls(); });
    session.addEventListener('timer', () => tick());
    session.addEventListener('ended', e => { cleanup(); onExit(e.detail); });

    // gentle session clock: no hard cut-off, just a soft heads-up
    let cued5 = false, cued0 = false, clock;
    function tick() {
        if (!session.startedAt) return;
        const elapsed = (Date.now() - session.startedAt) / 1000;
        const left = session.minutes * 60 - elapsed;
        timerPill.querySelector('.t').textContent = left > 0 && left <= 600 ? `${mmss(left)} left` : mmss(elapsed);
        timerPill.classList.toggle('warn', left <= 300);
        if (!cued5 && left <= 300 && left > 0) { cued5 = true; chime(); banner({ ico: 'time-five', kind: 'warn', text: 'About 5 minutes left. A good moment to start wrapping up.', ms: 7000 }); }
        if (!cued0 && left <= 0) { cued0 = true; chime(); banner({ ico: 'time-five', text: 'The planned time is up. Finish when you are ready.', ms: 8000 }); }
    }
    clock = setInterval(tick, 1000);

    /* ---------- more menu ---------- */
    function openMore() {
        modal((card, close) => {
            const sw = (label, checked, on, hint) => h('label', { class: 'switch', style: { justifyContent: 'space-between', width: '100%' } }, h('span', null, label, hint ? h('div', { class: 'small muted' }, hint) : null), h('input', { type: 'checkbox', checked, onchange: e => on(e.target.checked) }), h('span', { class: 'track' }));
            const layoutSeg = h('div', { class: 'seg' }, ['face', 'side', 'focus'].map(v => h('label', null, h('input', { type: 'radio', name: 'layout', value: v, checked: stageEl.dataset.layout === v, onchange: () => { stageEl.dataset.layout = v; settings.set({ layout: v }); } }), h('span', null, v === 'face' ? 'Face to face' : v === 'side' ? 'Side by side' : 'Focus'))));
            const quality = h('div', { class: 'seg' }, [['normal', 'Normal'], ['saver', 'Data saver'], ['audio', 'Audio only']].map(([v, label]) => h('label', null, h('input', { type: 'radio', name: 'q', value: v, checked: session.profile === v, onchange: () => { session.autoStepped = false; session.setProfile(v); sendMedia(); } }), h('span', null, label))));
            card.append(h('h2', null, 'More'),
                h('div', { class: 'stack' }, h('div', null, h('div', { class: 'small muted' }, 'Layout'), layoutSeg), h('div', null, h('div', { class: 'small muted' }, 'Video quality'), quality)),
                sw('Blur my video on my screen', stageEl.classList.contains('privacy'), on => stageEl.classList.toggle('privacy', on), 'Only you see this'),
                captionsSupported() ? sw('Live captions', ctx.captions.on, on => { settings.set({ captions: on }); on ? ctx.captions.start() : ctx.captions.stop(); }, 'Words appear on the other person’s screen too') : null,
                !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && host ? h('button', { class: 'btn btn--block', onclick: async () => { close(); if (session.sharing) session.stopShare(); else if (!(await session.shareScreen())) toast('Could not share the screen', { kind: 'warn' }); } }, icon('desktop'), session.sharing ? 'Stop sharing screen' : 'Share screen') : null,
                document.fullscreenEnabled ? h('button', { class: 'btn btn--block', onclick: () => { close(); if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen().catch(() => {}); } }, icon('fullscreen'), 'Full screen') : null,
                h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn--primary', onclick: () => close() }, 'Done')));
        });
    }

    /* ---------- leaving ---------- */
    async function leave() {
        const text = host ? 'You can end the session for both of you, or just leave and come back with the same link.' : 'You can come back with the same link while the session is open.';
        const choice = await modal((card, close) => {
            card.append(h('h2', null, host ? 'Leave the session?' : 'Leave the session?'), h('p', { class: 'muted' }, text),
                h('div', { class: 'modal-actions' },
                    h('button', { class: 'btn', onclick: () => close('cancel') }, 'Stay'),
                    host ? h('button', { class: 'btn', onclick: () => close('leave') }, 'Leave') : null,
                    h('button', { class: 'btn btn--danger', onclick: () => close(host ? 'end' : 'leave') }, host ? 'End for both' : 'Leave')));
        });
        if (!choice || choice === 'cancel') return;
        ctx.moment.stop(false);
        session.leave({ end: choice === 'end' });
    }
    function panic() {
        ctx.moment.stop(false);
        session.leave({ end: false });
        records.remove(session.recId);
        recent.remove(session.roomId);
        location.replace(CONFIG.exitUrl || 'https://www.wikipedia.org/');
    }
    // Esc twice quickly = quick exit
    let lastEsc = 0;
    const onKey = e => {
        if (e.key !== 'Escape' || !settings.get('quickExit') || document.querySelector('dialog[open]')) return;
        const now = Date.now();
        if (now - lastEsc < 1200) panic(); else { lastEsc = now; toast('Press Esc again to leave at once', { icon: 'log-out-circle', ms: 1400 }); }
    };
    document.addEventListener('keydown', onKey);

    /* ---------- draggable self view ---------- */
    (() => {
        let drag = null;
        selfTile.addEventListener('pointerdown', e => {
            if (stageEl.dataset.layout !== 'face') return;
            const r = selfTile.getBoundingClientRect(), s = stageEl.getBoundingClientRect();
            drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, s };
            selfTile.setPointerCapture(e.pointerId);
            selfTile.style.cursor = 'grabbing';
        });
        selfTile.addEventListener('pointermove', e => {
            if (!drag) return;
            const w = selfTile.offsetWidth, hh = selfTile.offsetHeight;
            const x = Math.min(Math.max(8, e.clientX - drag.s.left - drag.dx), drag.s.width - w - 8);
            const y = Math.min(Math.max(8, e.clientY - drag.s.top - drag.dy), drag.s.height - hh - 8);
            Object.assign(selfTile.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto' });
        });
        const up = () => { drag = null; selfTile.style.cursor = ''; };
        selfTile.addEventListener('pointerup', up);
        selfTile.addEventListener('pointercancel', up);
    })();

    function cleanup() {
        clearInterval(clock);
        document.removeEventListener('keydown', onKey);
        ctx.captions.stop();
        ctx.moment.stop(false);
        remoteVideo.srcObject = null;
        selfVideo.srcObject = null;
    }

    syncControls();
    refreshRemote();
    sub.textContent = host ? 'Share your link below' : 'Almost there';
    if (host && matchMedia('(min-width: 900px)').matches) openTab('waiting');
    else if (host) { togglePanel(true); openTab('waiting'); }
    return { el: root, destroy: cleanup, openTab };
}
