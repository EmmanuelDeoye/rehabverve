// session.js: everything about one therapy session, in one place. The screens listen to its events.
//
// Roles: "host" = the therapist (creates the room, admits the client), "guest" = the client.
// A room is strictly one-to-one. The client knocks, the therapist admits, then the call connects directly.
//
// Events: state, lobby, remote, peer, data, quality, notice, ended, local (mic/camera/profile changed)
import { CONFIG } from './config.js';
import { createSignaling } from './signaling/index.js';
import { Call } from './call.js';
import { settings, records, recent } from './store.js';

export class Session extends EventTarget {
    constructor({ roomId, role, name, minutes = 50 }) {
        super();
        this.roomId = roomId;
        this.role = role;
        this.name = name;
        this.minutes = minutes;
        this.stream = null;
        this.hasVideo = false;
        this.micOn = true;
        this.camOn = true;
        this.sharing = false;
        this.profile = 'normal';
        this.autoStepped = false;
        this.state = 'idle';       // idle | lobby (host: room open) | waiting (guest) | connecting | live | reconnecting | ended
        this.lobby = [];
        this.peer = null;          // { uid, name }
        this.peerUid = null;
        this.hostUid = null;
        this.call = null;
        this.startedAt = null;
        this.readyTimer = null;
        this.recId = `${roomId}.${role}`;
        this.record = records.load(this.recId) || { roomId, role, name, startedAt: null, endedAt: null, notes: '', checkins: [], scales: [], homework: [], helpRequests: 0 };
    }

    #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
    #setState(state) { if (state !== this.state) { this.state = state; this.#emit('state', { state }); } }
    save(fn) { this.record = records.update(this.recId, cur => { const base = { ...this.record, ...cur }; return fn ? (fn(base) || base) : base; }); }

    setStream(stream, hasVideo) {
        this.stream = stream;
        this.hasVideo = hasVideo;
        this.micOn = stream.getAudioTracks().some(t => t.enabled);
        this.camOn = hasVideo && stream.getVideoTracks().some(t => t.enabled);
    }

