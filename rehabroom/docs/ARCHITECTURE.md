# How RehabRoom is built

* `web/` is a plain ES-module single-page app: no build step, no framework. Routes (hash based): `#/`, `#/start`,
  `#/join/<code>`, `#/check/<id>`, `#/room/<id>`, `#/summary/<id>/<role>`, `#/settings`.
* `web/js/call.js`: one WebRTC peer connection using "perfect negotiation" (host impolite, guest polite), a
  negotiated data channel (id 0) for chat and tools, ICE restart, and a stats loop that grades quality
  (good / fair / poor). `session.js` steps the video profile down (normal → data saver → audio) when it is poor.
* `web/js/signaling/`: two interchangeable back ends. `firebase.js` uses Realtime Database
  (`rooms/{room}/{host,hostName,minutes,state,lobby,admitted,signal}`) with anonymous auth; `local.js` uses
  BroadcastChannel + localStorage for practice mode and tests.
* Hand-shake: client knocks (lobby) → host admits → client sends `ready` → host creates the call and sends
  `reset` → client creates its side → offer / answer / candidates flow as `rtc` messages.
* Rules: `tools/build-rules.js` (repo root) generates `database.rules.json`. Room owner = first writer of
  `host`; only the recipient can read `signal/{uid}`; messages need an admitted sender and are size-limited.
* `web/js/tools/`: breathing and grounding (`moment.js`), questionnaires (`scales.js`), whiteboard (`board.js`),
  captions (`captions.js`, browser speech recognition). `web/js/ui/`: the screens.
* Design tokens for light and dark (`web/css/tokens.css`) follow `prefers-color-scheme`; Settings can force one.
* Desktop (`desktop/main.js`) serves the bundled `web/` on `127.0.0.1` (a secure context, so camera access works
  and ES modules load) and allows camera / microphone for that origin only. Android uses Capacitor with
  `webDir: ../web` and the `https` scheme.
