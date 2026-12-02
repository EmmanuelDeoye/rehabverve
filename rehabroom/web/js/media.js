// media.js: camera, microphone and speaker helpers, with plain-language errors.

export const hasMedia = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

// Video sizes: normal, and "data saver" for weak or expensive connections
export const VIDEO = {
    normal: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    saver: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } }
};

export function describeMediaError(err) {
    const name = (err && err.name) || '';
    if (name === 'NotAllowedError' || name === 'SecurityError') return { title: 'Allow your camera and microphone', text: 'RehabRoom needs permission to use them. Tap the lock or camera icon in the address bar, choose Allow, then try again. On a phone, check the app’s permissions in Settings.' };
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return { title: 'No camera or microphone found', text: 'Plug one in or check that another app is not using it. You can still join with audio only if a microphone is available.' };
    if (name === 'NotReadableError' || name === 'TrackStartError') return { title: 'Your camera or microphone is busy', text: 'Another app may be using it. Close other video apps and try again.' };
    if (name === 'OverconstrainedError') return { title: 'That device is not available', text: 'Choose another camera or microphone in the list.' };
    return { title: 'We could not start your camera or microphone', text: (err && err.message) || 'Please try again.' };
}

// Returns { stream, hasVideo, hasAudio, error }. Falls back to audio only, then to nothing, and says what happened.
export async function getLocalStream({ audioId, videoId, dataSaver = false, video = true } = {}) {
    if (!hasMedia()) return { stream: new MediaStream(), hasVideo: false, hasAudio: false, error: { title: 'This browser cannot make calls', text: 'Try the latest Chrome, Edge, Firefox or Safari.' } };
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(audioId ? { deviceId: { exact: audioId } } : {}) };
    const vid = video ? { ...(dataSaver ? VIDEO.saver : VIDEO.normal), facingMode: 'user', ...(videoId ? { deviceId: { exact: videoId } } : {}) } : false;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio, video: vid });
        return { stream, hasVideo: stream.getVideoTracks().length > 0, hasAudio: stream.getAudioTracks().length > 0 };
    } catch (err) {
        const first = describeMediaError(err);
        if (vid) {
            try { // try audio alone
                const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
                return { stream, hasVideo: false, hasAudio: true, error: first };
            } catch (e) { /* nothing worked */ }
        }
        return { stream: new MediaStream(), hasVideo: false, hasAudio: false, error: first };
    }
}

export async function listDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return { mics: [], cams: [], speakers: [] };
    const all = await navigator.mediaDevices.enumerateDevices();
    const pick = kind => all.filter(d => d.kind === kind).map((d, i) => ({ id: d.deviceId, label: d.label || `${kind === 'audioinput' ? 'Microphone' : kind === 'videoinput' ? 'Camera' : 'Speaker'} ${i + 1}` }));
    return { mics: pick('audioinput'), cams: pick('videoinput'), speakers: pick('audiooutput') };
}

// A live loudness meter (0 to 1) for a microphone stream. Returns a stop function.
export function startMeter(stream, onLevel) {
    const track = stream && stream.getAudioTracks()[0];
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!track || !AC) return () => {};
    let ctx;
    try { ctx = new AC(); } catch (e) { return () => {}; }
    const src = ctx.createMediaStreamSource(new MediaStream([track]));
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    let raf;
    const tick = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 3.2));
        raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); try { src.disconnect(); if (ctx.state !== 'closed') ctx.close(); } catch (e) { /* ignore */ } };
}

// A short, soft two-note chime (speaker test, and the gentle "5 minutes left" cue)
export async function chime(sinkId) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const dest = ctx.createMediaStreamDestination();
    const out = new Audio();
    out.srcObject = dest.stream;
    if (sinkId && out.setSinkId) { try { await out.setSinkId(sinkId); } catch (e) { /* default speaker */ } }
    [[523.25, 0], [659.25, 0.28]].forEach(([f, t]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.7);
        o.connect(g); g.connect(dest); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.75);
    });
    try { await out.play(); } catch (e) { /* needs a tap first */ }
    setTimeout(() => { try { if (ctx.state !== 'closed') ctx.close(); } catch (e) { /* ignore */ } }, 1500);
}

export function stopStream(stream) { if (stream) stream.getTracks().forEach(t => t.stop()); }
