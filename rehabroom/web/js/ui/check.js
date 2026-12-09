// ui/check.js: "Let's check your setup": camera, microphone, speaker, connection. About 20 seconds.
import { h, icon, toast } from '../util.js';
import { settings } from '../store.js';
import { getLocalStream, listDevices, startMeter, chime, stopStream, describeMediaError, hasMedia } from '../media.js';

export function checkView({ pending, go, onReady }) {
    const host = pending.role === 'host';
    let result = { stream: null, hasVideo: false, hasAudio: false };
    let dataSaver = settings.get('dataSaver');
    let micId, camId, spkId;
    let stopMeter = () => {};
    let camOn = true;

    const video = h('video', { autoplay: true, playsinline: true, muted: true });
    video.muted = true;
    const off = h('div', { class: 'off' }, h('div', { class: 'stack', style: { justifyItems: 'center', textAlign: 'center', padding: '16px' } }, icon('video-off', 'bx-lg'), h('span', null, 'Your camera is off')));
    off.hidden = true;
    const frame = h('div', { class: 'frame' }, h('i'));
    const preview = h('div', { class: 'preview' }, video, off, frame, h('div', { class: 'tag' }, 'This is how you look'));
    const meterFill = h('i');
    const meter = h('div', { class: 'meter', role: 'img', 'aria-label': 'Microphone level' }, meterFill);

    const row = (ico, label, body, state) => h('div', { class: 'check-row' }, h('i', { class: `bx bx-${ico} state` }), h('div', { class: 'grow' }, h('b', { style: { fontSize: '0.92rem' } }, label), body), state);
    const camState = h('i', { class: 'bx bx-time state' });
    const micState = h('i', { class: 'bx bx-time state' });
    const netState = h('i', { class: 'bx bx-time state' });
    const camNote = h('div', { class: 'small muted' }, 'Checking…');
    const micNote = h('div', { class: 'stack', style: { gap: '6px' } }, h('div', { class: 'small muted' }, 'Say something. The bar should move.'), meter);
    const netNote = h('div', { class: 'small muted' }, 'Checking…');
    const spkBtn = h('button', { class: 'btn btn--sm', onclick: () => chime(spkId) }, icon('volume-full'), 'Play a sound');

    const errorBox = h('div', { class: 'notice bad', hidden: true });
    const camSel = h('select', { class: 'select', 'aria-label': 'Camera', onchange: e => { camId = e.target.value; start(); } });
    const micSel = h('select', { class: 'select', 'aria-label': 'Microphone', onchange: e => { micId = e.target.value; start(); } });
    const spkSel = h('select', { class: 'select', 'aria-label': 'Speaker', onchange: e => { spkId = e.target.value; } });
    const fillSel = (sel, items, cur) => { sel.replaceChildren(...items.map(d => h('option', { value: d.id, selected: d.id === cur }, d.label))); sel.parentElement && (sel.parentElement.hidden = items.length === 0); };

    const name = h('input', { class: 'input', value: pending.name, maxlength: 60, 'aria-label': 'Your name', oninput: e => { pending.name = e.target.value.trim(); sync(); } });
    const consent = h('input', { type: 'checkbox', id: 'consent', onchange: () => sync() });
    const go1 = h('button', { class: 'btn btn--primary btn--lg btn--block', disabled: true, onclick: () => proceed() }, host ? 'Open my room' : 'Enter the waiting room', icon('right-arrow-alt'));

    function sync() { go1.disabled = !(consent.checked && pending.name && pending.name.length >= 1 && result.stream); }

    async function start() {
        stopMeter();
        stopStream(result.stream);
        const r = (result = await getLocalStream({ audioId: micId, videoId: camId, dataSaver, video: camOn }));
        video.srcObject = r.stream;
        off.hidden = r.hasVideo && camOn;
        frame.hidden = !r.hasVideo || !camOn;
        camState.className = `bx bx-${r.hasVideo ? 'check-circle ok' : camOn ? 'error warn' : 'video-off warn'} state`;
        camNote.textContent = r.hasVideo ? 'Looking good' : camOn ? 'No camera found. You can still join with audio.' : 'Camera is off';
        micState.className = `bx bx-${r.hasAudio ? 'check-circle ok' : 'error bad'} state`;
        errorBox.hidden = !r.error;
        if (r.error) errorBox.replaceChildren(icon('error'), h('div', null, h('b', null, r.error.title), h('div', null, r.error.text)));
        if (r.hasAudio) stopMeter = startMeter(r.stream, lvl => { meterFill.style.width = `${Math.round(lvl * 100)}%`; });
        const d = await listDevices();
        micId = micId || (r.stream.getAudioTracks()[0] && r.stream.getAudioTracks()[0].getSettings().deviceId);
        camId = camId || (r.stream.getVideoTracks()[0] && r.stream.getVideoTracks()[0].getSettings().deviceId);
        fillSel(camSel, d.cams, camId); fillSel(micSel, d.mics, micId); fillSel(spkSel, d.speakers, spkId);
        spkBtn.parentElement && (spkBtn.disabled = false);
        sync();
    }

    function network() {
        const c = navigator.connection || {};
        const online = navigator.onLine !== false;
        const slow = /(^|-)(2g|3g)$/.test(c.effectiveType || '') || c.saveData;
        netState.className = `bx bx-${!online ? 'wifi-off bad' : slow ? 'error warn' : 'check-circle ok'} state`;
        netNote.textContent = !online ? 'You are offline. Connect to the internet to join.' : slow ? 'Your connection looks slow. Data saver is recommended.' : `Connected${c.effectiveType ? ` (${c.effectiveType})` : ''}`;
        if (slow && !dataSaver) { dataSaver = true; saverInput.checked = true; }
    }
    const saverInput = h('input', { type: 'checkbox', checked: dataSaver, onchange: e => { dataSaver = e.target.checked; settings.set({ dataSaver }); if (result.hasVideo) start(); } });

    async function proceed() {
        go1.disabled = true;
        stopMeter();
        settings.set({ name: pending.name, dataSaver });
        onReady({ stream: result.stream, hasVideo: result.hasVideo, dataSaver });
    }

    const camToggle = h('button', { class: 'btn btn--icon', 'aria-label': 'Turn camera on or off', onclick: e => { camOn = !camOn; e.currentTarget.classList.toggle('is-on', !camOn); start(); } }, icon('video-off'));
    const el = h('div', { class: 'stack-lg' },
        h('div', null, h('h1', { style: { fontSize: '1.7rem' } }, 'Let’s check your setup'), h('p', { class: 'muted', style: { marginTop: '4px' } }, 'It only takes a moment. Nothing is recorded.')),
        h('div', { class: 'check-grid' },
            h('div', { class: 'stack' }, preview, h('div', { class: 'row', style: { justifyContent: 'center' } }, camToggle, h('label', { class: 'switch' }, saverInput, h('span', { class: 'track' }), h('span', { class: 'small' }, 'Use less data')))),
            h('div', { class: 'card stack' },
                errorBox,
                h('div', { class: 'checks' },
                    row('video', 'Camera', camNote, camState),
                    row('microphone', 'Microphone', micNote, micState),
                    row('volume-full', 'Speaker', h('div', { style: { marginTop: '4px' } }, spkBtn), h('i', { class: 'bx bx-info-circle state', style: { color: 'var(--text-3)' } })),
                    row('wifi', 'Connection', netNote, netState)),
                h('details', null, h('summary', { class: 'small muted', style: { cursor: 'pointer', padding: '4px 0' } }, 'Change camera, microphone or speaker'),
                    h('div', { class: 'stack', style: { marginTop: '10px' } }, h('label', { class: 'field' }, h('span', null, 'Camera'), camSel), h('label', { class: 'field' }, h('span', null, 'Microphone'), micSel), h('label', { class: 'field' }, h('span', null, 'Speaker'), spkSel))),
                h('label', { class: 'field' }, h('span', null, 'Your name'), name),
                h('label', { class: 'consent' }, consent, h('span', { class: 'small' }, host ? 'I will keep this session private and I will not record it without my client’s consent.' : 'I understand this session is private and is not recorded.')),
                go1,
                h('button', { class: 'btn btn--ghost btn--block', onclick: () => { stopMeter(); stopStream(result.stream); go('#/'); } }, 'Cancel'))));

    network();
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    if (!hasMedia()) { errorBox.hidden = false; errorBox.replaceChildren(icon('error'), h('div', null, h('b', null, 'This browser cannot make calls'), h('div', null, 'Try the latest Chrome, Edge, Firefox or Safari.'))); }
    else start();
    return { el, destroy: () => { stopMeter(); window.removeEventListener('online', network); window.removeEventListener('offline', network); } };
}
