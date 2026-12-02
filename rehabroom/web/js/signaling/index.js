// signaling/index.js: picks the back end. Practice mode (this device only) or the real service.
import { settings } from '../store.js';
import { LocalSignaling } from './local.js';
import { FirebaseSignaling } from './firebase.js';

export function usePractice() {
    return settings.get('practice') === true || /[?&]practice=1\b/.test(location.search) || /[?&]practice=1\b/.test(location.hash);
}
export function createSignaling(roomId) {
    return usePractice() ? new LocalSignaling(roomId) : new FirebaseSignaling(roomId);
}
