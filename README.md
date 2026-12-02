# RehabVerve

The rehabilitation and mental health network for Africa: patients and caregivers find and book
occupational therapists, physiotherapists, speech therapists, psychologists, counsellors and the rest of the
rehab team, rehab centers and mobile rehab services. RehabVerve also offers private online therapy
focused on mental health, behaviour and substance use (with a safety check in the intake), online
classes and tutoring for children (with assignments), rehab news with AI-written drafts and
AI-generated covers, a free AI assessment and an AI customer-care chat.

- **Site:** a single-page web app (static HTML/CSS/JS on GitHub Pages, no build step).
  Every screen loads into `index.html`; links look like `/#/professionals?loc=Ikeja`.
- **Backend:** Firebase Auth, Realtime Database, Storage and Cloud Functions.
- **Admin console:** `/#/admin` — a live dashboard (animated KPIs, traffic, booking funnel,
  needs-attention queue, activity feed), analytics, applications, professionals, centers, users,
  bookings (with safety flags from the intake), classes, news, AI newsroom, announcements,
  spotlight slides, ads, site settings and maintenance.

See **[docs/SETUP.md](docs/SETUP.md)** for deployment, the first admin, and the security checklist.

## Layout

```
index.html             the app shell (header, tab bar, footer); screens load into <main>
pages/*.html           one fragment per screen (home, professionals, profile, admin…)
*.html (others)        old addresses — they redirect to the matching screen
404.html               unknown addresses such as /professionals open the matching screen
assets/js/router.js    navigation, deep links, loading each screen and cleaning up after it
assets/css/app.css     base components used by the app screens (forms, dialogs, tables, chat)
assets/css/ui-*.css    the Neomorphic interface: header, hero, directory, teletherapy, article, profile
assets/css/neo-ui.css  Neomorphic surfaces for those pages (soft raised / pressed shadows, light and dark)
assets/css/neo.css     the same Neomorphic skin for the app components (buttons, cards, forms, dialogs)
assets/css/admin.css   admin console and dashboard layout, charts and animations
assets/js/theme.js     applies the saved light/dark/device theme before first paint (dark mode is in neo-ui.css / neo.css)
assets/js/app.js       shared shell: header, sign-in, toasts, safe-HTML helpers, ads, announcements
assets/js/admin-dash.js  chart and animation toolkit for the admin dashboard (plain SVG, no libraries)
assets/js/updater.js   service-worker registration and the "New version available" button
assets/js/*.js         one script per page, plus shared cards / booking / listing editor
scripts/check.js       pre-merge checks (run by CI): syntax, router screens, links, cache list
database.rules.json    generated from tools/build-rules.js — run `npm run rules`
storage.rules          file upload rules
functions/             Cloud Functions (AI assistant, admin claim, rating totals)
tests/rules.test.js    security tests — run `npm test`
tools/seo/             generator for the crawlable search-engine pages, sitemap and feed (see docs/SETUP.md, SEO)
*/index.html           generated pages such as /occupational-therapists/, /conditions/…, /locations/… (do not edit by hand)
```