    /* ---------- joining ---------- */
    async connect() {
        this.signaling = createSignaling(this.roomId);
        const { uid } = await this.signaling.init();
        this.uid = uid;
        this.signaling.onMessage(m => this.#onSignal(m));
        this.signaling.onRoom(room => {
            this.room = room;
            if (room && room.state === 'ended' && this.role === 'guest' && this.state !== 'ended') this.#finish('host');
        });
        return uid;
    }

    // host: create the room (or resume it) and watch the waiting list
    async openRoom() {
        await this.signaling.createRoom({ hostName: this.name, minutes: this.minutes });
        this.hostUid = this.uid;
        this.signaling.onLobby(list => { this.lobby = list.sort((a, b) => (a.at || 0) - (b.at || 0)); this.#emit('lobby', { list: this.lobby }); });
        recent.add({ id: this.roomId, role: 'host', name: this.name });
        this.#setState('lobby');
    }

    // guest: check the room exists and knock
    async knock() {
        const room = await this.signaling.getRoom();
        if (!room) throw Object.assign(new Error('We could not find that session. Check the code or link.'), { code: 'no-room' });
        if (room.state === 'ended') throw Object.assign(new Error('This session has ended.'), { code: 'ended' });
        this.room = room;
        this.hostUid = room.host;
        this.minutes = room.minutes || this.minutes;
        this.peer = { uid: room.host, name: room.hostName || 'Your therapist' };
        await this.signaling.knock({ name: this.name });
        recent.add({ id: this.roomId, role: 'guest', name: this.name });
        this.#setState('waiting');
        this.signaling.onAdmission(state => {
            if (state === 'admitted' && this.state === 'waiting') this.#admitted();
            else if (state === 'declined') { this.#setState('ended'); this.#emit('declined', {}); }
        });
    }
    #admitted() {
        this.#setState('connecting');
        this.#emit('admitted', {});
        let tries = 0;
        const ready = () => {
            if (this.state !== 'connecting' || tries >= 6) return;
            tries++;
            this.signaling.send(this.hostUid, { type: 'ready', data: { name: this.name } });
            this.readyTimer = setTimeout(ready, 7000);
        };
        ready();
    }

    admit(uid) {
        const who = this.lobby.find(l => l.uid === uid);
        if (this.peerUid && this.peerUid !== uid && this.call && !this.call.closed && this.state === 'live') {
            this.#emit('notice', { kind: 'warn', text: 'Sessions are one-to-one. End this session before admitting someone else.' });
            return false;
        }
        this.peer = { uid, name: (who && who.name) || 'Your client' };
        this.signaling.admit(uid);
        return true;
    }
    decline(uid) { this.signaling.decline(uid); }

    /* ---------- signalling messages ---------- */
    #onSignal({ from, type, data }) {
        if (type === 'ready' && this.role === 'host') {
            if (this.peerUid && this.peerUid !== from && this.state === 'live') { this.signaling.send(from, { type: 'busy', data: {} }); return; }
            this.peer = { uid: from, name: (data && data.name) || (this.peer && this.peer.name) || 'Your client' };
            this.#startCall(from, false);
            this.signaling.send(from, { type: 'reset', data: {} });
            this.call.start();
        } else if (type === 'reset' && this.role === 'guest') {
            clearTimeout(this.readyTimer);
            this.#startCall(from, true);
            this.call.start();
        } else if (type === 'rtc') {
            if (this.call && from === this.peerUid) this.call.handle(data);
        } else if (type === 'busy') {
            this.#emit('notice', { kind: 'warn', text: 'The therapist is in another session. Please wait.' });
        }
    }

    #startCall(peerUid, polite) {
        if (this.call) this.call.close();
        this.peerUid = peerUid;
        const call = (this.call = new Call({
            polite,
            iceServers: CONFIG.iceServers,
            stream: this.stream,
            lazyTracks: polite,
            send: (type, data) => this.signaling.send(peerUid, { type, data })
        }));
        call.addEventListener('remote', e => this.#emit('remote', { stream: e.detail.stream }));
        call.addEventListener('data', e => this.#onData(e.detail));
        call.addEventListener('channel', e => { if (e.detail.open) this.#hello(); });
        call.addEventListener('state', e => this.#onCallState(e.detail.state));
        call.addEventListener('quality', e => this.#onQuality(e.detail));
        call.setProfile(this.profile);
    }

    #hello() {
        this.call.sendData({ t: 'hello', name: this.name, role: this.role });
        if (this.role === 'host') this.call.sendData({ t: 'timer', elapsed: this.startedAt ? (Date.now() - this.startedAt) / 1000 : 0, minutes: this.minutes });
    }

    #onCallState(state) {
        if (state === 'connected') {
            if (!this.startedAt) {
                this.startedAt = Date.now();
                this.save(r => { r.startedAt = r.startedAt || this.startedAt; r.peerName = this.peer && this.peer.name; });
            }
            this.#setState('live');
            this.#emit('notice', { kind: 'ok', text: 'Connected', quiet: true });
        } else if (state === 'reconnecting') {
            this.#setState('reconnecting');
        } else if (state === 'failed') {
            this.#setState('reconnecting');
            this.#emit('notice', { kind: 'bad', text: 'The connection dropped. Trying to reconnect…' });
        }
    }

    #onData(msg) {
        if (!msg || !msg.t) return;
        if (msg.t === 'hello') {
            this.peer = { ...(this.peer || {}), uid: this.peerUid, name: msg.name || (this.peer && this.peer.name), role: msg.role };
            this.#emit('peer', { peer: this.peer });
        } else if (msg.t === 'timer') {
            if (this.role === 'guest') { this.startedAt = Date.now() - (Number(msg.elapsed) || 0) * 1000; this.minutes = Number(msg.minutes) || this.minutes; this.#emit('timer', {}); }
        } else if (msg.t === 'end') {
            this.#finish('host');
            return;
        } else if (msg.t === 'bye') {
            this.#emit('notice', { kind: 'warn', text: `${(this.peer && this.peer.name) || 'The other person'} left the session.` });
            this.#emit('peer-left', {});
            return;
        }
        this.#emit('data', { msg });
    }

    #onQuality(q) {
        this.#emit('quality', q);
        if (!settings.get('autoSaver')) return;
        if (this.profile === 'normal' && q.bad >= 3) { this.autoStepped = true; this.setProfile('saver'); this.#emit('notice', { kind: 'warn', text: 'Switched to data saver to keep the call steady.' }); }
        else if (this.profile === 'saver' && q.bad >= 5 && this.hasVideo) { this.autoStepped = true; this.setProfile('audio'); this.#emit('notice', { kind: 'warn', text: 'Connection is weak: video paused so you can keep talking.' }); }
        else if (this.autoStepped && this.profile !== 'normal' && q.good >= 15) { this.autoStepped = false; this.setProfile('normal'); this.#emit('notice', { kind: 'ok', text: 'Connection is better: back to normal video.' }); }
    }

    /* ---------- sending to the other person ---------- */
    send(t, payload = {}) { return this.call ? this.call.sendData({ t, ...payload }) : false; }

    /* ---------- local media controls ---------- */
    setMic(on) { this.micOn = on; if (this.call) this.call.setMic(on); else if (this.stream) this.stream.getAudioTracks().forEach(t => { t.enabled = on; }); this.#emit('local', {}); }
    setCamera(on) { this.camOn = on && this.hasVideo; if (this.call) this.call.setCamera(this.camOn); else if (this.stream) this.stream.getVideoTracks().forEach(t => { t.enabled = this.camOn; }); this.#emit('local', {}); }
    setProfile(name) { this.profile = name; if (this.call) this.call.setProfile(name); this.#emit('local', {}); }

    async shareScreen() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia || !this.call) return false;
        try {
            const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
            const track = display.getVideoTracks()[0];
            await this.call.replaceTrack('video', track);
            this.sharing = true;
            track.onended = () => this.stopShare();
            this.#emit('local', {});
            return true;
        } catch (e) { return false; }
    }
    async stopShare() {
        if (!this.sharing) return;
        this.sharing = false;
        const cam = this.stream && this.stream.getVideoTracks()[0];
        if (this.call) await this.call.replaceTrack('video', cam || null);
        this.#emit('local', {});
    }

    /* ---------- records (notes, check-ins, scale results, homework): stay on this device ---------- */
    addCheckin(entry) { this.save(r => { r.checkins = [...(r.checkins || []), { at: Date.now(), ...entry }]; }); }
    addScale(entry) { this.save(r => { r.scales = [...(r.scales || []), { at: Date.now(), ...entry }]; }); }
    addHomework(entry) { this.save(r => { r.homework = [...(r.homework || []), { at: Date.now(), ...entry }]; }); }
    setNotes(text) { this.save(r => { r.notes = text; }); }

    /* ---------- leaving ---------- */
    #finish(by) {
        if (this.state === 'ended') return;
        this.#setState('ended');
        this.save(r => { r.endedAt = Date.now(); });
        this.#emit('ended', { by });
        this.#teardown();
    }
    leave({ end = false } = {}) {
        if (this.state === 'ended') return;
        if (this.call) {
            if (this.role === 'host' && end) this.call.sendData({ t: 'end' }); else this.call.sendData({ t: 'bye' });
        }
        if (this.role === 'host' && end && this.signaling) this.signaling.endRoom();
        if (this.role === 'guest' && this.signaling) this.signaling.leaveLobby();
        // give the goodbye a moment to leave before the connection closes
        const by = this.role;
        this.#setState('ended');
        this.save(r => { r.endedAt = Date.now(); });
        this.#emit('ended', { by, self: true });
        setTimeout(() => this.#teardown(), 250);
    }
    #teardown() {
        clearTimeout(this.readyTimer);
        if (this.call) this.call.close();
        if (this.signaling) this.signaling.dispose();
        if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    }
}
