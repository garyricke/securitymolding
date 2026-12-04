/* /api/samples?ids=a,b,c  or  /api/samples?code=k7m2q9 (a short /s/ link) — public, read-only.
   Feeds the /samples presentation page. Returns only APPROVED parts, only the fields a prospect
   should see, in the order asked. With ?code it also returns the link's settings (for, t, from, p). */
import { json, getItem, getLink, cloudinary } from '../lib/shared.mjs';

export default async (req) => {
  const q = new URL(req.url).searchParams;
  let link = null;
  if (q.has('code')) {
    link = await getLink(q.get('code'));
    if (!link) return json(404, { error: 'No such link' }, { 'netlify-cdn-cache-control': 'public, s-maxage=60' });
  }
  const ids = (link ? link.p : (q.get('ids') || '').split(/[,.\s]+/))
    .filter((s) => /^[a-z0-9]{3,20}$/.test(s)).slice(0, 40);
  const found = await Promise.all([...new Set(ids)].map((id) => getItem(id).catch(() => null)));
  const parts = found
    .filter((it) => it && it.status === 'approved' && it.clean)
    .map((it) => {
      const v = (it.versions || []).find((x) => x.id === it.clean) || {};
      return { id: it.id, name: it.name || '', note: it.note || '', img: it.clean, w: v.w || null, h: v.h || null, bg: v.bg || it.bg || 'white' };
    });
  return json(200, { cloud: cloudinary().cloud, parts, ...(link && { link: { for: link.for, t: link.t, from: link.from, p: link.p } }) }, {
    'cache-control': 'public, max-age=0, must-revalidate',
    'netlify-cdn-cache-control': 'public, s-maxage=120, stale-while-revalidate=600',
  });
};

export const config = { path: '/api/samples' };
