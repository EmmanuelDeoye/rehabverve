# Plan: RehabVerve Sessions — an in-built video and conference room for advanced teletherapy

Status: **draft, first decisions made**. Nothing in this plan is built yet.

Decisions so far (owner): **(1) peer-to-peer WebRTC first** (own signalling on Firebase plus a rented TURN relay, option A in section 3);
**(2) first release is 1:1 sessions only**; **(3) recording is not in the first release; it may be added later, only with both people's consent.**
Consequences: the room is built behind the thin engine interface from section 3 so a group-capable engine (LiveKit) can replace it for Phase 3;
TURN credentials are minted by a Cloud Function, so the functions must be deployed first; group and family rooms move to Phase 3 as already planned. It lists what we would build, in what order,
the options for the video engine, the clinical and legal safeguards, and the decisions needed from the owner.

## 1. Goal

Today a teletherapy booking ends with the care team arranging a call elsewhere (WhatsApp, Zoom, Meet). The goal is
that **the whole session happens inside RehabVerve**: the client taps **Join** in *My bookings*, the therapist
taps **Start** in their dashboard, and they meet in a private room that works in the browser and the installed app,
on a cheap Android phone over a weak connection, with the tools a therapist actually needs.

Design principles

1. **Private by default.** Encrypted media, no recording unless both people agree, nothing stored that is not needed.
2. **Works on real networks.** Audio first, video optional, adapts to weak and expensive data, reconnects quickly.
3. **Clinician-first.** Notes, scales, whiteboard and homework are part of the room, not separate apps.
4. **Safe.** A visible crisis route for clients, an escalation routine for therapists, guardian rules for children.
5. **No installs.** Browser and PWA only (Chrome on Android, Safari on iPhone, desktop browsers).
6. **Fits what exists.** Sessions hang off the existing booking and intake records; the look is the current design system.

## 2. What “advanced teletherapy” means here — features by phase

| Area | Phase 1 (MVP) | Phase 2 (clinical tools) | Phase 3 (group & scale) |
|------|---------------|--------------------------|-------------------------|
| Room | 1:1 video/audio, mute, camera off, switch camera, leave | Screen share, in-room chat, file share | Group and family sessions (3–12 people), breakout for couples/parents |
| Joining | Join button from the booking, device and bandwidth check, **waiting room** (therapist admits) | Reminder 24 h and 10 min before (WhatsApp/push/e-mail), calendar file | Recurring series, rescheduling inside the app |
| Network | Audio-first, **data-saver** mode, network indicator, auto-reconnect | Auto-downgrade to audio, resume after drop | Simulcast for groups, regional servers |
| Therapist tools | Private session notes (draft) | **Standard scales** (PHQ-9, GAD-7, AUDIT, DAST-10, child strengths/difficulties items) filled in-room and charted over time, shared **whiteboard**, breathing/grounding exercises, homework to the client | Treatment plan goals and progress view, outcome dashboard, supervision/second-clinician “sit-in” with consent |
| Safety | **Crisis button** for the client (112 + care team alert), session guardrails text | Escalation checklist for the therapist, minor + guardian flow | Audit log, incident report workflow |
| Accessibility | Large controls, keyboard operable, works with screen readers | Live captions (device speech recognition where available) | Interpreter seat |
| Admin | Session list and status, no-show tracking | Quality report per session (drops, bandwidth) | Usage and outcome analytics |
| AI (optional, consent-gated) | — | Therapist-requested **draft summary** of their own notes | Between-session check-in prompts |

Everything in Phase 3 and the AI items are optional until Phases 1–2 prove themselves.

## 3. The video engine: three options

| | A. Our own peer-to-peer (WebRTC) | B. Managed service with a JavaScript SDK | C. Self-hosted open-source SFU |
|---|---|---|---|
| What it is | Browsers connect directly; we only run signalling (Firebase) and rent a TURN relay | A provider runs the media servers and SDK (examples: LiveKit Cloud, Daily, 100ms, Agora, Jitsi as a Service) | We run LiveKit (open source) or mediasoup on our own server(s) |
| Best for | 1:1 sessions | 1:1 and groups, fastest to ship | Long-term cost control, data location |
| Group calls | Poor beyond about 3–4 people | Good | Good |
| Effort to ship | Medium (we write the call logic and handle edge cases) | Low | High (servers, scaling, monitoring) |
| Running cost | Lowest: only relayed calls cost money | Per participant-minute or per GB; grows with use | Fixed servers plus bandwidth; cheapest at scale |
| Media path / data protection | Direct between the two people where possible, otherwise via TURN | Through the vendor’s servers (check where) | Through our servers (we choose the country) |
| Lock-in | None | Medium (SDK and billing) | None |

