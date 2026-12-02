// call.js: one peer-to-peer call between two devices (WebRTC).
//  - "perfect negotiation": either side can change the call at any time without the two getting stuck
//  - a data channel for the session tools (chat, check-ins, whiteboard, breathing...)
//  - quality monitoring and automatic recovery (ICE restart) on weak networks
//  - video profiles: normal, data saver, audio only
import { VIDEO } from './media.js';

const PROFILES = {
    normal: { maxBitrate: 1_200_000, scale: 1, active: true },
    saver: { maxBitrate: 160_000, scale: 2, active: true },
    audio: { maxBitrate: 0, scale: 1, active: false }
};

// Messages must be plain data (they travel through a database or a broadcast channel)
const plain = d => ({ type: d.type, sdp: d.sdp });

export class Call extends EventTarget {
    // send(type, data): delivers a signalling message to the other person. polite=true on the guest side.
    // lazyTracks: the answering side adds its camera and microphone only after the other side's offer arrives (no extra round of set-up)
    constructor({ send, polite, iceServers, stream, lazyTracks = false }) {
        super();
        this.lazyTracks = lazyTracks;
        this.tracksAdded = false;
        this.send = send;
        this.polite = polite;
        this.iceServers = iceServers;
        this.stream = stream;
        this.makingOffer = false;
        this.ignoreOffer = false;
        this.queue = [];
        this.profile = 'normal';
        this.remote = new MediaStream();
        this.state = 'connecting';
        this.closed = false;
        this.lastStats = null;
        this.badTicks = 0;
        this.goodTicks = 0;
    }

