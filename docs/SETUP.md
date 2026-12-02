# RehabVerve — setup, deployment and security checklist

The website is plain HTML/CSS/JS served by **GitHub Pages** (`www.rehabverve.com.ng`).
Data, sign-in, file uploads and the AI assistant run on **Firebase** (project `tolexars-ac868`).

Nothing in this file is automatic: the steps below need someone with access to the
Firebase console and the AI provider account.

---

## 1. Do these first (security)

The previous version exposed data. In this order:

1. **Revoke the old AI key.** It was stored at `tokens/openAI` in the database and anyone
   could read it. Revoke that token where it was created (GitHub → Settings → Developer
   settings → Personal access tokens, if it is a GitHub Models token) and create a new one.
2. **Deploy the new database and storage rules** (section 3). Until you do, the old rules —
   whatever they are — still apply.
3. **Make yourself an admin** (section 2), open `/#/admin` → **Maintenance** and:
   - *Remove stored passwords* — the old registration form saved passwords inside
     `applications`. After removing them, ask those applicants to reset their passwords
     (or send them reset emails from Firebase Console → Authentication).
   - *Delete old visit logs* — the old tracker stored visitors’ e-mail addresses.
   - *Delete the old AI key record* (after step 1). This deletes only `tokens/openAI`;
     the DeepSeek key at `tokens/deepseek` is never touched.
   - *Verify existing listings* — only if you checked those professionals when you added them.

## 2. Make the first admin

Admins are listed in the database under `admins/{uid}: true`. Nobody can add themselves —
only an existing admin (or you, in the console) can.

1. Sign up on the website with the account that should be admin.
2. Firebase Console → Authentication → copy that user’s **User UID**.
3. Firebase Console → Realtime Database → add the key `admins` → child `<that UID>` with value `true`.
4. Open `https://www.rehabverve.com.ng/#/admin`. From then on you can make other admins
   from **Admin → Users**.

## 3. Deploy rules and functions

Install the tools once (Node.js 22+):

```bash
npm install            # Firebase CLI + test tools (root folder)
cd functions && npm install && cd ..
npx firebase login
```

### Database and storage rules

The database rules are generated from `tools/build-rules.js` (easier to read and review):

```bash
npm run rules          # regenerates database.rules.json
npm test               # runs the security tests against local emulators
npm run deploy:rules   # deploys database + storage rules
```

> **Shared project warning.** The Firebase project is named `tolexars-ac868`. If another
> app (for example a “Tolexars” marketplace) uses the same database, the new rules will
> deny it anything not listed in `tools/build-rules.js`. Check the console’s
> *Realtime Database → Rules* tab for nodes that other app needs before deploying, or
> better, move RehabVerve to its own Firebase project.

### Cloud Functions (AI check, care chat, AI newsroom, admin claim, rating totals)

Cloud Functions need the Firebase **Blaze** (pay-as-you-go) plan; the AI newsroom also needs it
to reach news sites. Usage at RehabVerve’s size normally stays within the free allowance.

**The AI key (DeepSeek).** Put the key in the Realtime Database at `tokens/deepseek/api_key`
(a plain text value). The database rules deny every browser read of `tokens` — even admins —
and only the Cloud Functions read it. To change the key, overwrite that value; the functions
pick it up within 10 minutes (immediately if the old key is rejected).

