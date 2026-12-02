// ui/settings.js
import { h, icon, toast, confirmDialog } from '../util.js';
import { settings, recent } from '../store.js';
import { applyTheme } from '../theme.js';
import { captionsSupported } from '../tools/captions.js';

export function settingsView({ go, install, version }) {
    const s = settings.all();
    const sw = (label, key, hint) => h('label', { class: 'switch', style: { justifyContent: 'space-between', width: '100%' } },
        h('span', null, label, hint ? h('div', { class: 'small muted' }, hint) : null),
        h('input', { type: 'checkbox', checked: !!s[key], onchange: e => settings.set({ [key]: e.target.checked }) }), h('span', { class: 'track' }));
    const seg = (key, options) => h('div', { class: 'seg' }, options.map(([v, label, ico]) => h('label', null, h('input', { type: 'radio', name: key, value: v, checked: s[key] === v, onchange: () => settings.set({ [key]: v }) }), h('span', null, ico ? icon(ico) : null, label))));
    const name = h('input', { class: 'input', value: s.name, maxlength: 60, placeholder: 'Used in sessions', 'aria-label': 'Your name', onchange: e => settings.set({ name: e.target.value.trim() }) });
    const el = h('div', { class: 'stack-lg' },
        h('h1', { style: { fontSize: '1.8rem' } }, 'Settings'),
        h('div', { class: 'card stack' }, h('h3', null, 'You'), h('label', { class: 'field' }, h('span', null, 'Your name'), name)),
        h('div', { class: 'card stack' }, h('h3', null, 'Appearance'),
            h('div', { class: 'field' }, h('span', null, 'Theme'), seg('theme', [['system', 'Device', 'desktop'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']])),
            h('div', { class: 'field' }, h('span', null, 'Animation'), seg('motion', [['system', 'Normal'], ['reduce', 'Reduce motion']]))),
        h('div', { class: 'card stack' }, h('h3', null, 'Calls'),
            sw('Use less data', 'dataSaver', 'Start with smaller video'),
            sw('Step down automatically', 'autoSaver', 'Lower the quality, then pause video, when the connection is weak'),
            captionsSupported() ? sw('Live captions', 'captions', 'Show spoken words on screen') : null,
            sw('Quick exit with Esc twice', 'quickExit', 'Leaves the session at once and clears what this device kept')),
        h('div', { class: 'card stack' }, h('h3', null, 'Practice mode'),
            sw('Practice on this device', 'practice', 'Try RehabRoom with two windows on this computer, no internet needed. Turn off for real sessions.')),
        install ? h('div', { class: 'card stack' }, h('h3', null, 'Install'), install) : null,
        h('div', { class: 'card stack' }, h('h3', null, 'Privacy'),
            h('p', { class: 'muted small' }, 'Sessions are not recorded. Video and audio go directly between you and the other person (or through an encrypted relay if your network needs one). Notes, check-ins and answers stay on this device. Only the short messages that connect the call pass through the RehabVerve service, and they are removed as soon as they are read.'),
            h('button', { class: 'btn', onclick: async () => { if (await confirmDialog({ title: 'Clear recent sessions?', text: 'This removes the list on the home screen. Session summaries stay until you delete them.', ok: 'Clear' })) { recent.clear(); toast('Cleared'); } } }, icon('trash'), 'Clear recent sessions')),
        h('p', { class: 'center small muted' }, `RehabRoom ${version} · by RehabVerve`),
        h('div', { class: 'center' }, h('button', { class: 'btn', onclick: () => go('#/') }, icon('arrow-back'), 'Back')));
    return { el };
}
