// Adds the part photos that were cleaned by hand in Nov 2026 (the home-page Parts showcase) to the
// Part Library. Safe to run twice: ids already in the library are skipped.
//   LIBRARY_PASSWORD=... node tools/library/seed.mjs https://securitymolding.com
// Names are the showcase placeholders until Jeannie sends the real ones.
const base = process.argv[2] || 'https://securitymolding.com';
const P = 'securitymolding/parts/', R = 'securitymolding/parts-raw/';
const parts = [
  { id: 'img0633', name: 'Square-drive arm', orig: R + 'IMG_0633_aligned', clean: P + 'IMG_0633_openai_caliper', alt: [P + 'IMG_0633_openai'] },
  { id: 'img0617', name: 'Six-lobe knob', orig: R + 'IMG_0617_aligned', clean: P + 'IMG_0617_openai_black', bg: 'black', alt: [P + 'IMG_0617_openai'] },
  { id: 'img0610', name: 'Clear clip', orig: R + 'IMG_0610_aligned', clean: P + 'IMG_0610_openai', bg: 'black', clear: true },
  { id: 'img0523', name: 'Flange cup', orig: R + 'IMG_0523_aligned', clean: P + 'IMG_0523_openai' },
  { id: 'img0635', name: 'Clear lens', orig: R + 'IMG_0635_aligned', clean: P + 'IMG_0635_openai', clear: true },
  { id: 'img0549', name: 'Mounting bracket', orig: R + 'IMG_0549_aligned', clean: P + 'IMG_0549_openai' },
  { id: 'img0627', name: 'Clear tab panel', orig: R + 'IMG_0627_aligned', clean: P + 'IMG_0627_openai', clear: true },
];
async function dims(id) {
  const j = await fetch('https://res.cloudinary.com/dsbllwpbh/image/upload/fl_getinfo/' + id).then((r) => r.json());
  return { w: j.input?.width || j.output?.width, h: j.input?.height || j.output?.height };
}
const items = [];
for (const p of parts) {
  const versions = [];
  for (const id of [...(p.alt || []), p.clean]) {
    const bg = id === p.clean ? (p.bg || 'white') : (id.endsWith('_black') ? 'black' : 'white');
    versions.push({ id, bg, ...(await dims(id)) });
  }
  items.push({ ...p, versions, createdAt: '2026-11-24T12:00:00.000Z' });
}
const r = await fetch(base + '/api/library', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ password: process.env.LIBRARY_PASSWORD, action: 'import', items }),
});
console.log(r.status, await r.text());
