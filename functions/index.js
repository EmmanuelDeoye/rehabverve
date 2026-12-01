/**
 * RehabVerve — AI proxy.
 *
 * The browser never sees the AI provider key. assessment.js POSTs
 * { messages, temperature } here; this function checks the caller, enforces
 * limits, adds the secret key and forwards the request.
 *
 * Setup (once):
 *   firebase functions:secrets:set AI_TOKEN        # paste the NEW (rotated) key
 *   firebase deploy --only functions:aiChat
 * Optional: set AI_ENDPOINT / AI_MODEL in functions/.env (see README).
 */
const functions = require('firebase-functions/v1');
const { defineString } = require('firebase-functions/params');
const admin = require('firebase-admin');
const crypto = require('crypto');

admin.initializeApp();

const AI_ENDPOINT = defineString('AI_ENDPOINT', { default: 'https://models.github.ai/inference' });
const AI_MODEL = defineString('AI_MODEL', { default: 'openai/gpt-4.1' });
const NOTIFY_WEBHOOK_URL = defineString('NOTIFY_WEBHOOK_URL', { default: '' });

const ALLOWED_ORIGINS = [
  'https://www.rehabverve.com.ng',
  'https://rehabverve.com.ng',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:8080'
];
const LIMITS = { signedIn: 30, anonymous: 8 }; // requests per hour
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PROMPT_CHARS = 24000;
const MAX_MESSAGES = 6;

function setCors(req, res) {
  const origin = req.get('origin');
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
  }
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Max-Age', '3600');
}

async function identify(req) {
  const header = req.get('authorization') || '';
  const match = header.match(/^Bearer (.+)$/i);
  if (match) {
    try {
      const decoded = await admin.auth().verifyIdToken(match[1]);
      return { key: 'u_' + decoded.uid, limit: LIMITS.signedIn };
    } catch (e) { /* fall through to anonymous */ }
  }
  const ip = (req.get('x-forwarded-for') || req.ip || 'unknown').split(',')[0].trim();
  const hash = crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24);
  return { key: 'ip_' + hash, limit: LIMITS.anonymous };
}

// Fixed window counter in the Realtime Database (server-only path: deny client access in the rules).
async function allow(key, limit) {
  const ref = admin.database().ref('rateLimits/aiChat/' + key);
  const now = Date.now();
  const result = await ref.transaction(current => {
    if (!current || now - current.start > WINDOW_MS) return { start: now, count: 1 };
    if (current.count >= limit) return; // abort
    return { start: current.start, count: current.count + 1 };
  });
  return result.committed;
}

function validate(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length || body.messages.length > MAX_MESSAGES) return null;
  let total = 0;
  const messages = [];
  for (const m of body.messages) {
    if (!m || !['system', 'user'].includes(m.role) || typeof m.content !== 'string') return null;
    total += m.content.length;
    messages.push({ role: m.role, content: m.content });
  }
  if (total > MAX_PROMPT_CHARS) return null;
  let temperature = Number(body.temperature);
  if (!Number.isFinite(temperature)) temperature = 0.5;
  temperature = Math.min(1, Math.max(0, temperature));
  return { messages, temperature };
}

exports.aiChat = functions
  .region('us-central1')
  .runWith({ secrets: ['AI_TOKEN'], timeoutSeconds: 120, memory: '256MB', maxInstances: 10 })
  .https.onRequest(async (req, res) => {
    setCors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).send('');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const origin = req.get('origin');
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ error: 'Origin not allowed' });

    const payload = validate(req.body);
    if (!payload) return res.status(400).json({ error: 'Invalid request' });

    try {
      const caller = await identify(req);
      if (!(await allow(caller.key, caller.limit))) {
        return res.status(429).json({ error: 'Too many requests. Please try again later.' });
      }

      const upstream = await fetch(AI_ENDPOINT.value().replace(/\/$/, '') + '/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + process.env.AI_TOKEN
        },
        body: JSON.stringify({
          model: AI_MODEL.value(),
          messages: payload.messages,
          temperature: payload.temperature,
          max_tokens: 4000
        })
      });

      if (!upstream.ok) {
        functions.logger.error('AI upstream error', upstream.status);
        return res.status(502).json({ error: 'The AI service is unavailable right now.' });
      }
      const data = await upstream.json();
      const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
      if (!content) return res.status(502).json({ error: 'Empty response from AI service.' });
      return res.json({ content });
    } catch (err) {
      functions.logger.error('aiChat failed', err);
      return res.status(500).json({ error: 'Something went wrong.' });
    }
  });


/**
 * New teletherapy booking -> alert staff.
 * Set NOTIFY_WEBHOOK_URL (Slack / Discord / Make / Zapier incoming webhook) to receive a message.
 * Without it the booking is still saved in the database under /bookings.
 */
exports.onBookingCreated = functions
  .region('us-central1')
  .database.ref('/bookings/{bookingId}')
  .onCreate(async snapshot => {
    const b = snapshot.val() || {};
    functions.logger.info('New booking', { ref: b.ref, service: b.service });
    const url = NOTIFY_WEBHOOK_URL.value();
    if (!url) return null;
    const text = [
      `New teletherapy booking ${b.ref || ''}`,
      `Name: ${b.name} · Phone: ${b.phone}`,
      `For: ${b.audience} · Service: ${b.service} · Plan: ${b.plan}`,
      `Preferred: ${b.preferredDay}, ${b.preferredTime}`,
      b.notes ? `Notes: ${b.notes}` : null
    ].filter(Boolean).join('\n');
    try {
      await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }) });
    } catch (err) {
      functions.logger.error('Booking notification failed', err);
    }
    return null;
  });

