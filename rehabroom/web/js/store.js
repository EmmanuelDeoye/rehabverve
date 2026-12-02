// store.js: settings, recent sessions and per-session records. Everything stays on this device (localStorage).

const read = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ } };

const DEFAULTS = {
    name: '',
    theme: 'system',       // system | light | dark
    motion: 'system',      // system | reduce
    dataSaver: false,      // start with small video
    autoSaver: true,       // step down on a weak connection
    captions: false,
    quickExit: true,       // press Esc twice to leave at once
    layout: 'face',        // face | side | focus
    practice: false        // practice mode: this device only, no internet needed
};
const listeners = new Set();

export const settings = {
    all: () => ({ ...DEFAULTS, ...read('rr-settings', {}) }),
    get: key => settings.all()[key],
    set(patch) {
        const next = { ...settings.all(), ...patch };
        write('rr-settings', next);
        listeners.forEach(fn => fn(next, patch));
        return next;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
};

export const recent = {
    list: () => read('rr-recent', []),
    add(entry) {
        const list = recent.list().filter(r => r.id !== entry.id);
        list.unshift({ ...entry, at: Date.now() });
        write('rr-recent', list.slice(0, 8));
    },
    remove(id) { write('rr-recent', recent.list().filter(r => r.id !== id)); },
    clear() { write('rr-recent', []); }
};

// What happened in one session (notes, check-ins, scale scores, homework). Never uploaded.
export const records = {
    load: id => read(`rr-rec-${id}`, null),
    save: (id, data) => write(`rr-rec-${id}`, data),
    update(id, fn) { const cur = records.load(id) || {}; const next = fn(cur) || cur; records.save(id, next); return next; },
    remove: id => { try { localStorage.removeItem(`rr-rec-${id}`); } catch (e) { /* ignore */ } }
};