**Recommendation.** Build the room against **one thin internal interface** (`join`, `leave`, `mute`, `shareScreen`, events), so the engine can change.
Start with **B using an open-source-compatible vendor (LiveKit Cloud)**: one engine for 1:1 *and* groups, end-to-end encryption support,
and the option to move to **C** (self-hosting the same software) when volume justifies it. Use **A** only if cost at launch must be
close to zero and sessions are strictly 1:1. Before committing, run a **latency and quality test from Lagos, Abuja and Port Harcourt on MTN, Airtel, Glo
and home broadband** against the nearest regions of the shortlisted vendors (a one-week spike, see §9).

## 4. How it fits the app

```
Booking (exists)  ──►  Session (new)  ──►  Room (new screen: #/session/<id>)
  bookings/{id}        sessions/{id}          engine + tools
```

* **Session record** (Realtime Database): `bookingId`, `hostUid` (therapist), `clientUid`, `participants`, `kind` (1:1 | family | group),
  `status` (scheduled → waiting → live → ended | missed | cancelled), `startsAt`, `endsAt`, `consent` (recording, AI notes), `quality` (counts only).
* **Cloud Functions** (need the functions to be deployed, see docs/SETUP.md):
  `createSession` (when a booking is confirmed), `joinSession` (checks the caller is on the booking, returns a short-lived room token and, for option A, TURN credentials),
  `endSession`, `sessionReminders` (scheduled), `flagCrisis` (notifies the care team).
* **Rules**: only the therapist, the client and admins can read a session; participants cannot change `hostUid`, `clientUid` or `status` directly (functions do);
  session notes live under the therapist’s own path, unreadable by the client.
* **Screens**: *Join* button in **My bookings** and in the therapist’s **Booking requests**; a pre-join check (camera, microphone, speaker, bandwidth) → waiting room → the room.
* **Notifications**: web push (installed app), WhatsApp deep link, e-mail; the booking confirmation already collects the phone number.
* **Data**: media is not stored. Stored: session metadata, therapist notes, scale scores, homework, consent flags, an audit trail of who joined and when.

## 5. The room (UX sketch)

* **Client view:** one large video of the therapist, small self view, three big buttons (microphone, camera, leave), a **“I need help now”** button, a quiet network indicator, optional captions.
* **Therapist view:** the same, plus a side panel with tabs: **Notes**, **Scales**, **Whiteboard**, **Exercises**, **Homework**, **Client info** (intake summary and safety flags from the intake).
* **Phones:** portrait layout, controls within thumb reach, panels as bottom sheets, picture-in-picture when the user leaves the tab.
* **Look:** the existing Neomorphic design with the dark theme (a calm dark room by default, because it is easier on the eyes and on the battery).

## 6. Clinical and safety design

* **Crisis route.** The client’s help button opens a card with 112 and the care team’s phone, and silently alerts the care team with the session id (and location only if the client agrees). The therapist sees a prompt to follow the escalation checklist.
* **Therapist escalation checklist** (written with a licensed clinician): assess immediate risk, stay on the call, contact emergency services, inform a nominated contact, document, report.
* **Intake flags carry over.** The existing intake safety answers (self-harm, withdrawal risk) show to the therapist before the session starts.
* **Children and teens.** Guardian consent recorded at booking; a guardian can be a second participant; therapists cannot start a session with a minor unless the consent is on file.
* **Identity.** Therapists are verified (existing process). Clients sign in; the waiting room shows the name on the booking; the therapist admits.
* **Recording.** Off. If ever added: both people agree for each session, the therapist cannot start it silently, files are encrypted, retained for a stated period and deletable on request.
* **Scales** (all free to use): PHQ-9, GAD-7 (screening and monitoring for depression and anxiety), AUDIT (alcohol), DAST-10 (drug use), plus child measures chosen with the clinicians. Scores guide the therapist; they are never shown to the client as a diagnosis.
* **AI help (optional).** Only if the therapist asks, only with the client’s consent, only on text the therapist typed, never on audio or video. The summary is a draft the therapist edits. Using a third-party AI service for health information needs the privacy policy and a legal check first.

## 7. Privacy, security and law

* **Encryption in transit** is built into WebRTC (DTLS-SRTP). For options B and C we add **end-to-end encryption** so the media servers cannot read the call, where the SDK supports it on the target browsers.
* **Nigeria Data Protection Act 2023.** Health data is sensitive: lawful basis and explicit consent, data minimisation, retention limits, a data-protection impact assessment, a named data-protection contact, breach notification, and rules on **transfers abroad** (media servers or TURN outside Nigeria). Other countries’ laws apply to clients who live there (for example Ghana and Kenya).
  *This plan is not legal advice; have a Nigerian data-protection lawyer review the design and the privacy policy before launch, and check whether RehabVerve must register with the NDPC.*