/**
 * Admin: generate a real, topic-specific image for a blog / news post.
 *
 * POST { title, summary?, category?, content? }  (Authorization: Bearer <Firebase ID token>)
 *   -> { url, prompt }
 *
 * 1. A small chat model turns the article into one concrete visual scene (so the picture matches
 *    the story instead of being a random stock photo).
 * 2. OpenAI's image model renders it (landscape, no text).
 * 3. The PNG is stored in Firebase Storage under blog-images/ and a download URL is returned.
 *
 * Setup:  firebase functions:secrets:set OPENAI_API_KEY
 * Who may call it: users with the `admin` custom claim, uids listed at /admins/<uid> = true in the
 * Realtime Database, or a verified email listed in ADMIN_EMAILS (comma separated, functions/.env).
 */
const OPENAI_IMAGE_MODEL = defineString('OPENAI_IMAGE_MODEL', { default: 'gpt-image-1' });
const OPENAI_PROMPT_MODEL = defineString('OPENAI_PROMPT_MODEL', { default: 'gpt-4o-mini' });
const ADMIN_EMAILS = defineString('ADMIN_EMAILS', { default: '' });

async function isAdminUser(decoded) {
  if (decoded.admin === true) return true;
  const emails = ADMIN_EMAILS.value().split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
  if (decoded.email && decoded.email_verified && emails.includes(decoded.email.toLowerCase())) return true;
  const snap = await admin.database().ref('admins/' + decoded.uid).once('value');
  return snap.val() === true;
}

async function openai(path, body) {
  const res = await fetch('https://api.openai.com/v1/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    functions.logger.error('OpenAI error', path, res.status, data && data.error && data.error.message);
    const err = new Error((data && data.error && data.error.message) || 'OpenAI request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

// Turn the article into one concrete, photographable scene.
async function buildImagePrompt({ title, summary, category, content }) {
  const article = [
    `Title: ${title}`,
    category ? `Category: ${category}` : null,
    summary ? `Summary: ${summary}` : null,
    content ? `Opening text: ${content.slice(0, 1200)}` : null
  ].filter(Boolean).join('\n');

  const data = await openai('chat/completions', {
    model: OPENAI_PROMPT_MODEL.value(),
    temperature: 0.6,
    max_tokens: 160,
    messages: [
      {
        role: 'system',
        content:
          'You write prompts for an AI image generator that illustrates health and rehabilitation news articles. ' +
          'Given an article, describe ONE concrete, realistic editorial photograph that directly depicts its subject ' +
          '(people, setting, equipment, action). Be specific to the article; never generic stock imagery. ' +
          'Natural light, documentary style, warm and respectful, people of diverse backgrounds including Nigerian/African settings when relevant. ' +
          'Do not include any text, captions, logos, watermarks or UI. No gore. Reply with the prompt only, max 70 words.'
      },
      { role: 'user', content: article }
    ]
  });
  const scene = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!scene) throw new Error('Could not build an image prompt');
  return scene.trim() + ' Photorealistic editorial photo, wide composition, no text or lettering.';
}

exports.generateBlogImage = functions
  .region('us-central1')
  .runWith({ secrets: ['OPENAI_API_KEY'], timeoutSeconds: 180, memory: '512MB', maxInstances: 5 })
  .https.onRequest(async (req, res) => {
    setCors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).send('');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const origin = req.get('origin');
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ error: 'Origin not allowed' });

    const match = (req.get('authorization') || '').match(/^Bearer (.+)$/i);
    if (!match) return res.status(401).json({ error: 'Sign in required' });

    let decoded;
    try { decoded = await admin.auth().verifyIdToken(match[1]); }
    catch (e) { return res.status(401).json({ error: 'Invalid sign-in' }); }

    try {
      if (!(await isAdminUser(decoded))) return res.status(403).json({ error: 'Admins only' });

      const body = req.body || {};
      const title = String(body.title || '').trim().slice(0, 200);
      if (title.length < 3) return res.status(400).json({ error: 'A title is required' });
      const input = {
        title,
        summary: String(body.summary || body.description || '').trim().slice(0, 600),
        category: String(body.category || '').trim().slice(0, 60),
        content: String(body.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
      };

      if (!(await allow('img_' + decoded.uid, 20))) return res.status(429).json({ error: 'Image limit reached for this hour' });

      const prompt = await buildImagePrompt(input);
      const image = await openai('images/generations', {
        model: OPENAI_IMAGE_MODEL.value(),
        prompt,
        size: '1536x1024',
        quality: 'medium',
        n: 1
      });
      const item = image.data && image.data[0];
      let png;
      if (item && item.b64_json) png = Buffer.from(item.b64_json, 'base64');
      else if (item && item.url) png = Buffer.from(await (await fetch(item.url)).arrayBuffer());
      else throw new Error('No image returned');

      const bucket = admin.storage().bucket();
      const file = bucket.file(`blog-images/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.png`);
      const token = crypto.randomUUID();
      await file.save(png, { contentType: 'image/png', metadata: { cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } } });
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media&token=${token}`;

      return res.json({ url, prompt });
    } catch (err) {
      functions.logger.error('generateBlogImage failed', err);
      const status = err.status === 429 ? 429 : 500;
      return res.status(status).json({ error: status === 429 ? 'The image service is busy. Try again shortly.' : 'Image generation failed.' });
    }
  });
