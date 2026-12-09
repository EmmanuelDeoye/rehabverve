'use strict';

// AI cover images for Rehab updates.
//
// Why this exists: the newsroom used to find covers by keyword-searching stock libraries and
// taking the first file that loaded, so pictures were often unrelated to the story. Now the AI
// writes a specific scene for each post (see newsroom.js), this module renders that scene with
// OpenAI's image model, stores the picture in Firebase Storage and returns its URL. Stock photos
// are only a fallback when image generation is not set up or fails.
//
// The OpenAI key is read on the server only: from the OPENAI_API_KEY environment variable
// (functions/.env.local or a Secret), or from the Realtime Database at tokens/openai/api_key
// (the database rules deny every browser read of /tokens).

const crypto = require('crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { defineString } = require('firebase-functions/params');
const { getDatabase } = require('firebase-admin/database');
const { getStorage } = require('firebase-admin/storage');

const OPENAI_API = defineString('OPENAI_API', { default: 'https://api.openai.com/v1' });
// OpenAI retired gpt-image-1 (it is still listed by /models but refuses to draw) and removed dall-e-3 (2026-12-09)
const OPENAI_IMAGE_MODEL = defineString('OPENAI_IMAGE_MODEL', { default: 'gpt-image-2' });
const FALLBACK_MODEL = 'gpt-image-1-mini';
// The last thing OpenAI said when a picture failed (shown by "Check AI setup": /models alone can say a retired model is fine)
let lastImageError = '';
const KEY_PATH = 'tokens/openai/api_key';
const readKey = raw => (typeof raw === 'string' ? raw.trim().replace(/^["'\s]+|["'\s]+$/g, '') : '');

let cachedKey = { value: '', at: 0 };
async function openaiKey() {
    const fromEnv = readKey(process.env.OPENAI_API_KEY);
    if (fromEnv) return fromEnv;
    if (cachedKey.value && Date.now() - cachedKey.at < 10 * 60 * 1000) return cachedKey.value;
    const value = readKey((await getDatabase().ref(KEY_PATH).get()).val());
    cachedKey = { value, at: Date.now() };
    return value;
}
const forgetKey = () => { cachedKey = { value: '', at: 0 }; };

const api = () => OPENAI_API.value().replace(/\/$/, '');
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/* ---------- the prompt ---------- */
const SENSITIVE = /addict|substance|drug|alcohol|opioid|tramadol|codeine|overdose|relapse|withdrawal|suicid|self-harm|depress|anxiety|trauma|ptsd|bipolar|psychosis|mental/i;

const STYLE = 'Realistic editorial photograph, natural light, candid moment, shallow depth of field, wide 3:2 composition, ' +
    'set in Nigeria or elsewhere in Africa with Black African people (unless the article is clearly about somewhere else), ' +
    'warm and respectful tone. No text, letters, numbers, logos, watermarks or captions anywhere in the image. ' +
    'No identifiable real people or celebrities.';
const SENSITIVE_STYLE = ' Do not show drugs, pills, alcohol bottles, syringes, weapons, injuries or anyone in distress; ' +
    'show calm, supportive scenes such as a counselling conversation, a walk outdoors, or a family talking together.';

// scene: one concrete photo description written for THIS post. Falls back to the title when missing.
function buildPrompt({ scene, title, category, description }) {
    const base = clean(scene, 500) || `A documentary photograph that illustrates the article "${clean(title, 120)}" in the context of ${clean(category, 40) || 'rehabilitation'} in Africa.`;
    const sensitive = SENSITIVE.test([scene, title, category, description].join(' '));
    return `${base} ${STYLE}${sensitive ? SENSITIVE_STYLE : ''}`.slice(0, 3800);
}

/* ---------- OpenAI Images ---------- */
class ImageError extends Error {
    constructor(message, status) { super(message); this.status = status; }
}

async function requestImage(model, prompt, key, size = '1536x1024') {
    const body = { model, prompt, n: 1, size, quality: 'medium' };
    let res;
    try {
        res = await fetch(`${api()}/images/generations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(150000)
        });
    } catch (err) {
        throw new ImageError('The image service is not reachable.', 0);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const message = (data && data.error && data.error.message) || `HTTP ${res.status}`;
        console.warn('OpenAI image error', model, res.status, String(message).slice(0, 300));
        throw new ImageError(message, res.status);
    }
    const item = data && data.data && data.data[0];
    if (item && item.b64_json) return Buffer.from(item.b64_json, 'base64');
    if (item && item.url) {
        const img = await fetch(item.url, { signal: AbortSignal.timeout(30000) });
        if (img.ok) return Buffer.from(await img.arrayBuffer());
    }
    throw new ImageError('The image service returned no picture.', 502);
}

// Returns a PNG/JPEG Buffer, or null when image generation is not set up or fails
// (the caller then falls back to stock photos). Throws only for a rejected key, so it gets fixed.
async function generateImage(prompt) {
    const key = await openaiKey();
    if (!key) return null;
    const primary = OPENAI_IMAGE_MODEL.value();
    const models = primary === FALLBACK_MODEL ? [primary] : [primary, FALLBACK_MODEL];
    // each model: the wide cover first, then a square one if that size is refused
    const tries = models.flatMap(model => [{ model, size: '1536x1024' }, { model, size: '1024x1024' }]);
    for (const { model, size } of tries) {
        try {
            return await requestImage(model, prompt, key, size);
        } catch (err) {
            if (err.status === 401) { forgetKey(); throw new HttpsError('failed-precondition', 'OpenAI rejected the API key. Check tokens/openai/api_key.'); }
            // Model not available to this account, or the prompt was refused: try the next model once
            if (err.status === 400 || err.status === 403 || err.status === 404) { lastImageError = `${model}: ${String(err.message).slice(0, 160)}`; continue; }
            lastImageError = `${model}: ${String(err.message).slice(0, 160)}`;
            return null; // rate limit, billing, outage: use the fallback photos instead
        }
    }
    return null;
}

/* ---------- Firebase Storage ---------- */
async function saveImage(buffer, folder = 'blog-images') {
    const bucket = getStorage().bucket();
    const kind = buffer[0] === 0xff ? { ext: 'jpg', type: 'image/jpeg' } : { ext: 'png', type: 'image/png' };
    const file = bucket.file(`${folder}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${kind.ext}`);
    const token = crypto.randomUUID();
    await file.save(buffer, { contentType: kind.type, metadata: { cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } } });
    return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(file.name)}?alt=media&token=${token}`;
}

const AI_CREDIT = { title: 'AI-generated illustration', creator: 'RehabVerve AI', license: '', page: '' };

// prompt in → { url, credit } or null
async function makeCover(post) {
    const buffer = await generateImage(buildPrompt(post));
    if (!buffer) return null;
    lastImageError = '';
    try {
        return { url: await saveImage(buffer), credit: AI_CREDIT };
    } catch (err) {
        console.error('Could not store the generated image', err);
        return null;
    }
}

/* ---------- setup check (used by Admin → AI newsroom → Check AI setup) ---------- */
async function checkImageSetup() {
    forgetKey();
    const key = await openaiKey();
    const out = { imageKey: !!key, imageModel: OPENAI_IMAGE_MODEL.value(), imageOk: 'not checked' };
    if (!key) return out;
    try {
        const res = await fetch(`${api()}/models/${encodeURIComponent(OPENAI_IMAGE_MODEL.value())}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
        out.imageOk = res.ok ? 'ok'
            : res.status === 401 ? 'key rejected — check or replace the key'
                : res.status === 404 || res.status === 403 ? `model ${OPENAI_IMAGE_MODEL.value()} is not available to this account — ${FALLBACK_MODEL} will be used`
                    : res.status === 429 ? 'rate limited — try again in a minute' : `error ${res.status}`;
    } catch (err) {
        out.imageOk = 'unreachable';
    }
    // a model can be listed and still refuse to draw: report the last real failure, if any
    if (out.imageOk === 'ok' && lastImageError) out.imageOk = `last picture failed (${lastImageError}). Set OPENAI_IMAGE_MODEL in functions/.env to a current model`;
    return out;
}

module.exports = { buildPrompt, generateImage, saveImage, makeCover, checkImageSetup, AI_CREDIT, openaiKey };
