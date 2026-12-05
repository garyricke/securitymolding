/* Glossy-floor reflection for a cleaned part photo, done in code (no AI).
   Asking the image model for "a slight reflection" is a coin toss: it ignores it or overdoes it.
   This is the "reflection version" Gary picked for the knob (IMG_0617, 2026-11-24), extended to
   photos with several parts: each part is mirrored across its OWN lowest point, so a part that
   sits higher than its neighbour still gets a reflection that touches it.
   The reflection starts at ~22% strength, fades to nothing and softens with distance. */
import sharp from 'sharp';

const STRENGTH = 0.22;  // opacity right at the contact line ("slight", per Gary 2026-12-05)
const FADE = 0.2;      // fade length as a fraction of image height
const NEAR_BLUR = 2;    // blur at the contact line
const FAR_BLUR = 18;   // blur where the reflection fades out

export async function addReflection(input) {
  const { data: e, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, n = w * h;

  // Backdrop colour = median of the outer border; part = clearly different from it.
  const bw = Math.max(2, Math.round(Math.min(w, h) * 0.03)), border = [[], [], []];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= bw && x < w - bw && y >= bw && y < h - bw) continue;
    for (let c = 0; c < 3; c++) border[c].push(e[(y * w + x) * 3 + c]);
  }
  const bg = border.map((v) => { v.sort((p, q) => p - q); return v[v.length >> 1]; });
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(e[i * 3] - bg[0], e[i * 3 + 1] - bg[1], e[i * 3 + 2] - bg[2]);
    mask[i] = d > 40 ? 255 : 0;
  }

  // Group nearby pixels into parts (grow the mask a little so a part with dark gaps stays one piece).
  const grown = await sharp(Buffer.from(mask), { raw: { width: w, height: h, channels: 1 } })
    .blur(4).threshold(16).extractChannel(0).raw().toBuffer();
  const label = new Int32Array(n), floors = [0], sizes = [0];
  const stack = new Int32Array(n);
  let k = 0;
  for (let s = 0; s < n; s++) {
    if (!grown[s] || label[s]) continue;
    k++; let top = 0, floor = -1, size = 0;
    stack[top++] = s; label[s] = k;
    while (top) {
      const p = stack[--top], x = p % w, y = (p / w) | 0;
      if (mask[p]) { size++; if (y > floor) floor = y; }
      if (x > 0 && grown[p - 1] && !label[p - 1]) { label[p - 1] = k; stack[top++] = p - 1; }
      if (x < w - 1 && grown[p + 1] && !label[p + 1]) { label[p + 1] = k; stack[top++] = p + 1; }
      if (y > 0 && grown[p - w] && !label[p - w]) { label[p - w] = k; stack[top++] = p - w; }
      if (y < h - 1 && grown[p + w] && !label[p + w]) { label[p + w] = k; stack[top++] = p + w; }
    }
    floors.push(floor); sizes.push(size);
  }
  const minSize = n * 0.002;
  if (!sizes.some((s) => s >= minSize)) throw new Error('Could not find the part to reflect.');

  const raw = { raw: { width: w, height: h, channels: 3 } };
  const near = await sharp(e, raw).blur(NEAR_BLUR).raw().toBuffer();
  const far = await sharp(e, raw).blur(FAR_BLUR).raw().toBuffer();

  // Mirror every part pixel below that part's floor line.
  const fade = FADE * h, A = new Float32Array(n), R = new Float32Array(n * 3);
  for (let p = 0; p < n; p++) {
    const id = label[p];
    if (!id || !mask[p] || sizes[id] < minSize) continue;
    const x = p % w, y = (p / w) | 0, d = floors[id] - y, t = floors[id] + 1 + d;
    if (t >= h || d >= fade) continue;
    const f = d / fade, a = STRENGTH * (1 - f) * (1 - f * 0.4);
    const q = t * w + x;
    if (a <= A[q]) continue;
    A[q] = a;
    for (let c = 0; c < 3; c++) R[q * 3 + c] = near[p * 3 + c] * (1 - f) + far[p * 3 + c] * f;
  }

  // Soften the reflection's own edges (premultiplied, so blurred-in edges keep the right colour),
  // then lay it on the backdrop, never over a part.
  const a8 = Buffer.alloc(n), p8 = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) { a8[i] = Math.round(A[i] * 255); for (let c = 0; c < 3; c++) p8[i * 3 + c] = Math.round(R[i * 3 + c] * A[i]); }
  const aS = await sharp(a8, { raw: { width: w, height: h, channels: 1 } }).blur(2).extractChannel(0).raw().toBuffer();
  const pS = await sharp(p8, raw).blur(2).raw().toBuffer();
  const out = Buffer.from(e);
  for (let i = 0; i < n; i++) {
    if (mask[i] || !aS[i]) continue;
    const a = aS[i] / 255;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(Math.min(255, e[i * 3 + c] * (1 - a) + pS[i * 3 + c]));
  }
  return sharp(out, raw).png().toBuffer();
}
