/* /api/library — the internal part library (used by /upload and /library).
   POST JSON { password, action, ... }. Every action checks LIBRARY_PASSWORD here,
   on the server, because these calls spend OpenAI credits and change what
   prospects see on /samples.

   actions:
     check                         -> { ok }
     list                          -> { items }
     sign                          -> signed params for a direct browser upload to Cloudinary
     create { id, name, bg, clear, extra, width, height }  -> new item, AI cleanup starts
     rerun  { id, bg, clear, extra }                       -> new cleanup version
     reflect { id }                                        -> new version = shown version + floor reflection
     update { id, name?, note?, status?, clean?, info? }   -> edits / approve / hide / part information (/part-info)
     shorten { for, t, from, p:[ids] }                    -> { code } for securitymolding.com/s/<code>
     home    { parts:[{ id, tag }] }                       -> saves the home-page showcase (order matters)   */
import { json, passwordOk, newId, cloudinary, signParams, getItem, putItem, listItems, cleanLink, shortLink, getHome, putHome } from '../lib/shared.mjs';
import { DRAFTS, cleanInfo } from '../lib/part-drafts.mjs';

const RAW_FOLDER = 'securitymolding/library-raw/';
const STALL_MS = 16 * 60 * 1000; // background functions stop at 15 min

const clip = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
const opts = (b) => ({ bg: b.bg === 'black' ? 'black' : 'white', clear: !!b.clear, extra: clip(b.extra, 600) });

async function startCleanup(req, password, id) {
  const origin = new URL(req.url).origin;
  const r = await fetch(origin + '/.netlify/functions/cleanup-background', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password, id }),
  });
  if (r.status !== 202 && !r.ok) throw new Error('Could not start the cleanup (' + r.status + ')');
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });
  let b;
  try { b = await req.json(); } catch { return json(400, { error: 'Bad JSON' }); }
  if (!process.env.LIBRARY_PASSWORD) return json(500, { error: 'LIBRARY_PASSWORD is not set on the server yet.' });
  if (!passwordOk(b.password)) return json(401, { error: 'Wrong password.' });

  try {
    switch (b.action) {
      case 'check':
        return json(200, { ok: true });

      case 'list': {
        const now = Date.now();
        const items = (await listItems()).map((it) => {
          if (it.status === 'processing' && now - Date.parse(it.startedAt || it.updatedAt) > STALL_MS) {
            return { ...it, status: 'error', error: it.error || 'The cleanup timed out. Try Re-run.' };
          }
          return it;
        });
        return json(200, { ok: true, cloud: cloudinary().cloud, items, home: await getHome(), drafts: DRAFTS });
      }

      case 'sign': {
        const c = cloudinary();
        const id = newId();
        const params = { public_id: RAW_FOLDER + id, timestamp: String(Math.floor(Date.now() / 1000)) };
        return json(200, { ok: true, id, cloud: c.cloud, api_key: c.key, ...params, signature: signParams(params, c.secret) });
      }

      case 'create': {
        const id = clip(b.id, 20);
        if (!/^[a-z0-9]{6,20}$/.test(id)) return json(400, { error: 'Bad id' });
        if (await getItem(id)) return json(409, { error: 'That photo is already in the library.' });
        const now = new Date().toISOString();
        const item = {
          id, name: clip(b.name, 80), note: '', status: 'processing', ...opts(b),
          orig: RAW_FOLDER + id, origW: b.width | 0, origH: b.height | 0,
          clean: null, versions: [], createdAt: now, startedAt: now, error: null, source: 'upload',
        };
        await putItem(item);
        await startCleanup(req, b.password, id);
        return json(200, { ok: true, item });
      }

      case 'rerun': {
        const item = await getItem(clip(b.id, 20));
        if (!item) return json(404, { error: 'Not found' });
        if (!item.orig) return json(400, { error: 'This photo has no original to re-run from.' });
        Object.assign(item, opts(b), { status: 'processing', startedAt: new Date().toISOString(), error: null, job: null });
        await putItem(item);
        await startCleanup(req, b.password, item.id);
        return json(200, { ok: true, item });
      }

      case 'reflect': {
        const item = await getItem(clip(b.id, 20));
        if (!item) return json(404, { error: 'Not found' });
        if (!item.clean) return json(400, { error: 'There is no cleaned version to add a reflection to yet.' });
        if (item.status === 'processing') return json(409, { error: 'Wait for the current cleanup to finish.' });
        Object.assign(item, { status: 'processing', startedAt: new Date().toISOString(), error: null, job: { reflect: item.clean } });
        await putItem(item);
        await startCleanup(req, b.password, item.id);
        return json(200, { ok: true, item });
      }

      case 'update': {
        const item = await getItem(clip(b.id, 20));
        if (!item) return json(404, { error: 'Not found' });
        if ('name' in b) item.name = clip(b.name, 80);
        if ('note' in b) item.note = clip(b.note, 400);
        if ('info' in b) item.info = cleanInfo(b.info);
        if ('status' in b) {
          if (!['approved', 'review', 'hidden'].includes(b.status)) return json(400, { error: 'Bad status' });
          if (b.status === 'approved' && !item.clean) return json(400, { error: 'Nothing to approve yet.' });
          item.status = b.status;
        }
        if ('clean' in b) {
          if (!item.versions.some((v) => v.id === b.clean)) return json(400, { error: 'Unknown version' });
          item.clean = b.clean;
        }
        await putItem(item);
        return json(200, { ok: true, item });
      }

      case 'shorten': {
        const link = cleanLink(b);
        if (!link.p.length) return json(400, { error: 'Pick at least one part.' });
        return json(200, { ok: true, code: await shortLink(link) });
      }

      case 'home': {
        const parts = Array.isArray(b.parts) ? b.parts : [];
        for (const p of parts) {
          const it = await getItem(String(p?.id || '').slice(0, 20));
          if (!it) return json(400, { error: 'One of those parts is no longer in the library.' });
          if (it.status !== 'approved') return json(400, { error: '"' + (it.name || 'Unnamed part') + '" is not approved, so it cannot go on the home page.' });
        }
        return json(200, { ok: true, home: await putHome(parts) });
      }

      case 'import': {
        // Adds photos that were cleaned by hand (tools/library/seed.mjs). Skips ids that already exist.
        const added = [];
        for (const x of (b.items || []).slice(0, 200)) {
          const id = clip(x.id, 20);
          if (!/^[a-z0-9]{3,20}$/.test(id) || !x.clean || (await getItem(id))) continue;
          const now = new Date().toISOString();
          await putItem({
            id, name: clip(x.name, 80), note: clip(x.note, 400), status: x.status === 'review' ? 'review' : 'approved',
            bg: x.bg === 'black' ? 'black' : 'white', clear: !!x.clear, extra: '',
            orig: x.orig || null, origW: 0, origH: 0, clean: x.clean,
            versions: (x.versions || [{ id: x.clean }]).map((v) => ({ bg: x.bg || 'white', model: 'hand', at: now, ...v })),
            createdAt: x.createdAt || now, startedAt: null, error: null, source: 'import',
          });
          added.push(id);
        }
        return json(200, { ok: true, added });
      }

      default:
        return json(400, { error: 'Unknown action' });
    }
  } catch (e) {
    console.error(e);
    return json(500, { error: e.message || 'Server error' });
  }
};

export const config = { path: '/api/library' };
