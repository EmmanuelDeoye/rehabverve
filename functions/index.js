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
