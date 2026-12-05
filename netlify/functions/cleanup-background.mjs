/* Background function (runs up to 15 min): AI cleanup of one light-box part photo.
   Started by /api/library. Same recipe Gary approved on 2026-11-24
   (gpt-image-1.5 stopped accepting edits on this account by 2026-12-04, so it falls back to gpt-image-2)
   (tools/photo-cleanup/bin/cleanup.py + colormatch.py):
     gpt-image-1.5 /images/edits, quality high, input_fidelity high,
     size matched to orientation, input = original as JPG ~2048px,
     then a Lab colour match of the part back to the original (opaque parts only).
   Result -> Cloudinary securitymolding/library/<id>_v<n>, item status -> "review". */
import sharp from 'sharp';
import { passwordOk, cloudinary, cloudinaryUpload, getItem, putItem } from '../lib/shared.mjs';
import { addReflection } from '../lib/reflect.mjs';

const BASE_PROMPT = `This is a product photo of a single injection-molded plastic part, shot in a white light box. Retouch it into a flawless catalog photo of the SAME part.

Keep exactly the same: part geometry, every hole and its position and size, the molded texture/grain, color, camera angle, framing, lighting direction and soft shadow. Do not add, remove, move or reshape any feature. Do not add text or logos. Keep any intentional molded features (ribs, bosses, keys/notches that are clearly part of the design).

Remove only defects:
- flash: thin excess plastic or burrs on edges, hole edges and parting lines (make edges and hole edges clean and crisp)
- splay, silver streaks, flow lines, weld/knit lines, sink marks, gloss variation and scuffs on the surface
- ejector pin marks that are raised or sunken: make them perfectly flush with the surrounding surface, but keep the pin marks faintly visible as flat circular witness marks
- dust, lint, fingerprints, dirt and specks on the part and on the background
Make the background a clean, even, seamless white-to-light-grey sweep with no dirt or seams. Photorealistic, sharp, natural.`;

const WHITE_BG = 'Make the background a clean, even, seamless white-to-light-grey sweep with no dirt or seams.';
const BLACK_BG = 'Make the background a smooth, solid, pure black with no texture, seams, floor glow or cast shadow.';

function buildPrompt(item) {
  let p = BASE_PROMPT;
  if (item.bg === 'black') p = p.replace(WHITE_BG, BLACK_BG);
  p += '\n\nColor: keep the part exactly as dark and as saturated as in the original photo. Brighten only the background, never the part.';
  p += '\nSmall round dots on the part faces are ejector pins: render them flat and flush as faint round witness marks, never as holes. Do not add any circles or dots.';
  if (item.clear) p += `\nThis part is clear, transparent plastic: the ${item.bg === 'black' ? 'black' : 'white'} background must show through it. Keep it transparent. No floor, reflection or cast shadow.`;
  if (item.extra) p += '\n\nAlso: ' + item.extra;
  return p;
}

async function openaiEdit(jpg, size, prompt) {
  let last;
  for (const model of ['gpt-image-1.5', 'gpt-image-2']) {
    const fd = new FormData();
    fd.append('model', model);
    fd.append('prompt', prompt);
    fd.append('size', size);
    fd.append('quality', 'high');
    fd.append('n', '1');
    if (model === 'gpt-image-1.5') fd.append('input_fidelity', 'high'); // gpt-image-2 always keeps high fidelity and rejects the flag
    fd.append('image[]', new Blob([jpg], { type: 'image/jpeg' }), 'part.jpg');
    const r = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST', headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY }, body: fd,
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.data?.[0]?.b64_json) return { png: Buffer.from(j.data[0].b64_json, 'base64'), model };
    last = `${model}: ${j.error?.message || 'HTTP ' + r.status}`;
    console.error(last);
  }
  throw new Error('OpenAI edit failed. ' + last);
}

