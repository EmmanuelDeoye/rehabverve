// signaling/local.js: "practice mode". Two windows or tabs of this browser on this device can have a session with
// each other with no internet and no account. It is also what the automated tests use.
// Rooms live in localStorage; messages travel on a BroadcastChannel.
import { randomId } from '../util.js';

const CHANNEL = 'rehabroom-local-v1';
const keyOf = id => `rr-local-room-${id}`;

const publicRoom = r => (r ? { host: r.host, hostName: r.hostName, minutes: r.minutes, state: r.state } : null);
const lobbyList = r => Object.entries(r.lobby || {}).map(([uid, v]) => ({ uid, name: v.name, at: v.at }));
const admissionOf = (r, uid) => {
    if (!r) return 'none';
    if (r.admitted && r.admitted[uid] === true) return 'admitted';
    if (r.admitted && r.admitted[uid] === false) return 'declined';
    if (r.lobby && r.lobby[uid]) return 'waiting';
    return 'none';
};

export class LocalSignaling {
    constructor(roomId) {
        this.kind = 'local';
        this.roomId = roomId;
        let uid = sessionStorage.getItem('rr-uid');
        if (!uid) { uid = `l_${randomId(12)}`; sessionStorage.setItem('rr-uid', uid); }
        this.uid = uid;
        this.bc = new BroadcastChannel(CHANNEL);
        this.cbs = { room: new Set(), lobby: new Set(), admission: new Set(), message: new Set() };
        this.bc.onmessage = e => this.#incoming(e.data);
    }

    async init() { return { uid: this.uid }; }

    #read() { try { return JSON.parse(localStorage.getItem(keyOf(this.roomId))); } catch (e) { return null; } }
    #write(room) {
        localStorage.setItem(keyOf(this.roomId), JSON.stringify(room));
        this.bc.postMessage({ t: 'room', room: this.roomId });
        this.#fire();
    }
    #fire() {
        const room = this.#read();
        this.cbs.room.forEach(cb => cb(publicRoom(room)));
        if (room && room.host === this.uid) this.cbs.lobby.forEach(cb => cb(lobbyList(room)));
        this.cbs.admission.forEach(cb => cb(admissionOf(room, this.uid)));
    }
    #incoming(d) {
        if (!d || d.room !== this.roomId) return;
        if (d.t === 'room') this.#fire();
        else if (d.t === 'msg' && d.to === this.uid) this.cbs.message.forEach(cb => cb({ from: d.from, type: d.type, data: d.data }));
    }

    async createRoom({ hostName, minutes }) {
        const cur = this.#read();
        if (cur && cur.host !== this.uid) throw Object.assign(new Error('This room code is already in use.'), { code: 'room-exists' });
        this.#write({ ...(cur || { lobby: {}, admitted: {}, createdAt: Date.now() }), host: this.uid, hostName, minutes, state: 'open' });
    }
    async getRoom() { return publicRoom(this.#read()); }

    async knock({ name }) {
        const room = this.#read();
        if (!room) throw Object.assign(new Error('Room not found'), { code: 'no-room' });
        room.lobby = { ...(room.lobby || {}), [this.uid]: { name, at: Date.now() } };
        this.#write(room);
    }
    async admit(uid) {
        const room = this.#read();
        if (!room || room.host !== this.uid) return;
        room.admitted = { ...(room.admitted || {}), [uid]: true };
        if (room.lobby) delete room.lobby[uid];
        this.#write(room);
    }
    async decline(uid) {
        const room = this.#read();
        if (!room || room.host !== this.uid) return;
        room.admitted = { ...(room.admitted || {}), [uid]: false };
        if (room.lobby) delete room.lobby[uid];
        this.#write(room);
    }
    async endRoom() {
        const room = this.#read();
        if (room && room.host === this.uid) this.#write({ ...room, state: 'ended' });
    }
    async leaveLobby() {
        const room = this.#read();
        if (room && room.lobby && room.lobby[this.uid]) { delete room.lobby[this.uid]; this.#write(room); }
    }

    send(to, { type, data }) { this.bc.postMessage({ t: 'msg', room: this.roomId, to, from: this.uid, type, data }); }

    onRoom(cb) { this.cbs.room.add(cb); cb(publicRoom(this.#read())); return () => this.cbs.room.delete(cb); }
    onLobby(cb) { this.cbs.lobby.add(cb); const r = this.#read(); if (r && r.host === this.uid) cb(lobbyList(r)); return () => this.cbs.lobby.delete(cb); }
    onAdmission(cb) { this.cbs.admission.add(cb); cb(admissionOf(this.#read(), this.uid)); return () => this.cbs.admission.delete(cb); }
    onMessage(cb) { this.cbs.message.add(cb); return () => this.cbs.message.delete(cb); }

    dispose() { Object.values(this.cbs).forEach(s => s.clear()); this.bc.close(); }
}
