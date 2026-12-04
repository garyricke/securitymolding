/* Shared helpers for the part library functions.
   Env vars (Netlify -> Site configuration -> Environment variables, mark secret):
     LIBRARY_PASSWORD  password Julian/Jeannie type on /upload and /library
     OPENAI_API_KEY    gpt-image-1.5 edits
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

export function newId() {
  // 8 chars, lowercase, no look-alikes; unguessable enough that /samples links can't be enumerated
  const abc = '23456789abcdefghjkmnpqrstuvwxyz';
  return [...randomBytes(8)].map((n) => abc[n % abc.length]).join('');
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