/* ---------- colour match (port of tools/photo-cleanup/bin/colormatch.py) ---------- */
const M = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]];
const W = [0.9505, 1, 1.089];
const Mi = (() => { // inverse of M
  const [a, b, c] = M[0], [d, e, f] = M[1], [g, h, i] = M[2];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A, -(b * i - c * h), b * f - c * e], [B, a * i - c * g, -(a * f - c * d)], [C, -(a * h - b * g), a * e - b * d]].map((r) => r.map((v) => v / det));
})();
const lin = (v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
const fl = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
function toLab(r, g, b) {
  r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
  const x = fl((M[0][0] * r + M[0][1] * g + M[0][2] * b) / W[0]);
  const y = fl((M[1][0] * r + M[1][1] * g + M[1][2] * b) / W[1]);
  const z = fl((M[2][0] * r + M[2][1] * g + M[2][2] * b) / W[2]);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function fromLab(L, A, B) {
  const fy = (L + 16) / 116, fx = fy + A / 500, fz = fy - B / 200;
  const inv = (f) => (f > 0.2069 ? f ** 3 : (f - 16 / 116) / 7.787);
  const X = inv(fx) * W[0], Y = inv(fy) * W[1], Z = inv(fz) * W[2];
  return [0, 1, 2].map((k) => {
    const c = Mi[k][0] * X + Mi[k][1] * Y + Mi[k][2] * Z;
    const s = c > 0.0031308 ? 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055 : 12.92 * c;
    return Math.min(255, Math.max(0, s * 255));
  });
}
function labImage(raw) {
  const n = raw.length / 3, lab = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) lab.set(toLab(raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]), i * 3);
  return lab;
}
// The part = pixels clearly different from the backdrop. The backdrop colour is the median of
// the photo's outer border, so a grey, blue-grey or warm sweep works as well as a white one
// (a fixed "colourful or dark" test once counted a blue-grey sweep as part and washed a red part out).
function partMask(lab, w, h) {
  const bw = Math.max(2, Math.round(Math.min(w, h) * 0.04)), border = [[], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= bw && x < w - bw && y >= bw && y < h - bw) continue;
    const i = (y * w + x) * 3; for (let c = 0; c < 3; c++) border[c].push(lab[i + c]);
  }
  const bg = border.map((v) => { v.sort((p, q) => p - q); return v[v.length >> 1]; });
  const n = w * h, m = new Uint8Array(n);
  m.bgChroma = Math.hypot(bg[1], bg[2]);
  for (let i = 0; i < n; i++) {
    const dL = lab[i * 3] - bg[0], da = lab[i * 3 + 1] - bg[1], db = lab[i * 3 + 2] - bg[2];
    m[i] = Math.hypot(dL, da, db) > 25 ? 255 : 0;
  }
  return m;
}
function stats(lab, mask) {
  const s = [0, 0, 0], q = [0, 0, 0]; let n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) { n++; for (let c = 0; c < 3; c++) { const v = lab[i * 3 + c]; s[c] += v; q[c] += v * v; } }
  if (!n) return null;
  return { n, mean: s.map((v) => v / n), std: q.map((v, c) => Math.sqrt(Math.max(v / n - (s[c] / n) ** 2, 0))) };
}
async function colorMatch(origJpg, editPng) {
  const { data: o, info: oi } = await sharp(origJpg).resize(1024, 1024, { fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: e, info } = await sharp(editPng).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const oLab = labImage(o), eLab = labImage(e);
  const om = partMask(oLab, oi.width, oi.height), me = partMask(eLab, info.width, info.height);
  // A strongly coloured backdrop (e.g. the red sheet) tints the part in the original; copying
  // that colour would carry the cast over, so leave the AI's colour alone.
  if (om.bgChroma > 20) return { png: editPng, note: 'skipped (coloured backdrop)' };
  const so = stats(oLab, om), se = stats(eLab, me);
  const frac = (st, w, h) => (st ? st.n / (w * h) : 0);
  for (const f of [frac(so, oi.width, oi.height), frac(se, info.width, info.height)]) {
    if (f < 0.01 || f > 0.7) return { png: editPng, note: 'skipped (could not find the part)' };
  }
  // Nudge, never repaint: cap the shift so a bad measurement can't change the part's colour much.
  const lim = [10, 8, 8];
  so.mean = so.mean.map((v, c) => se.mean[c] + Math.max(-lim[c], Math.min(lim[c], v - se.mean[c])));
  // soft mask: grow ~2px then feather, like MaxFilter(5)+GaussianBlur(3)
  const grown = await sharp(Buffer.from(me), { raw: { width: info.width, height: info.height, channels: 1 } }).blur(1.5).threshold(20).extractChannel(0).raw().toBuffer();
  const alpha = await sharp(grown, { raw: { width: info.width, height: info.height, channels: 1 } }).blur(3).extractChannel(0).raw().toBuffer();
  const k = [0, 1, 2].map((c) => Math.min(1.1, Math.max(0.85, so.std[c] / Math.max(se.std[c], 1e-3))));
  const out = Buffer.alloc(e.length);
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i] / 255;
    if (a < 0.004) { out[i * 3] = e[i * 3]; out[i * 3 + 1] = e[i * 3 + 1]; out[i * 3 + 2] = e[i * 3 + 2]; continue; }
    const rgb = fromLab(...[0, 1, 2].map((c) => (eLab[i * 3 + c] - se.mean[c]) * k[c] + so.mean[c]));
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(rgb[c] * a + e[i * 3 + c] * (1 - a));
  }
  const png = await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
  return { png, note: `L ${se.mean[0].toFixed(1)} -> ${so.mean[0].toFixed(1)}` };
}

