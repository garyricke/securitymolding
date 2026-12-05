/* /api/home — public, read-only. The parts chosen in /library for the home-page Parts showcase,
   in order (the first is the large feature tile). Only APPROVED parts are returned, so hiding or
   un-approving a part in the library takes it off the home page too. An empty list means the
   page keeps the photos written into index.html. */
import { json, getItem, getHome, cloudinary } from '../lib/shared.mjs';

export default async () => {
  const home = await getHome();
  const found = await Promise.all(home.parts.map((p) => getItem(p.id).catch(() => null)));
  const parts = [];
  found.forEach((it, i) => {
    if (!it || it.status !== 'approved' || !it.clean) return;
    const v = (it.versions || []).find((x) => x.id === it.clean) || {};
    parts.push({ id: it.id, name: it.name || '', tag: home.parts[i].tag || '', img: it.clean, bg: v.bg || it.bg || 'white' });
  });
  return json(200, { cloud: cloudinary().cloud, parts }, {
    'cache-control': 'public, max-age=0, must-revalidate',
    'netlify-cdn-cache-control': 'public, s-maxage=30, stale-while-revalidate=300',
  });
};

export const config = { path: '/api/home' };
