// signaling/firebase.js: the real back end. Connects the two people (waiting room and call set-up) through the
// RehabVerve Firebase Realtime Database. Video and audio never touch it: they go directly between the two devices
// (or through a TURN relay when a network blocks that).
import { CONFIG } from '../config.js';

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = true;
        const timer = setTimeout(() => { s.remove(); reject(Object.assign(new Error('The connection service took too long to load.'), { code: 'offline' })); }, 20000);
        s.onload = () => { clearTimeout(timer); resolve(); };
        s.onerror = () => { clearTimeout(timer); s.remove(); reject(Object.assign(new Error('Could not reach the connection service. Check your internet.'), { code: 'offline' })); };
        document.head.append(s);
    });
}

let loading;
function loadFirebase() {
    if (!loading) {
        loading = (async () => {
            if (!window.firebase) {
                await loadScript(`${CONFIG.sdkBase}firebase-app-compat.js`);
                await Promise.all([loadScript(`${CONFIG.sdkBase}firebase-auth-compat.js`), loadScript(`${CONFIG.sdkBase}firebase-database-compat.js`)]);
            }
            if (!window.firebase.apps.length) window.firebase.initializeApp(CONFIG.firebase);
            return window.firebase;
        })().catch(err => { loading = null; throw err; });
    }
    return loading;
}

function friendly(err) {
    const code = String((err && err.code) || '');
    if (/operation-not-allowed|admin-restricted/.test(code)) return Object.assign(new Error('Guest sign-in is switched off for this service. Ask the RehabVerve team to turn on Anonymous sign-in.'), { code: 'guest-disabled' });
    if (/network/.test(code)) return Object.assign(new Error('No internet connection.'), { code: 'offline' });
    if (/PERMISSION_DENIED/i.test(String(err && err.message))) return Object.assign(new Error('The service rules are not updated yet. Ask the RehabVerve team to publish database.rules.json.'), { code: 'rules' });
    return err;
}

export class FirebaseSignaling {
    constructor(roomId) { this.kind = 'firebase'; this.roomId = roomId; this.offs = []; }

    async init() {
        try {
            const fb = await loadFirebase();
            this.fb = fb;
            this.db = fb.database();
            this.auth = fb.auth();
            let user = this.auth.currentUser;
            if (!user) user = await new Promise(res => { const un = this.auth.onAuthStateChanged(u => { un(); res(u); }); });
            if (!user) user = (await this.auth.signInAnonymously()).user;
            this.uid = user.uid;
            this.ref = this.db.ref(`rooms/${this.roomId}`);
            this.TS = fb.database.ServerValue.TIMESTAMP;
            return { uid: this.uid };
        } catch (err) { throw friendly(err); }
    }

    async createRoom({ hostName, minutes }) {
        try {
            const host = (await this.ref.child('host').once('value')).val();
            if (host && host !== this.uid) throw Object.assign(new Error('This room code is already in use.'), { code: 'room-exists' });
            // One value at a time: each write is checked by its own rule (the first writer of `host` owns the room)
            if (!host) await this.ref.child('host').set(this.uid);
            await this.ref.child('hostName').set(hostName);
            await this.ref.child('minutes').set(minutes);
            await this.ref.child('state').set('open');
            if (!host) await this.ref.child('createdAt').set(this.TS);
        } catch (err) { throw friendly(err); }
    }

    async getRoom() {
        try {
            const keys = ['host', 'hostName', 'minutes', 'state'];
            const vals = await Promise.all(keys.map(k => this.ref.child(k).once('value').then(s => s.val())));
            if (!vals[0]) return null;
            return Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
        } catch (err) { throw friendly(err); }
    }

    async knock({ name }) {
        const mine = this.ref.child(`lobby/${this.uid}`);
        try {
            await mine.set({ name, at: this.TS });
            mine.onDisconnect().remove();
        } catch (err) { throw friendly(err); }
    }
    async admit(uid) { await this.ref.child(`admitted/${uid}`).set(true); await this.ref.child(`lobby/${uid}`).remove().catch(() => {}); }
    async decline(uid) { await this.ref.child(`admitted/${uid}`).set(false); await this.ref.child(`lobby/${uid}`).remove().catch(() => {}); }
    async endRoom() { await this.ref.child('state').set('ended').catch(() => {}); }
    async leaveLobby() { await this.ref.child(`lobby/${this.uid}`).remove().catch(() => {}); }

    send(to, { type, data }) {
        this.ref.child(`signal/${to}`).push({ from: this.uid, type, data: typeof data === 'string' ? data : JSON.stringify(data), at: this.TS }).catch(() => {});
    }

    #listen(ref, event, fn) { ref.on(event, fn, () => {}); const off = () => ref.off(event, fn); this.offs.push(off); return off; }

    onRoom(cb) {
        const state = {};
        const keys = ['host', 'hostName', 'minutes', 'state'];
        const offs = keys.map(k => this.#listen(this.ref.child(k), 'value', snap => { state[k] = snap.val(); cb(state.host ? { ...state } : null); }));
        return () => offs.forEach(o => o());
    }
    onLobby(cb) {
        return this.#listen(this.ref.child('lobby'), 'value', snap => {
            const v = snap.val() || {};
            cb(Object.entries(v).map(([uid, x]) => ({ uid, name: x && x.name, at: x && x.at })));
        });
    }
    onAdmission(cb) {
        let admitted = null, waiting = false;
        const emit = () => cb(admitted === true ? 'admitted' : admitted === false ? 'declined' : waiting ? 'waiting' : 'none');
        const a = this.#listen(this.ref.child(`admitted/${this.uid}`), 'value', s => { admitted = s.val(); emit(); });
        const b = this.#listen(this.ref.child(`lobby/${this.uid}`), 'value', s => { waiting = s.exists(); emit(); });
        return () => { a(); b(); };
    }
    onMessage(cb) {
        const inbox = this.ref.child(`signal/${this.uid}`);
        return this.#listen(inbox, 'child_added', snap => {
            const m = snap.val();
            snap.ref.remove().catch(() => {});
            if (!m || !m.from) return;
            let data = m.data;
            try { data = JSON.parse(m.data); } catch (e) { /* plain string */ }
            cb({ from: m.from, type: m.type, data });
        });
    }

    dispose() { this.offs.forEach(o => o()); this.offs = []; }
}