export { colorMatch }; // for local testing

export default async (req) => {
  let b;
  try { b = await req.json(); } catch { return; }
  if (!passwordOk(b.password)) { console.error('cleanup: bad password'); return; }
  const item = await getItem(b.id);
  if (!item) { console.error('cleanup: no item', b.id); return; }
  const t0 = Date.now();
  if (item.job?.reflect) return reflectJob(item, t0);
  try {
    const { cloud } = cloudinary();
    const src = `https://res.cloudinary.com/${cloud}/image/upload/c_limit,w_2048,h_2048,f_jpg,q_92/${item.orig}`;
    const r = await fetch(src);
    if (!r.ok) throw new Error('Could not load the original photo from Cloudinary (' + r.status + ')');
    const jpg = Buffer.from(await r.arrayBuffer());
    const { width: w, height: h } = await sharp(jpg).metadata();
    const size = w > h * 1.15 ? '1536x1024' : h > w * 1.15 ? '1024x1536' : '1024x1024';

    const { png: edited, model } = await openaiEdit(jpg, size, buildPrompt(item));
    let png = edited, cm = 'off';
    if (!item.clear && item.bg !== 'black') ({ png, note: cm } = await colorMatch(jpg, edited));

    const n = (item.versions?.length || 0) + 1;
    const publicId = `securitymolding/library/${item.id}_v${n}`;
    const up = await cloudinaryUpload(png, publicId);

    const fresh = (await getItem(item.id)) || item; // keep any name edits made while we worked
    fresh.versions = [...(fresh.versions || []), {
      id: publicId, at: new Date().toISOString(), bg: item.bg, clear: item.clear, extra: item.extra,
      model, colorMatch: cm, w: up.width, h: up.height, secs: Math.round((Date.now() - t0) / 1000),
    }];
    fresh.clean = publicId;
    fresh.status = 'review';
    fresh.error = null;
    fresh.job = null;
    await putItem(fresh);
    console.log(`cleanup ${item.id} v${n} ok in ${Math.round((Date.now() - t0) / 1000)}s, ${model}, colour ${cm}`);
  } catch (e) {
    console.error('cleanup failed', item.id, e);
    const fresh = (await getItem(item.id)) || item;
    fresh.status = 'error';
    fresh.error = String(e.message || e).slice(0, 400);
    await putItem(fresh);
  }
};

/* "Add reflection": a new version = the chosen version + a code-drawn floor reflection (no AI). */
async function reflectJob(item, t0) {
  const from = item.job.reflect;
  try {
    const { cloud } = cloudinary();
    const r = await fetch(`https://res.cloudinary.com/${cloud}/image/upload/f_png/${from}`);
    if (!r.ok) throw new Error('Could not load that version from Cloudinary (' + r.status + ')');
    const png = await addReflection(Buffer.from(await r.arrayBuffer()));
    const fresh = (await getItem(item.id)) || item;
    const base = (fresh.versions || []).find((v) => v.id === from) || {};
    const n = (fresh.versions?.length || 0) + 1;
    const publicId = `securitymolding/library/${item.id}_v${n}`;
    const up = await cloudinaryUpload(png, publicId);
    fresh.versions = [...(fresh.versions || []), {
      ...base, id: publicId, at: new Date().toISOString(), reflect: true, from,
      w: up.width, h: up.height, secs: Math.round((Date.now() - t0) / 1000),
    }];
    Object.assign(fresh, { clean: publicId, status: 'review', error: null, job: null });
    await putItem(fresh);
    console.log(`reflection ${item.id} v${n} from ${from} in ${Date.now() - t0}ms`);
  } catch (e) {
    console.error('reflection failed', item.id, e);
    const fresh = (await getItem(item.id)) || item;
    // The old versions are untouched, so go back to review rather than showing a failed cleanup.
    Object.assign(fresh, { status: fresh.clean ? 'review' : 'error', error: 'Adding the reflection failed: ' + String(e.message || e).slice(0, 300), job: null });
    await putItem(fresh);
  }
}