    start() {
        const pc = (this.pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' }));
        pc.onicecandidate = ({ candidate }) => { if (candidate) this.send('rtc', { candidate: candidate.toJSON ? candidate.toJSON() : candidate }); };
        pc.ontrack = ({ track }) => {
            if (!this.remote.getTracks().includes(track)) this.remote.addTrack(track);
            track.onended = () => this.remote.removeTrack(track);
            this.#emit('remote', { stream: this.remote });
        };
        pc.onnegotiationneeded = async () => {
            if (this.lazyTracks && !this.tracksAdded) return;   // the answering side never opens the conversation
            try {
                this.makingOffer = true;
                await pc.setLocalDescription();
                this.send('rtc', { description: plain(pc.localDescription) });
            } catch (err) { /* the other side will offer */ } finally { this.makingOffer = false; }
        };
        pc.oniceconnectionstatechange = () => this.#iceState();
        pc.onconnectionstatechange = () => this.#iceState();

        if (!this.lazyTracks) this.#addTracks();
        this.statsTimer = setInterval(() => this.#sample(), 2000);
    }

    async handle(msg) {
        if (this.closed || !this.pc) return;
        const pc = this.pc;
        const { description, candidate } = msg || {};
        try {
            if (description) {
                const collision = description.type === 'offer' && (this.makingOffer || pc.signalingState !== 'stable');
                this.ignoreOffer = !this.polite && collision;
                if (this.ignoreOffer) return;
                await pc.setRemoteDescription(description);
                if (description.type === 'offer' && !this.tracksAdded) this.#addTracks();
                if (description.type === 'offer') {
                    await pc.setLocalDescription();
                    this.send('rtc', { description: plain(pc.localDescription) });
                }
            } else if (candidate) {
                try { await pc.addIceCandidate(candidate); } catch (err) { if (!this.ignoreOffer) throw err; }
            }
        } catch (err) { this.#emit('warn', { error: err }); }
    }

    // The data channel is "negotiated": both sides create it with the same id, so there is nothing to wait for.
    #openChannel() {
        if (this.dc) return;
        const dc = (this.dc = this.pc.createDataChannel('room', { negotiated: true, id: 0, ordered: true }));
        dc.onopen = () => { this.#emit('channel', { open: true }); this.#flush(); };
        dc.onclose = () => this.#emit('channel', { open: false });
        dc.onmessage = e => { try { this.#emit('data', JSON.parse(e.data)); } catch (err) { /* ignore bad data */ } };
    }

    #addTracks() {
        if (this.tracksAdded) return;
        this.tracksAdded = true;
        this.#openChannel();
        this.stream.getTracks().forEach(t => this.pc.addTrack(t, this.stream));
        this.#applyProfile();
    }

    /* ---------- data channel ---------- */
    sendData(obj) {
        const text = JSON.stringify(obj);
        if (this.dc && this.dc.readyState === 'open') { try { this.dc.send(text); return true; } catch (e) { /* queue */ } }
        this.queue.push(text);
        if (this.queue.length > 200) this.queue.shift();
        return false;
    }
    #flush() { while (this.queue.length && this.dc.readyState === 'open') { try { this.dc.send(this.queue.shift()); } catch (e) { break; } } }

    /* ---------- media ---------- */
    setMic(on) { this.stream.getAudioTracks().forEach(t => { t.enabled = on; }); }
    setCamera(on) { this.stream.getVideoTracks().forEach(t => { t.enabled = on; }); }
    async replaceTrack(kind, track) {
        const sender = this.pc.getSenders().find(s => s.track && s.track.kind === kind) || this.pc.getSenders().find(s => !s.track && s.dtmf === undefined && kind === 'video');
        if (sender) await sender.replaceTrack(track);
        else if (track) this.pc.addTrack(track, this.stream);
    }
    setProfile(name) { this.profile = PROFILES[name] ? name : 'normal'; this.#applyProfile(); this.#emit('profile', { profile: this.profile }); }
    async #applyProfile() {
        const p = PROFILES[this.profile];
        const sender = this.pc && this.pc.getSenders().find(s => s.track && s.track.kind === 'video');
        if (!sender || !sender.getParameters) return;
        try {
            const params = sender.getParameters();
            if (!params.encodings || !params.encodings.length) params.encodings = [{}];
            params.encodings[0].active = p.active;
            if (p.maxBitrate) params.encodings[0].maxBitrate = p.maxBitrate; else delete params.encodings[0].maxBitrate;
            params.encodings[0].scaleResolutionDownBy = p.scale;
            await sender.setParameters(params);
        } catch (e) { /* not supported everywhere */ }
        const track = sender.track;
        if (track && track.applyConstraints) {
            try { await track.applyConstraints(this.profile === 'saver' ? VIDEO.saver : VIDEO.normal); } catch (e) { /* keep as is */ }
        }
    }

    /* ---------- health ---------- */
    #iceState() {
        const pc = this.pc;
        if (!pc || this.closed) return;
        const s = pc.iceConnectionState;
        const next = s === 'connected' || s === 'completed' ? 'connected' : s === 'failed' ? 'failed' : s === 'disconnected' ? 'reconnecting' : 'connecting';
        if (next !== this.state) { this.state = next; this.#emit('state', { state: next }); }
        clearTimeout(this.restartTimer);
        if (s === 'failed') { try { pc.restartIce(); } catch (e) { /* ignore */ } }
        else if (s === 'disconnected') this.restartTimer = setTimeout(() => { if (pc.iceConnectionState === 'disconnected') { try { pc.restartIce(); } catch (e) { /* ignore */ } } }, 4000);
    }
    async #sample() {
        const pc = this.pc;
        if (!pc || this.closed || pc.connectionState === 'closed') return;
        try {
            const stats = await pc.getStats();
            let rtt = null, lost = 0, recv = 0, bytesOut = 0, relay = false;
            stats.forEach(r => {
                if (r.type === 'candidate-pair' && (r.nominated || r.state === 'succeeded') && typeof r.currentRoundTripTime === 'number') { rtt = r.currentRoundTripTime * 1000; }
                if (r.type === 'inbound-rtp' && !r.isRemote) { lost += r.packetsLost || 0; recv += r.packetsReceived || 0; }
                if (r.type === 'outbound-rtp' && !r.isRemote) bytesOut += r.bytesSent || 0;
                if (r.type === 'local-candidate' && r.candidateType === 'relay') relay = true;
            });
            const prev = this.lastStats;
            this.lastStats = { t: Date.now(), lost, recv, bytesOut };
            if (!prev) return;
            const dl = lost - prev.lost, dr = recv - prev.recv;
            const loss = dl + dr > 0 ? (dl / (dl + dr)) * 100 : 0;
            const kbps = Math.round(((bytesOut - prev.bytesOut) * 8) / ((this.lastStats.t - prev.t) / 1000) / 1000);
            const level = (rtt != null && rtt > 700) || loss > 10 ? 'poor' : (rtt != null && rtt > 300) || loss > 3 ? 'fair' : 'good';
            this.badTicks = level === 'poor' ? this.badTicks + 1 : 0;
            this.goodTicks = level === 'good' ? this.goodTicks + 1 : 0;
            this.#emit('quality', { level, rtt: rtt == null ? null : Math.round(rtt), loss: Math.round(loss * 10) / 10, kbps, relay, bad: this.badTicks, good: this.goodTicks });
        } catch (e) { /* stats not available */ }
    }

    #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

    close() {
        this.closed = true;
        clearInterval(this.statsTimer);
        clearTimeout(this.restartTimer);
        try { if (this.dc) this.dc.close(); } catch (e) { /* ignore */ }
        try { if (this.pc) this.pc.close(); } catch (e) { /* ignore */ }
    }
}
