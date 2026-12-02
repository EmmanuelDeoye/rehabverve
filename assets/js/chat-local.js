// chat-local.js — "quick answers" for the RehabVerve Care chat.
// When the AI service cannot be reached (not deployed yet, offline, daily limit), the chat still helps:
// it understands common questions, searches the live directory and links to the right screens.
// Everything it shows comes from the public listings or from fixed text below — nothing is invented.
(function () {
    'use strict';
    const RV = window.RV;
    const D = RV.data;

    const CRISIS = /suicid|kill (my|him|her|them)?self|end (my|it all|my life)|want to die|don.?t want to (live|be here)|self[- ]?harm|hurt (my|him|her|them)self|cut myself|overdos|abus(e|ing|ed) me|beaten|chest pain|can.?t breathe|cannot breathe|stroke (signs|symptom)|severe bleeding|unconscious|seizure now/i;

    // What people say → the discipline to search
    const TOPICS = [
        [/physio|back pain|neck pain|knee|shoulder|stroke|paralys|walk|mobility|sciatica|arthritis|sport injur|fracture|spine|surgery recovery/i, 'physiotherapy'],
        [/speech|stammer|stutter|late talk|language delay|voice|swallow|aphasia/i, 'speech-therapy'],
        [/occupational|handwriting|sensory|daily living|fine motor/i, 'occupational-therapy'],
        [/depress|anxi|stress|panic|trauma|ptsd|grief|mental|mood|sleep|burn.?out|worr|lonely|psycholog|counsel|alcohol|drink|drug|substance|addict|tramadol|codeine|cannabis|weed|opioid|relapse|smok/i, 'psychology'],
        [/adhd|autis|behaviou?r|anger|tantrum|aggress|defian|school refusal/i, 'behaviour-therapy'],
        [/nurse|wound|bedsore|catheter/i, 'nursing'],
        [/doctor|physician|physiatr|medicine|prescri/i, 'doctor'],
        [/prosthe|orthot|amput|artificial limb|brace|splint/i, 'prosthetics-orthotics'],
        [/hearing|audiolog|deaf/i, 'audiology'],
        [/special educ|learning (difficulty|disab)|dyslex/i, 'special-education'],
        [/diet|nutrition|feeding|weight/i, 'dietetics'],
        [/social work/i, 'social-work']
    ];
    const PLACES = D.NIGERIA_STATES.map(s => s.replace(/ \(FCT\)/, ''))
        .concat(['Ikeja', 'Lekki', 'Yaba', 'Ikoyi', 'Surulere', 'Ogba', 'Port Harcourt', 'Ibadan', 'Abuja', 'Accra', 'Nairobi', 'Kumasi', 'Kampala', 'Johannesburg', 'Cape Town']);

    const stripTags = s => String(s == null ? '' : s).replace(/[\[\]()<>]/g, ' ').replace(/\s+/g, ' ').trim();
    const has = (text, re) => re.test(text);

    let cache = { at: 0, pros: [], centers: [] };
    async function listings() {
        if (Date.now() - cache.at < 5 * 60 * 1000 && (cache.pros.length || cache.centers.length)) return cache;
        const fb = RV.fb;
        if (!fb || !fb.db) return cache;
        const read = path => fb.db.ref(path).once('value').then(s => RV.list(s.val()).filter(x => x.status !== 'suspended')).catch(() => []);
        const [pros, centers] = await Promise.all([read('professionals'), read('centers')]);
        cache = { at: Date.now(), pros, centers };
        return cache;
    }

    const place = x => [x.city, x.state].filter(Boolean).join(', ') || x.location || '';
    const money = (n, cur) => RV.money ? RV.money(n, cur || 'NGN') : '';
    function fee(x) {
        const lo = money(x.priceMin, x.currency), hi = money(x.priceMax, x.currency);
        const unit = D.PRICE_UNITS[x.priceUnit] ? `/${D.PRICE_UNITS[x.priceUnit]}` : '';
        if (lo && hi && Number(x.priceMax) > Number(x.priceMin)) return `${lo}–${hi}${unit}`;
        return lo ? `from ${lo}${unit}` : '';
    }
    const where = (x, loc) => {
        if (!loc) return true;
        const hay = [x.city, x.state, x.country, x.location, x.address, x.coverage && x.coverage.areas, x.coverage && x.coverage.states].join(' ').toLowerCase();
        return hay.includes(loc.toLowerCase()) || (x.coverage && x.coverage.nationwide === true);
    };
    const rank = (a, b) => (b.featured === true) - (a.featured === true) || (b.verified === true) - (a.verified === true) || (Number(b.rating) || 0) - (Number(a.rating) || 0);

    async function findPeople(text, cat, loc, online) {
        const { pros } = await listings();
        const label = cat ? D.CATEGORIES.find(c => c.value === cat) : null;
        let list = pros.filter(p => (!cat || (D.listingCategory(p) || {}).value === cat) && where(p, loc) && (!online || (p.serviceModes && p.serviceModes.tele)));
        let widened = false;
        if (!list.length && loc) { list = pros.filter(p => (!cat || (D.listingCategory(p) || {}).value === cat) && (!online || (p.serviceModes && p.serviceModes.tele))); widened = list.length > 0; }
        list = list.sort(rank).slice(0, 3);
        const q = new URLSearchParams();
        if (cat) q.set('category', cat);
        if (loc) q.set('loc', loc);
        if (online) q.set('mode', 'tele');
        const seeAll = `#/professionals${q.toString() ? '?' + q : ''}`;
        const what = label ? label.label.toLowerCase() + 's' : 'professionals';
        if (!list.length) {
            return `I could not find ${what}${loc ? ` in ${loc}` : ''} listed right now.\n- [See everyone on the network](${seeAll})\n- [Try online therapy](#/teletherapy)`;
        }
        const lines = list.map(p => `- [${stripTags(p.name || 'RehabVerve professional')}](#/profile?id=${encodeURIComponent(p.id)}) — ${stripTags(p.job || (D.listingCategory(p) || {}).label || '')}${place(p) ? ', ' + stripTags(place(p)) : ''}${fee(p) ? ' · ' + fee(p) : ''}${p.verified === true ? ' · ✔ verified' : ''}`);
        return `${widened ? `Nobody listed in ${loc} yet, but these ${what} are on the network${online ? ' and work online' : ''}:` : `Here ${list.length === 1 ? 'is' : 'are'} ${list.length} ${list.length === 1 ? what.replace(/s$/, '') : what}${loc ? ` in ${loc}` : ''}${online ? ' who work online' : ''}:`}\n${lines.join('\n')}\n[See all ${what}](${seeAll})\nTap a name, then **Book** to request a session.`;
    }

    async function findCenters(text, loc) {
        const { centers } = await listings();
        let list = centers.filter(c => where(c, loc)).sort(rank).slice(0, 3);
        if (!list.length) list = centers.sort(rank).slice(0, 3);
        const seeAll = `#/centers${loc ? '?loc=' + encodeURIComponent(loc) : ''}`;
        if (!list.length) return `I could not find centers listed right now.\n- [Browse centers](#/centers)`;
        return `Here are some care centers${loc ? ` near ${loc}` : ''}:\n${list.map(c => `- [${stripTags(c.centerName || 'Care center')}](#/profile?id=${encodeURIComponent(c.id)}) — ${stripTags(c.centerType || 'Center')}${place(c) ? ', ' + stripTags(place(c)) : ''}`).join('\n')}\n[See all centers](${seeAll})`;
    }

    async function plansText() {
        const cfg = await RV.config().catch(() => D.DEFAULT_CONFIG);
        const plans = (cfg.plans || D.DEFAULT_CONFIG.plans).slice(0, 4);
        return `Online therapy plans:\n${plans.map(p => `- **${stripTags(p.name)}** — ${money(p.price, p.currency)} per ${D.PRICE_UNITS[p.unit] || p.unit || 'session'}${p.note ? ` (${stripTags(p.note)})` : ''}`).join('\n')}\nProfessionals set their own fees; you will see them on each profile. [Book online therapy](#/teletherapy/book)`;
    }

    function contactText(cfg) {
        const wa = RV.waLink(cfg.whatsapp, 'Hello RehabVerve, I need help.');
        const bits = [];
        if (cfg.phone) bits.push(`Phone: ${stripTags(cfg.phone)}`);
        if (cfg.email) bits.push(`Email: ${stripTags(cfg.email)}`);
        return `You can reach the care team here:${bits.length ? '\n- ' + bits.join('\n- ') : ''}${wa ? `\n[Chat with the care team on WhatsApp](${wa})` : ''}`;
    }

    const MENU = `I can help with:\n- **Finding care**: “occupational therapist in Lagos”, “counsellor online”\n- **Online therapy** for mental health, behaviour and substance use\n- **Centers**, **kids classes**, **plans and prices**\n- Booking, joining the network and your account\nTell me what you need, or pick a link:\n- [Find a professional](#/professionals)\n- [Online therapy](#/teletherapy)\n- [Get matched (3-minute intake)](#/intake)`;

    // Returns Markdown in the same style the AI uses (links start with #/ so the chat can render them)
    RV.localCare = async function (input) {
        const text = String(input || '').toLowerCase().slice(0, 600);
        const cfg = await RV.config().catch(() => D.DEFAULT_CONFIG);

        if (has(text, CRISIS)) {
            return `I’m really sorry you are going through this. **If you or someone else is in danger, call 112 (Nigeria) or your local emergency number now, or go to the nearest hospital, and stay with someone you trust.**\nYou do not have to cope alone. When you are safe, a therapist can help:\n- [Talk to a therapist online](#/teletherapy)\n- [Private 3-minute intake](#/intake)\n${contactText(cfg)}`;
        }
        if (/^(hi|hello|hey|good (morning|afternoon|evening)|howdy|sup|yo)\b/.test(text) && text.length < 30) {
            return `Hello! 👋 I’m RehabVerve Care.\n${MENU}`;
        }
        if (/thank|thanks|cheers|appreciate/.test(text) && text.length < 40) return 'You’re welcome! If you need anything else, just ask.';

        // Which discipline and place are they asking about?
        let cat = null;
        for (const [re, c] of TOPICS) if (re.test(text)) { cat = c; break; }
        const loc = PLACES.find(p => new RegExp(`\\b${p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) || '';
        const online = /online|video|remote|virtual|tele|zoom|from home|at home therapy/.test(text) && !/home visit/.test(text);
        const asksFind = /find|near|who|recommend|suggest|need|looking|search|therapist|specialist|professional|expert|help me|show|list/.test(text);

        if (/withdraw|stop (drinking|using|taking|suddenly)|quit (alcohol|drinking|drugs|tramadol|codeine)|detox/.test(text)) {
            return `**Stopping alcohol, sleeping pills, tramadol, codeine or opioids suddenly can be dangerous.** Please speak to a doctor before you stop. Therapy can run alongside medical care, and you do not need to stop using before you start.\n- [Book substance use support online](#/teletherapy/book?service=substance)\n- [Find a doctor](#/professionals?category=doctor)\n- [Rehabilitation centers](#/centers?type=Rehabilitation%20Center)`;
        }
        if (/loved one|my (son|daughter|husband|wife|brother|sister|friend|partner|child|kid)|someone i know/.test(text) && /drink|drug|alcohol|addict|depress|anxi|suicid/.test(text)) {
            return `I’m sorry you are worried about someone you care about. A therapist can help you understand what is happening, set healthy limits and talk with them in a way that helps.\n- [Book for a loved one](#/teletherapy/book?service=substance)\n- [Private intake](#/intake)\nIf they are in danger right now, call **112**.`;
        }
        if (/price|cost|how much|fee|plan|package|pay|charge|afford|cheap/.test(text) && !cat) return plansText();
        if (/book|appointment|schedule|reserve|session/.test(text) && !asksFind || /how (do|can) i book/.test(text)) {
            return `Booking takes about a minute:\n- Open a professional’s profile and tap **Book**, or\n- For online therapy, use [Book a session](#/teletherapy/book), or take the [3-minute intake](#/intake) to be matched.\nWe confirm by WhatsApp or phone. Free account needed to follow your booking: [Sign in](#/signin).`;
        }
        if (/intake|matched|match me/.test(text)) return `The intake is private and takes about 3 minutes. It includes a safety check, and our team uses it to match you with the right therapist.\n- [Start the intake](#/intake)`;
        if (/assess|questionnaire|ai check|screening|test myself/.test(text)) return `The free AI check asks guided questions, then gives a summary and the kinds of professionals to see. It is not a diagnosis, and needs a free account.\n- [Start the AI check](#/assessment)`;
        if (/class|tutor|lesson|homework|school|teach/.test(text) && !/join|list/.test(text)) {
            return `Kids classes are small live online groups, plus private tutoring.\n- [Browse classes](#/classes)\n- [My classes](#/classes/mine)\nYou can also request a private tutor from the classes page.`;
        }
        if (/join|list my|register|become a|add my (practice|center|clinic)|apply/.test(text)) {
            return `Professionals, centers, tutors and suppliers can join in three steps: your details, your practice details (fees, areas, how you work), then review. We check licences before listings go live and show a **Verified** badge.\n- [Join the network](#/join)`;
        }
        if (/sign ?in|log ?in|password|forgot|account|sign ?up|create account|register account/.test(text)) {
            return `- [Sign in or create a free account](#/signin)\n- [Forgot your password?](#/forgot-password)\n- [My account and bookings](#/settings)`;
        }
        if (/install|add to home|home screen|app store|download/.test(text)) return `You can use RehabVerve like an app: open [Settings](#/settings) and tap **Install the app**, or use your browser menu → “Add to Home screen”.`;
        if (/news|article|update|blog|read about|tips|guide/.test(text) && !cat) return `Read the latest rehab and mental health stories here:\n- [Health news](#/updates)`;
        if (/whatsapp|human|person|agent|call you|phone|email|contact|speak to|talk to (a )?(person|someone)|customer (care|service)/.test(text)) return contactText(cfg);
        if (/center|centre|hospital|clinic|rehab(ilitation)? (home|facility)|facility|mobile rehab|nursing home|boarding/.test(text) && !/clinical psycholog/.test(text)) return findCenters(text, loc);
        if (/teletherapy|online therapy|video (session|therapy|call)|how does (it|online)|virtual (session|therapy)/.test(text)) {
            return `Online therapy is private video therapy for **mental health** (depression, anxiety, stress, trauma, grief), **substance use** and **behaviour** (ADHD, autism, anger, school refusal), for you, a loved one, a child or a couple.\n- Pick a time, or take the 3-minute private intake to be matched\n- Meet your licensed therapist by video from your phone or laptop\n- Therapists give talking therapy; doctors prescribe medicine\n[Book online therapy](#/teletherapy/book) · [Get matched](#/intake) · [Plans and prices](#/teletherapy)`;
        }
        if (cat || asksFind) return findPeople(text, cat, loc, online);
        if (/what is|who are|about|rehabverve|what do you do|how (does|do) (it|this|you)/.test(text)) {
            return `RehabVerve is the rehabilitation and mental health network for Africa. You can find and book verified therapists, doctors and centers, have private online therapy, enrol children in live classes and read health news.\n${MENU}`;
        }
        return `I’m not sure I understood, but I can help you find care or use the app.\n${MENU}`;
    };
})();
