/* Shared helpers for the part library functions.
   Env vars (Netlify -> Site configuration -> Environment variables, mark secret):
     LIBRARY_PASSWORD  password Julian/Jeannie type on /upload and /library
     OPENAI_API_KEY    gpt-image edits
     CLOUDINARY_URL    cloudinary://<key>:<secret>@<cloud>                      */
import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual, randomBytes } from 'node:crypto';

export const store = () => getStore({ name: 'parts-library', consistency: 'strong' });

export function json(status, obj, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
  });
}

export function passwordOk(given) {
  const want = process.env.LIBRARY_PASSWORD;
  if (!want || typeof given !== 'string') return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(want).digest();
  return timingSafeEqual(a, b);
}

export function newId(len = 8) {
  // lowercase, no look-alikes; unguessable enough that /samples and /s/ links can't be enumerated
  const abc = '23456789abcdefghjkmnpqrstuvwxyz';
  return [...randomBytes(len)].map((n) => abc[n % abc.length]).join('');
}

// Short presentation links: /s/<code> -> { for, t, from, p:[ids] }. Same settings always get the same code.
const PEOPLE = ['julian', 'jeannie'];
export function cleanLink(b) {
  const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  return {
    for: clip(b.for, 60), t: clip(b.t, 90), from: PEOPLE.includes(b.from) ? b.from : '',
    p: (Array.isArray(b.p) ? b.p : []).filter((id) => typeof id === 'string' && /^[a-z0-9]{3,20}$/.test(id)).slice(0, 40),
  };
}
export async function getLink(code) {
  return /^[a-z0-9]{4,12}$/.test(code || '') ? store().get('link/' + code, { type: 'json' }) : null;
}
export async function shortLink(link) {
  const s = store(), key = 'linkkey/' + createHash('sha256').update(JSON.stringify(link)).digest('hex').slice(0, 32);
  let code = await s.get(key);
  if (code) return code;
  do { code = newId(6); } while (await s.get('link/' + code));
  await s.setJSON('link/' + code, { ...link, createdAt: new Date().toISOString() });
  await s.set(key, code);
  return code;
}

export function cloudinary() {
  const u = new URL(process.env.CLOUDINARY_URL.trim().replace(/^["']|["']$/g, ''));
  return { cloud: u.hostname, key: decodeURIComponent(u.username), secret: decodeURIComponent(u.password) };
}

export function signParams(params, secret) {
  const s = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return createHash('sha1').update(s + secret).digest('hex');
}

export async function cloudinaryUpload(bytes, publicId, mime = 'image/png') {
  const c = cloudinary();
  const params = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)), overwrite: 'true' };
  const fd = new FormData();
  for (const [k, v] of Object.entries(params)) fd.append(k, v);
  fd.append('api_key', c.key);
  fd.append('signature', signParams(params, c.secret));
  fd.append('file', new Blob([bytes], { type: mime }), 'image');
  const r = await fetch(`https://api.cloudinary.com/v1_1/${c.cloud}/image/upload`, { method: 'POST', body: fd });
  const j = await r.json();
  if (!r.ok) throw new Error('Cloudinary upload failed: ' + (j.error?.message || r.status));
  return j;
}

export async function getItem(id) {
  return store().get('item/' + id, { type: 'json' });
}
export async function putItem(item) {
  item.updatedAt = new Date().toISOString();
  await store().setJSON('item/' + item.id, item);
  return item;
}
export async function listItems() {
  const s = store();
  const { blobs } = await s.list({ prefix: 'item/' });
  const items = await Promise.all(blobs.map((b) => s.get(b.key, { type: 'json' })));
  return items.filter(Boolean).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

// Home-page Parts showcase: { parts: [{ id, tag }] } in display order; the first is the feature tile.
export const HOME_MAX = 15;
export async function getHome() {
  const h = await store().get('home', { type: 'json' }).catch(() => null);
  return { parts: Array.isArray(h?.parts) ? h.parts : [] };
}
export async function putHome(parts) {
  const clean = [];
  for (const p of Array.isArray(parts) ? parts : []) {
    const id = typeof p?.id === 'string' ? p.id : '';
    if (!/^[a-z0-9]{3,20}$/.test(id) || clean.some((q) => q.id === id)) continue;
    clean.push({ id, tag: typeof p.tag === 'string' ? p.tag.trim().slice(0, 20) : '' });
    if (clean.length >= HOME_MAX) break;
  }
  await store().setJSON('home', { parts: clean, updatedAt: new Date().toISOString() });
  return { parts: clean };
}