**The image key (OpenAI) for AI cover images.** The AI newsroom and the news editor make a real
picture for each post (a scene the AI writes from the article, drawn by OpenAI's image model). Put
your OpenAI key at `tokens/openai/api_key` in the Realtime Database, the same way as the DeepSeek key
(only the Cloud Functions can read it; browsers cannot). Alternatively set `OPENAI_API_KEY` in
`functions/.env.local`. If the key is missing, or OpenAI refuses a request, covers fall back to openly
licensed stock photos, so nothing breaks. If your OpenAI account is not allowed to use `gpt-image-1`
(it can require organisation verification), the functions automatically use `dall-e-3` instead.
Pictures are saved in Firebase Storage under `blog-images/`. Each costs a few cents.

Check that the keys are private: open
`https://tolexars-ac868-default-rtdb.firebaseio.com/tokens/deepseek.json?shallow=true` in a
private browser window. It must say **Permission denied**. If it shows `{"api_key":true}`,
the new rules are not deployed yet — deploy them (above) and then replace the key at
platform.deepseek.com, because it was readable.

**Deploying, step by step (Windows, macOS or Linux):**

1. Firebase Console → ⚙ Project settings → *Usage and billing* → switch the project to the
   **Blaze** plan (functions cannot be deployed on the free plan).
2. Install Node.js 22 from nodejs.org, then open a terminal in the repository folder.
3. `npm install -g firebase-tools` then `firebase login` (sign in with the project owner's Google account).
4. `cd functions` → `npm install` → `cd ..`
5. `firebase deploy --only database,storage,functions --project tolexars-ac868`
6. Open the website → **Admin → AI newsroom → Check AI setup**. All rows must be green.

**Automatic back-end deploys (optional, recommended):** `.github/workflows/deploy-firebase.yml`
deploys functions and rules whenever they change on `main`, so you never run step 5 by hand.
One-time setup: Firebase Console → ⚙ Project settings → *Service accounts* → *Generate new
private key*, then GitHub → *Settings → Secrets and variables → Actions → New repository
secret* named `FIREBASE_SERVICE_ACCOUNT` with the whole JSON as the value. (The first time,
run the workflow by hand from the *Actions* tab to deploy what is already on `main`.) Until the
secret exists the job skips itself. Until the functions are deployed the care chat still
answers common questions from the built-in quick answers (`assets/js/chat-local.js`).

**Browser AI mode (temporary, until the functions are deployed):** the website can use the AI before the
Cloud Functions exist. It reads the keys from the database (`tokens/deepseek/api_key`, `tokens/openai/api_key`)
and calls DeepSeek and OpenAI from the visitor's browser: the care chat, the AI check, and (for admins) the
newsroom drafts and AI covers. To use it:

1. Put the rules from `database.rules.json` live: Firebase Console → Realtime Database → *Rules* → paste the
   file → *Publish* (or `firebase deploy --only database`).
2. Make sure both keys are in the database (Realtime Database → Data → `tokens`).
3. Sign in as an admin → *Admin → AI newsroom* → **Browser AI mode → Turn on**.

**Read this first:** while the mode is on, anyone who opens the site can read those two keys. Use keys with a low
spending limit (set one in the DeepSeek and OpenAI dashboards), watch the usage, and turn the mode **off** and
**replace the keys** as soon as the functions are deployed. Browser mode writes guides and topics only (live
headlines need the server) and cannot enforce per-user daily limits. When the functions are live, the site uses
them automatically and ignores this mode. Turning the switch off closes the keys again immediately, with no deploy.

If the check says the functions cannot be reached, step 5 did not finish — run it again and
read the last lines it prints. A plain **“internal [0]”** error anywhere on the site means the
same thing: the browser could not reach the functions at all.

Settings live in `functions/.env`:

| Setting             | Default                    | Meaning                                       |
|---------------------|----------------------------|-----------------------------------------------|
| `AI_ENDPOINT`       | `https://api.deepseek.com` | OpenAI-compatible chat endpoint               |
| `AI_MODEL`          | `deepseek-chat`            | Model name                                    |
| `AI_DAILY_LIMIT`    | `20`                       | AI check requests per user per day            |
| `CHAT_DAILY_LIMIT`  | `40`                       | Care-chat messages per visitor per day        |
| `CHAT_GLOBAL_LIMIT` | `3000`                     | Care-chat messages for the whole site per day |
| `OPENAI_API`        | `https://api.openai.com/v1`| Image API address                             |
| `OPENAI_IMAGE_MODEL`| `gpt-image-1`              | Image model (`dall-e-3` is the automatic fallback) |

Functions deployed:

- `aiAssist` — creates AI check questionnaires and summaries. Signed-in users only, with the
  daily limit. Prompts are built on the server, so it cannot be used as a general AI proxy.
- `careChat` — the **RehabVerve Care** chat button on every screen. Open to visitors (no
  account needed), limited per visitor and per day for the whole site. It knows the app’s
  screens and how-tos (`functions/care.js` → `GUIDE`; update it when the app changes) and a
  public summary of listings (no phone numbers or e-mails), refreshed every 5 minutes. It hands
  people to WhatsApp customer care (+234 813 291 2880) when needed.
- `aiNewsroom` — **Admin → AI newsroom**. Admins only, 30 runs a day. Reads recent headlines
  from Google News and new abstracts from PubMed (rehabilitation, mental health and substance use),
  drafts posts (or evergreen articles on conditions, therapy approaches and frames of reference),
  and makes a cover image for each: the AI describes a scene that shows that post's subject and
  OpenAI draws it, so the picture matches the story. Only if that is not set up or fails does it
  fall back to an openly licensed photo from Wikimedia Commons or Openverse (checked to load, and
  credited). Generated covers are labelled "AI-generated illustration". Nothing is published until
  an admin taps **Publish**.
- `aiImage` — **Admin → draft → New AI image**, and **Generate with AI** in the news editor. Admins
  only, 60 a day. Makes (or remakes) one cover for one post.
- `syncAdminClaim` — copies `admins/{uid}` into an `admin` sign-in claim, which the storage
  rules use for admin image uploads.
- `aggregateRatings` — keeps `rating` and `ratingCount` on listings up to date.

## 4. Website hosting

GitHub Pages publishes the repository root of the **`main`** branch (Settings → Pages → Source:
*Deploy from a branch* → `main`, `/ (root)`). Merging to `main` updates the site.

`.github/workflows/ci-automerge.yml` runs `node scripts/check.js` on every pull request (JavaScript
syntax, JSON, the router's screens and scripts, local links, the service worker's cache list) and
merges pull requests from `ccr-*` branches by itself once it passes. Set the repository variable
`AUTO_MERGE` to `off` to turn that off.

When a new version is published, people who already have the app open see a **New version available**
button (`assets/js/updater.js`) that refreshes it; `sw.js` always re-checks files with the server, so
old copies do not stick. `_config.yml` keeps development files (functions, tests, tools) out of the site.

The site loads two things from CDNs: the Firebase SDK (`www.gstatic.com/firebasejs/12.18.0`)
and Boxicons (`unpkg.com/boxicons@2.1.4`).

## 5. Running everything locally

```bash
npm run emulators                    # auth, database, storage and functions on localhost
python3 -m http.server 8000          # in another terminal, from the repository root
```

Open `http://localhost:8000/index.html?emulator=1`. The page then talks to the local
emulators instead of the live project, and remembers this until you open a page with
`?emulator=0`. For the AI features locally, put a key at `tokens/deepseek/api_key` in the
emulator database, and point `AI_ENDPOINT` (and the newsroom sources) at local test servers in
`functions/.env.local` if you do not want to call the real services.

## 6. Data model (Realtime Database)

| Path | Who can read | Who can write |
|------|--------------|---------------|
| `admins/{uid}` | admins, self | admins |
| `blocked/{uid}` | admins, self | admins |
| `userdata/{uid}` | owner, admins | owner (allowed fields), admins |
| `applications/{uid}` | applicant, admins | applicant while pending, admins |
| `professionals/{uid}` | everyone | admins; owner for their own details (not verification, ranking or ratings) |
| `centers/{key}` | everyone | admins; owner (`userId`) for their own details |
| `merchants/{key}` | everyone | admins; owner for their own details |
| `ratings/{profileId}/{uid}` | everyone | the reviewer (one review each, not on their own profile) |
| `bookings/{id}` | client, assigned professional, admins | client creates; client cancels; professional confirms/completes; admins manage |
| `classes/{id}` | everyone | admins |
| `classPrivate/{id}` (joining link) | enrolled families, tutor, admins | tutor, admins |
| `enrollments/{classId}/{uid}` | parent, tutor, admins | parent requests/withdraws; tutor and admins accept |
| `assignments/{classId}` | enrolled families, tutor, admins | tutor, admins |
| `submissions/{classId}/{aid}/{uid}` | student, tutor, admins | student hands in; tutor grades |
| `blogPosts`, `slider`, `announcements`, `ads`, `siteConfig` | everyone | admins |
| `analytics/daily`, `adStats` | admins | anyone, +1 only (no personal data) |
| `tokens` (AI key) | nobody — Cloud Functions only | admins |
| `visits` | admins | admins (delete only) |
| `aiChat`, `aiNewsroom`, `aiImage`, `aiUsage` (daily counters) | admins | Cloud Functions only |

Listing fields used for matching: `priceMin`, `priceMax`, `priceUnit`, `currency`,
`serviceModes` (`clinic` / `home` / `tele`; centers use `onsite` / `home` / `tele`),
`coverage` (`states`, `areas`, `countries`, `nationwide`), `city`, `state`, `country`,
`category` (set by admins), `verified`, `featured`, `pos`, `status`.


## Search engine optimisation (SEO)

The app screens live behind `#/` addresses, which search engines do not index as separate pages. So the site
also publishes **real, crawlable pages**, generated by `tools/seo` and listed in `sitemap.xml`:

| Pages | Address | Source |
|-------|---------|--------|
| One page per type of professional (14) | `/occupational-therapists/`, `/physiotherapists/`, … | `tools/seo/content-disciplines.js` |
| Condition guides (15) | `/conditions/stroke-rehabilitation/`, … | `tools/seo/content-conditions.js` |
| Cities (10) and services (5) | `/locations/lagos/`, `/online-therapy/`, … | `tools/seo/content-places.js` |
| Hubs, About, Contact, Privacy, Terms | `/professionals/`, `/conditions/`, `/locations/`, `/about/`, … | `tools/seo/build-seo.js` |
| Each article, verified professional and verified center, and city pages that have listings | `/updates/<slug>/`, `/professionals/<slug>/`, `/rehabilitation-centers/<slug>/`, `/locations/<city>/<specialty>/` | the live database |

Each page has its own title, description, one heading, structured data (organisation, breadcrumbs, FAQs, articles,
profiles), a link to the matching app screen, and links to related pages. The app's footer links to all of them.

**Commands**

```
node tools/seo/build-seo.js            # rebuild the fixed pages, sitemap.xml, robots.txt (works offline)
node tools/seo/build-seo.js --fetch    # also read the live database and build article/profile/center/city pages
node tools/seo/build-seo.js --check    # CI: fails if the fixed pages are out of date
```

After editing the copy in `tools/seo/content-*.js`, or `pages/privacy.html` / `pages/terms.html`, run the first command and
commit the result; `node scripts/check.js` (run by CI) checks titles, descriptions, canonicals, structured data and links.
The workflow **Refresh SEO pages** (`.github/workflows/seo-refresh.yml`) runs `--fetch` every day and commits the result to `main`.
Only **verified** professionals and centers, and published articles longer than a short note, get a page; suspended
listings never do, and phone numbers and e-mail addresses are never written to a page.

**Once, after the first deploy** (needs your Google account; takes about 10 minutes):

1. Open [Google Search Console](https://search.google.com/search-console) → *Add property* → **Domain** → `rehabverve.com.ng`,
   and add the DNS TXT record it shows at your domain provider. Do the same at [Bing Webmaster Tools](https://www.bing.com/webmasters)
   (you can import from Search Console).
2. In Search Console → *Sitemaps* → submit `https://www.rehabverve.com.ng/sitemap.xml`.
3. *URL inspection* → paste `https://www.rehabverve.com.ng/` and a couple of the new pages → *Request indexing*.
4. Create a free **Google Business Profile** for RehabVerve (address and phone as on `/contact/`), and keep the name,
   address and phone identical everywhere (site footer, social profiles, directories).
5. Ask professionals and centers to link to their RehabVerve profile page from their own websites and social profiles,
   and share article pages (not `#/` links) on social media: the share buttons already use the indexable addresses.

Rankings take weeks to build. The best long-term levers are more **verified listings with full bios**, regular **articles**
(Admin → AI newsroom), reviews from real clients, and links from other reputable sites.
