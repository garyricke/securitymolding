/* /api/samples?ids=a,b,c — public, read-only. Feeds the /samples presentation page.
   Returns only APPROVED parts, only the fields a prospect should see, in the order asked. */
import { json, getItem, cloudinary } from '../lib/shared.mjs';

export default async (req) => {
  const ids = (new URL(req.url).searchParams.get('ids') || '')
    .split(/[,.\s]+/).filter((s) => /^[a-z0-9]{3,20}$/.test(s)).slice(0, 40);
  const found = await Promise.all([...new Set(ids)].map((id) => getItem(id).catch(() => null)));
  const parts = found
    .filter((it) => it && it.status === 'approved' && it.clean)
    .map((it) => {
      const v = (it.versions || []).find((x) => x.id === it.clean) || {};
      return { id: it.id, name: it.name || '', note: it.note || '', img: it.clean, w: v.w || null, h: v.h || null, bg: v.bg || it.bg || 'white' };
    });
  return json(200, { cloud: cloudinary().cloud, parts }, {
    'cache-control': 'public, max-age=0, must-revalidate',
    'netlify-cdn-cache-control': 'public, s-maxage=120, stale-while-revalidate=600',
  });
};

export const config = { path: '/api/samples' };
