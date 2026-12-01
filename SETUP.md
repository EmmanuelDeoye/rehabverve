# RehabVerve — one-time setup for the security & booking changes

These steps need access to your Firebase / AI-provider accounts, so they can't be done from the repo alone.

## 1. Rotate the exposed AI key (do this first)

The old key was readable by every visitor (it lived in the Realtime Database at `tokens/openAI`).
Treat it as compromised.

1. Revoke / regenerate the key with your AI provider (the old config used a GitHub Models token + `github_endpoint`).
2. In the Firebase console → Realtime Database, **delete the `tokens` node**.
3. Make sure no client can read it again (see rules below).

## 2. Deploy the AI proxy (`functions/index.js`)

Requires the Firebase **Blaze** plan (Cloud Functions need it; usage for this is tiny).

```bash
npm i -g firebase-tools
firebase login
cd functions && npm install && cd ..
firebase functions:secrets:set AI_TOKEN      # paste the NEW key when prompted
firebase deploy --only functions
```

Optional overrides in `functions/.env`:

```
AI_ENDPOINT=https://models.github.ai/inference
AI_MODEL=openai/gpt-4.1
NOTIFY_WEBHOOK_URL=https://hooks.slack.com/services/...   # staff alert for new bookings
```

The client calls `https://us-central1-tolexars-ac868.cloudfunctions.net/aiChat`
(`AI_PROXY_URL` at the top of `assets/js/assessment.js`). Signed-in users get 30 requests/hour,
anonymous visitors 8/hour (per IP). Change `LIMITS` in `functions/index.js` to taste.

## 2b. AI blog images for the admin page (`generateBlogImage`)

The admin editor should generate a real image from the article instead of picking a stock photo.

```bash
firebase functions:secrets:set OPENAI_API_KEY        # paste your OpenAI key when prompted (never in chat/repo)
firebase deploy --only functions:generateBlogImage
```

Who counts as an admin (any one of these):
* the Firebase `admin` custom claim, or
* `admins/<uid>: true` in the Realtime Database, or
* a verified email listed in `ADMIN_EMAILS=you@example.com,other@example.com` in `functions/.env`.

How it works: the title/summary/category/opening text are turned into one concrete photo description
(`gpt-4o-mini`), rendered by `gpt-image-1` (1536x1024, no text), saved to Storage under `blog-images/`,
and a download URL is returned. Limit: 20 images per admin per hour. Override models with
`OPENAI_IMAGE_MODEL` / `OPENAI_PROMPT_MODEL` in `functions/.env`. Typical cost is a few cents per image.

In the admin page (`#/admin`), load `assets/js/ai-image.js` and replace the random-image code with:

```js
const { url } = await RV.generateBlogImage({ title, summary, category, content });
post.img = url;   // save this on the blogPosts record as before
```

## 3. Realtime Database rules to merge

Merge these into your existing rules (don't replace the file). They keep AI keys and rate-limit
counters private, and let anyone *create* a booking but never read or edit one.

```json
{
  "rules": {
    "tokens":     { ".read": false, ".write": false },
    "rateLimits": { ".read": false, ".write": false },
    "admins":     { ".read": false, ".write": false },

    "bookings": {
      ".read": "auth != null && auth.token.admin === true",
      "$bookingId": {
        ".write": "!data.exists() || (auth != null && auth.token.admin === true)",
        ".validate": "newData.hasChildren(['ref','status','name','phone','service','createdAt'])",
        "ref":           { ".validate": "newData.isString() && newData.val().matches(/^RV-[A-Z0-9]{6}$/)" },
        "status":        { ".validate": "newData.isString() && (newData.val() === 'new' || (auth != null && auth.token.admin === true))" },
        "name":          { ".validate": "newData.isString() && newData.val().length >= 2 && newData.val().length <= 120" },
        "phone":         { ".validate": "newData.isString() && newData.val().length >= 7 && newData.val().length <= 40" },
        "audience":      { ".validate": "newData.isString() && newData.val().length <= 40" },
        "service":       { ".validate": "newData.isString() && newData.val().length <= 120" },
        "plan":          { ".validate": "newData.isString() && newData.val().length <= 80" },
        "preferredDay":  { ".validate": "newData.isString() && newData.val().length <= 60" },
        "preferredTime": { ".validate": "newData.isString() && newData.val().length <= 40" },
        "notes":         { ".validate": "newData.isString() && newData.val().length <= 1000" },
        "userId":        { ".validate": "newData.val() === null || newData.val() === auth.uid" },
        "source":        { ".validate": "newData.isString() && newData.val().length <= 20" },
        "createdAt":     { ".validate": "newData.val() === now" },
        "$other":        { ".validate": false }
      }
    }
  }
}
```

To read bookings in the console you're already an owner; to build an in-app staff view, give your
staff account the `admin` custom claim (`admin.auth().setCustomUserClaims(uid, { admin: true })`).

## 4. Still worth reviewing in your existing rules

* `userdata`, `applications`, `orders`, `wishlist`: owner-only read/write.
* `professionals`, `centers`, `blogPosts`, `slider`: public read, admin-only write.
* `visits`: write-only for clients, with field validation.