* **Access control:** rules and functions as in §4; room tokens last for the session only; admins cannot join a room silently.
* **Logging:** no media, no transcripts; metadata only; access to notes is logged.
* **Terms and privacy updates** to describe video sessions, consent and retention.
* **Professional regulation:** therapists remain responsible under their own licensing bodies (for example for practising across states and countries). The terms should say so.

## 8. African-network engineering

* Audio-first: join with camera off by default on weak connections; **data-saver** mode (small video, low frame rate).
* Adaptive quality and **simulcast** (SFU), a clear network indicator, automatic reconnect, **TURN over TCP/443** for restrictive networks, and a rapid fallback to audio.
* **Pre-join test** that measures bandwidth and warns before the session, not during it.
* **Phone fallback:** if the connection fails twice, the room shows the therapist’s call-back number or a WhatsApp call link (the care team’s existing channel).
* **Battery and heat:** limit resolution on low-end phones; stop video in the background.
* **Test matrix:** common Android phones (Tecno, Infinix, Samsung A-series, Itel), iPhone Safari, Chrome and Edge on Windows, Safari on Mac, at 3G-like, 4G and Wi-Fi speeds, with network throttling.

## 9. Delivery plan (rough, one developer plus part-time clinical advisor)

| Phase | What | Rough effort |
|-------|------|--------------|
| 0. Decisions and spikes | Choose engine; latency test from Nigerian networks; privacy and legal review started; clinical advisor chosen; wireframes | 1–2 weeks |
| 1. MVP 1:1 | Functions deployed; sessions linked to bookings; join, waiting room, room, data-saver, reconnect; reminders; crisis button; admin session list; privacy text | 4–5 weeks |
| 2. Clinical tools | Notes, scales and charts, whiteboard, exercises, homework, screen and file share, captions, minors and guardian flow, quality report | 4 weeks |
| 3. Group and scale | Group and family rooms, recurring series, simulcast, second-clinician sit-in, analytics, optional regional servers or self-hosting | 4–6 weeks |
| 4. Optional AI | Consent-gated note drafting, between-session prompts | 2–3 weeks, only after a legal check |

Pilot with a handful of therapists and clients for two to four weeks after Phase 1 before widening.

## 10. Cost model

Cost is almost entirely **bandwidth through servers**. A rough estimate:
`cost ≈ participant-minutes × bitrate × price per GB (or the vendor’s per-minute price)`.
For example, a 40-minute session at about 300 kb/s per person is roughly **90 MB per participant**; relayed or SFU traffic is billed on that, while direct
peer-to-peer connections cost nothing. Check each vendor’s current price list during Phase 0 and model 100, 500 and 2,000 sessions a month. Other costs:
Firebase (Blaze plan), push/WhatsApp messaging, monitoring, and developer time.

## 11. Risks and how we handle them

| Risk | Handling |
|------|----------|
| Weak connections spoil sessions | Audio-first, data-saver, phone fallback, pre-join test, real-network testing |
| A client is in crisis during a call | Crisis button, escalation checklist, flags from intake, clinical advisor’s protocol |
| Privacy or regulatory breach | Consent-first design, minimal data, legal review, encryption, no recording by default |
| Vendor cost or lock-in | Engine behind one interface, option to self-host the open-source engine |
| Browser quirks (iOS Safari, in-app browsers) | Test matrix, clear “open in Chrome/Safari” guidance, PWA install prompt |
| Therapists find it harder than Zoom | Pilot, short onboarding video, mock sessions, feedback loop |
| Scope creep | Ship Phase 1 first and measure |

## 12. Success measures

Sessions that start on time; connection success on the first try; sessions finished without a drop; therapist and client ratings;
no-show rate before and after reminders; share of bookings that become repeat sessions; zero privacy incidents.

## 13. Decisions needed from the owner

1. ~~Engine~~ **Decided: peer-to-peer first.**
2. ~~Launch scope~~ **Decided: 1:1 only.**
3. ~~Recording~~ **Decided: not at launch; possibly later with both parties’ consent.**
4. **Who builds and reviews:** who is the clinical advisor, and who will review the privacy and data-protection design?
5. **Budget and timing:** monthly cost ceiling for the video service, and the target launch date.
6. **Existing practice:** do therapists already use another video tool whose workflow we should match?

## 14. Before we start

* Deploy the Cloud Functions (docs/SETUP.md), because room tokens, reminders and crisis alerts run there.
* Open an account with the chosen vendor, or an infrastructure account if self-hosting.
* Pick 3–5 pilot therapists and a clinical advisor.
* Book the legal review.
