# RehabRoom

Private video sessions made for therapy. A stand-alone app by RehabVerve: calm waiting room, "take a moment"
pause and breathing, check-ins, PHQ-9 / GAD-7, notes, whiteboard, chat, practice to take home, quick exit.
Light and dark themes follow the device. One codebase, three apps:

| App | Folder | How to get it |
| --- | --- | --- |
| Web app (SPA + PWA, installable, works offline for the shell) | `web/` | Published with the site: `https://www.rehabverve.com.ng/rehabroom/web/` |
| Windows desktop (installer + portable `.exe`) | `desktop/` | GitHub Actions → **RehabRoom apps** → artifact `RehabRoom-Windows` |
| Android (`.apk`) | `android/` | GitHub Actions → **RehabRoom apps** → artifact `RehabRoom-Android` |

The desktop and Android apps carry their own copy of `web/` and open the same rooms as the browser, so a therapist
on Windows can see a client on a phone browser, and so on.

## How a session works

1. The therapist taps **Start a session**, checks camera and microphone, and gets a private link and code.
2. The client opens the link (or types the code), checks their setup, and waits in a calm waiting room.
3. The therapist **admits** them. Video and audio then go straight between the two devices (WebRTC, encrypted).
4. Sessions are 1:1 and are **not recorded**. Notes, check-in answers and scores stay on each person's device.

If the connection is weak, RehabRoom steps down on its own: normal video → data saver → audio only.

## Set-up (once)

The call itself needs no server. Only the short messages that introduce the two devices go through Firebase
(Realtime Database, the same project as the RehabVerve site):

1. **Publish the database rules.** `database.rules.json` (repo root) now contains a `rooms` section. Publish it:
   Firebase console → Realtime Database → Rules → paste the file → Publish. (The `deploy-firebase.yml` workflow
   does the same when its secret is set.)
2. **Turn on anonymous sign-in.** Firebase console → Authentication → Sign-in method → Anonymous → Enable.
   Clients and therapists are never asked to create an account; this only gives each device an anonymous id so
   the rules can tell the host from the guest.
3. **(Recommended) add a TURN relay.** Most connections work with the free STUN servers already configured, but
   some office, hospital and mobile networks block direct connections. Add a relay in `web/js/config.js`
   (`iceServers`), for example a Twilio Network Traversal, Metered or self-hosted coturn server:
   `{ urls: ['turn:turn.example.com:443?transport=tcp'], username: '…', credential: '…' }`.
   Relay credentials in a public file are visible to anyone, so use a plan with usage limits, or mint short-lived
   credentials from a Cloud Function.
4. After changing anything under `web/`, run `node rehabroom/tools/sync-sw.js` (the repo check
   `node scripts/check.js` fails if you forget).

### Practice mode
Settings → **Practice on this device** lets you try everything with two windows of the same browser, no
internet and no Firebase. Turn it off for real sessions.

## Build the apps

Releases are built by GitHub Actions (`.github/workflows/rehabroom-apps.yml`). Run the workflow from the Actions tab,
or push a tag such as `rehabroom-v1.0.0` to also attach the files to a GitHub Release.

* **Windows**: `cd rehabroom/desktop && npm install && npm start` to run, `npm run dist` to build
  `dist/RehabRoom-<version>-nsis.exe` (installer) and `…-portable.exe`. The installer is unsigned, so Windows
  SmartScreen shows "unknown publisher" until you add a code-signing certificate (`CSC_LINK`, `CSC_KEY_PASSWORD`).
* **Android**: `cd rehabroom/android && npm install && npx cap sync android`, then open `android/` in Android Studio, or
  `cd android && ./gradlew assembleDebug`. The CI APK is a debug-signed build you can sideload. For the Play Store,
  create a release keystore and build a signed `.aab` (see https://capacitorjs.com/docs/android).
* To release a new version, bump `version` in `desktop/package.json`, `versionName`/`versionCode` in
  `android/android/app/build.gradle`, and `VERSION` in `web/js/main.js`.

Session links opened on a phone with the Android app installed open in the app (`MainActivity.java`).
When the apps share a link, they use `publicUrl` in `web/js/config.js`
(default `https://www.rehabverve.com.ng/rehabroom/web/`).

## Tests

```
npm i -D playwright               # once, anywhere (or use an existing install)
node rehabroom/tests/flow.test.js light       # host + client run a whole session through the screens
node rehabroom/tests/flow.test.js dark m      # same, dark theme, phone size
EXIT=1 node rehabroom/tests/flow.test.js      # quick exit (Esc twice)
xvfb-run -a node rehabroom/tests/electron.smoke.js   # desktop shell (after `npm install` in desktop/)
```

`node scripts/check.js` (also run on every pull request) checks syntax, links and the offline file list.

## Privacy and safety notes

* No recording. A recording option, if ever added, must require both people's consent each session.
* Scores (PHQ-9, GAD-7) go only to the therapist; an answer to item 9 raises a visible flag.
* **Quick exit** (Esc twice, or the button in the panel) leaves the call, clears this device's record of that
  session and opens a neutral page. Quick exit protects privacy; it does not replace a safety plan.
* The "I need help" panel shows the helplines set in `web/js/config.js`. Replace them with ones that match where
  your clients live.
* PHQ-9 and GAD-7 are free to use (Pfizer); they are screening tools, not diagnoses.

See `docs/ARCHITECTURE.md` for how it is built.
