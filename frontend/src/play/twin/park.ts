/** Morning Park, painted by code straight onto the pixel grid in the PDF's palette. All strips repeat seamlessly. */
export type C2 = HTMLCanvasElement;
type Ctx = CanvasRenderingContext2D;
export const cv = (w: number, h: number): [C2, Ctx] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!]; };
export const hash = (x: number, y: number, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const u32 = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export const LEAF = ['#36584f', '#476d56', '#618757', '#80a05d', '#a3b867', '#c3ca7d'];
export const PALE = ['#8aac92', '#9ab997', '#aac499', '#bacd9f', '#c9d6a9', '#d4ddb2'];
const TEAL = ['#779f90', '#84ab99', '#91b59e', '#9ebfa5', '#abc9ac', '#b7d0b2'];
const LAWN = ['#7fa77f', '#8fb37c', '#9dbd7a', '#a9c57b', '#b6cd82', '#c3d58c'];
const CLOUD = ['#f0d6b9', '#f6e1c8', '#fbedd9', '#fdf5e6', '#fefaf1', '#fffdf8'];
export type Blob = [x: number, y: number, r: number];

/** Lit, leafy volume: spheres for form, overlapping little leaves for texture, six flat tones. */
export function foliage(ctx: Ctx, blobs: Blob[], ramp: string[], o: { wrap?: number; leaf?: number; seed?: number; rough?: number; edge?: boolean; lift?: number } = {}) {
  const W = ctx.canvas.width, H = ctx.canvas.height, leaf = o.leaf ?? 5, seed = o.seed ?? 1, rough = o.rough ?? 1;
  const im = ctx.getImageData(0, 0, W, H), d = new Uint32Array(im.data.buffer), col = ramp.map(u32);
  const all = o.wrap ? blobs.flatMap(([x, y, r]) => [[x - o.wrap!, y, r], [x, y, r], [x + o.wrap!, y, r]] as Blob[]).filter(([x, , r]) => x + r + 4 > 0 && x - r - 4 < W) : blobs;
  const top = Math.min(...all.map((b) => b[1] - b[2])), bot = Math.max(...all.map((b) => b[1] + b[2]));
  const mask = new Float32Array(W * H).fill(-1), cells = o.wrap ? Math.round(o.wrap / leaf) : 1e6;
  for (let y = Math.max(0, Math.floor(top - 4)); y < Math.min(H, bot + 4); y++) {
    // only look at pixels that can be inside a blob: most of a strip is empty
    const near = all.filter((b) => Math.abs(y - b[1]) < b[2] + 3), on = new Uint8Array(W);
    for (const [bx, by, r] of near) { const hw = Math.sqrt(Math.max(0, (r + 3) ** 2 - (y - by) ** 2)); on.fill(1, Math.max(0, Math.floor(bx - hw)), Math.max(0, Math.min(W, Math.ceil(bx + hw) + 1))); }
    const gy = Math.floor(y / leaf), lc = new Map<number, number[]>();
    const leaves = (gx: number) => { let v = lc.get(gx); if (!v) { v = []; const cx = mod(gx, cells); for (let j = -1; j <= 1; j++) { const q = hash(cx, gy + j, seed), q2 = hash(cx, gy + j, seed + 9); v.push((gx + 0.2 + q * 0.6) * leaf, (gy + j + 0.2 + q2 * 0.6) * leaf, q); } lc.set(gx, v); } return v; };
    for (let x = 0; x < W; x++) {
    if (!on[x]) continue;
    let bd = 1e9, lv = 0, lh = 0; // nearest leaf: each is a little scale, lit on its upper edge
    const gx = Math.floor(x / leaf);
    for (let i = -1; i <= 1; i++) { const v = leaves(gx + i); for (let m = 0; m < 9; m += 3) { const ex = x - v[m], ey = (y - v[m + 1]) * 1.05, dd = ex * ex + ey * ey; if (dd < bd) { bd = dd; lv = (v[m + 1] - y) / leaf - (ex * 0.25) / leaf; lh = v[m + 2]; } } }
    bd = Math.sqrt(bd) / leaf;
    let z = -1, nx = 0, ny = 0;
    for (const [bx, by, r0] of near) {
      const r = r0 + (0.55 - bd) * 3.4 * rough, dx = x - bx, dy = y - by, q = r * r - dx * dx - dy * dy;
      if (q > 0) { const zz = Math.sqrt(q) + r0 * 0.25 - by * 0.12 + 1e3; if (zz > z) { z = zz; nx = dx / r; ny = dy / r; } }
    }
    if (z < 0) continue;
    const tall = 1 - (y - top) / (bot - top);
    const l = 0.39 - ny * 0.46 + nx * 0.16 + (lv * 0.2 + (0.42 - bd) * 0.3) * rough + (lh - 0.5) * 0.16 * rough + (tall - 0.5) * 0.26 + (o.lift ?? 0);
    const k = Math.max(0, Math.min(5, Math.floor(l * 6)));
    d[y * W + x] = col[k]; mask[y * W + x] = k;
  } }
  if (o.edge !== false) for (let y = 1; y < H - 1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (mask[i] < 0) continue;
    const L = y * W + (o.wrap ? mod(x - 1, W) : Math.max(0, x - 1)), Q = y * W + (o.wrap ? mod(x + 1, W) : Math.min(W - 1, x + 1));
    if (mask[i + W] < 0 || (mask[L] < 0 && mask[i] < 4) || (mask[Q] < 0 && mask[i] < 3)) d[i] = col[Math.max(0, mask[i] - 2)];
  }
  ctx.putImageData(im, 0, 0);
}
const FLOWERS = [['..CC..', 'CCPPCC', 'CPYYPC', 'DCYYCD', 'CCPPCC', 'DC..CD'], ['.CC.', 'CPPC', 'DCYD', '.DD.'], ['.C.', 'CYC', '.C.']];
const TINT: Record<string, Record<string, string>> = { coral: { D: '#b9483f', C: '#e8705c', P: '#f59a80', Y: '#f8d070' }, pink: { D: '#a83f6b', C: '#d9608f', P: '#f08fb0', Y: '#f8d070' }, gold: { D: '#c98a34', C: '#efb54a', P: '#f8d070', Y: '#fff0b8' } };
function flower(ctx: Ctx, x: number, y: number, kind: number, tint = 'coral') {
  FLOWERS[kind].forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') { ctx.fillStyle = TINT[tint][c]; ctx.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1); } }));
}
export const R = (ctx: Ctx, x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

/** Trunk with a flared foot, forked top and bark grain. */
export function trunk(ctx: Ctx, x: number, y0: number, y1: number, w: number, c: string[]) {
  for (const s of [-1, 1]) for (let i = 0; i < 20; i++) { const X = x + s * (w * 0.3 + i * 0.85), Y = y0 + 10 - i; R(ctx, X - 2, Y, 5, 2, c[0]); R(ctx, X - 1, Y, 3, 2, c[2]); }
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0) / (y1 - y0), hw = w * (0.5 + Math.max(0, t - 0.75) * 1.3 + Math.max(0, 0.2 - t) * 1.2), wob = Math.sin(y * 0.16 + x) * 1.2, a = Math.round(x - hw + wob), b = Math.round(x + hw + wob);
    for (let i = a; i <= b; i++) { const u = (i - a) / (b - a), g = hash(i, Math.floor(y / 7), 3); R(ctx, i, y, 1, 1, i === a || i === b ? c[0] : u < 0.3 ? c[1] : g > 0.72 ? c[1] : u > 0.62 && g < 0.5 ? c[3] : c[2]); }
  }
}
export const BARK = ['#4f332d', '#714837', '#916046', '#b27e58'], BARK_P = ['#a8977f', '#b5a288', '#c0ae91', '#ccbb9c'];
export const canopy = (x: number, y: number, r: number, seed: number): Blob[] => [[x, y + r * 0.1, r * 0.46], ...Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI * 2 + seed, k = 0.62 + hash(i, seed, 6) * 0.14; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.72, r * (0.25 + hash(i, seed, 5) * 0.13)] as Blob; }), [x - r * 0.28, y - r * 0.2, r * 0.36], [x + r * 0.32, y - r * 0.12, r * 0.34], [x, y + r * 0.34, r * 0.3]];
export function sprinkle(ctx: Ctx, blobs: Blob[], n: number, seed: number, tint: string) {
  const pts: [number, number][] = [];
  for (let i = 0; pts.length < n && i < 400; i++) {
    const b = blobs[Math.floor(hash(i, seed, 1) * blobs.length)], a = hash(i, seed, 2) * 6.28, d = Math.sqrt(hash(i, seed, 3)) * b[2] * 0.75, x = b[0] + Math.cos(a) * d, y = b[1] + Math.sin(a) * d, k = hash(i, seed, 4);
    if (pts.every((p) => Math.hypot(p[0] - x, p[1] - y) > 12)) { pts.push([x, y]); flower(ctx, x - 3, y - 3, k > 0.42 ? 0 : k > 0.2 ? 1 : 2, tint); }
  }
}

export interface Strip { c: C2; y: number; k: number; x: number; drift?: number }   // y: top relative to her feet; k: scroll speed vs. her; x: what sits at screen centre when cam = 0
export interface Park { strips: Strip[]; front: Strip[]; skyAt: (H: number, feet: number) => C2; block: C2; petal: C2; floor: (ctx: Ctx, W: number, H: number, feet: number, cam: number, cx: number) => void }

/** Ground in perspective. shade(wx, v, k) colours one pixel: wx across the floor, v rows below the back edge (feet at 17), k how near.
 *  When she walks, each row slides along and only the strip that comes into view is painted, so a moving floor costs almost nothing. */
export function groundOf(shade: (wx: number, v: number, k: number) => number, depth: number, near = (v: number) => v / 50 + 1): Park['floor'] {
  let im: ImageData | undefined, d = new Uint32Array(0), at = new Float64Array(0);
  return (ctx, W, H, feet, cam, cx) => {
    const y0 = feet - 17, h = Math.min(H - y0, depth); if (h <= 0) return;
    if (!im || im.width !== W || im.height < h) { const tall = Math.min(depth, h + 60); im = ctx.createImageData(W, tall); d = new Uint32Array(im.data.buffer); at = new Float64Array(tall).fill(NaN); }
    for (let j = 0; j < h; j++) {
      const v = j - 17, k = near(v), o = j * W, off = Math.round(cam * k - cx), by = off - at[j]; if (by === 0) continue;
      let a = 0, b = W;
      if (by > 0 && by < W) { d.copyWithin(o, o + by, o + W); a = W - by; } else if (by < 0 && by > -W) { d.copyWithin(o - by, o, o + W + by); b = -by; }
      for (let i = a; i < b; i++) d[o + i] = shade((i + off) / k, v, k);
      at[j] = off;
    }
    ctx.putImageData(im, 0, y0, 0, 0, W, h);
  };
}
/** Painting that can be done in small pieces between frames, or finished on the spot if it is needed right now. */
export function slowly<T>(job: Generator<void, T>) {
  let made: { v: T } | undefined;
  const bit = () => { const r = job.next(); if (r.done) made = { v: r.value }; };
  return { now: () => { while (!made) bit(); return made.v; }, calmly: async () => { while (!made) { bit(); await new Promise((r) => setTimeout(r, 0)); } } };
}

export function buildPark(): Park {
  const strips: Strip[] = [];
  { // clouds: big cumulus low, small ones high, all with flat bases
    const [c, x] = cv(640, 150);
    const all: [number, number, number][] = [[70, 62, 1.7], [128, 88, 1.15], [300, 92, 0.9], [420, 58, 1.8], [486, 90, 1.1], [565, 98, 0.8], [230, 24, 0.62], [350, 34, 0.45], [520, 16, 0.55]];
    all.forEach(([X, Y, s], i) => {
      const [t, q] = cv(640, 150);
      foliage(q, [[X, Y, 17 * s], [X - 19 * s, Y + 7 * s, 12 * s], [X + 17 * s, Y + 5 * s, 13 * s], [X + 33 * s, Y + 11 * s, 8 * s], [X - 34 * s, Y + 12 * s, 7 * s], [X + 5 * s, Y + 9 * s, 14 * s]], CLOUD, { leaf: 9, rough: 0.5, seed: 31 + i, edge: false, lift: 0.2 });
      q.clearRect(0, Math.round(Y + 16 * s), 640, 150);
      x.drawImage(t, 0, 0);
    });
    strips.push({ c, y: -330, k: 0.035, x: 80, drift: 1.1 }, { c, y: -206, k: 0.05, x: 245, drift: 1.6 });
  }
  { // hazy hills + apartment blocks with water tanks
    const [c, x] = cv(480, 84);
    for (let i = 0; i < 480; i++) { const t = (i / 480) * Math.PI * 2, h = 26 + Math.sin(t * 2 + 1) * 8 + Math.sin(t * 5) * 4; R(x, i, 84 - h, 1, h, '#e8d0b0'); R(x, i, 84 - h * 0.62 - Math.sin(t * 3) * 4, 1, 60, '#dfc8a7'); }
    const flat = (X: number, w: number, h: number, a: string) => {
      const y = 70 - h;
      R(x, X, y, w, h + 14, a); R(x, X + w * 0.68, y, w * 0.32, h + 14, '#dcbb9a'); R(x, X - 1, y - 2, w + 2, 3, '#f4e0c2'); R(x, X + 5, y - 10, 9, 8, '#c8b096'); R(x, X + 5, y - 10, 9, 1, '#dcc8ac'); R(x, X + w - 8, y - 12, 1, 10, '#c8b096'); R(x, X + w - 11, y - 10, 7, 1, '#c8b096');
      for (let j = y + 6; j < 64; j += 10) for (let i = X + 4; i < X + w - 6; i += 9) { R(x, i, j, 4, 5, hash(i, j) > 0.6 ? '#cdbca8' : '#bfb5a8'); if (hash(i, j, 2) > 0.62) R(x, i - 1, j + 4, 6, 2, '#f4e0c2'); }
    };
    flat(34, 34, 40, '#edcfac'); flat(70, 27, 28, '#eac6a3'); flat(236, 30, 34, '#eac6a3'); flat(268, 40, 48, '#edcfac'); flat(400, 32, 31, '#edcfac');
    foliage(x, Array.from({ length: 22 }, (_, i) => [i * 22 + hash(i, 1) * 9, 78 - hash(i, 2) * 7, 10 + hash(i, 3) * 8] as Blob), TEAL, { wrap: 480, seed: 4, edge: false });
    strips.push({ c, y: -118, k: 0.16, x: 170 });
  }
  { // pale middle trees on a soft lawn
    const [c, x] = cv(420, 118);
    [[58, 40, 34], [196, 48, 28], [318, 38, 36]].forEach(([X, Y, r], i) => { trunk(x, X, Y + 14, 102, 7, BARK_P); foliage(x, canopy(X, Y, r, i + 2), PALE, { wrap: 420, seed: 12 + i }); });
    foliage(x, Array.from({ length: 16 }, (_, i) => [i * 26.25, 106 - hash(i, 8) * 4, 8 + hash(i, 9) * 5] as Blob), LAWN, { wrap: 420, seed: 22, edge: false });
    R(x, 0, 106, 420, 12, '#a8c274');
    strips.push({ c, y: -148, k: 0.34, x: 126 });
  }
  { // near: lawn, path into the distance, brick walls, gulmohar trees, bench, lamp
    const W = 380, G = 182, [c, x] = cv(W, G), y = (v: number) => G + v;     // v: height relative to the lawn edge
    R(x, 0, y(-34), W, 34, '#9cbb63');
    for (let i = 0; i < W; i++) R(x, i, y(-36 + Math.sin((i / W) * Math.PI * 6) * 2), 1, 4, '#b7cc78');
    for (let i = 0; i < 260; i++) R(x, hash(i, 1, 7) * W, y(-30 + hash(i, 2, 7) * 28), 2 + hash(i, 3, 7) * 4, 1, hash(i, 4, 7) > 0.5 ? '#86a956' : '#b2c96c');
    for (let v = -34; v < 0; v++) { const t = (v + 34) / 34, hw = 8 + t * t * 34, cx = 60 + Math.sin((1 - t) * 2.4) * 16 * (1 - t); R(x, cx - hw, y(v), hw * 2, 1, '#f2d7a8'); R(x, cx - hw, y(v), 2, 1, '#d9b883'); R(x, cx + hw - 2, y(v), 2, 1, '#d9b883'); if (v % 3 === 0) R(x, cx - hw * 0.6 + hash(v, 1) * hw, y(v), 3 + t * 8, 1, '#e5c492'); }
    ([[150, -108, 45], [314, -114, 49]] as Blob[]).forEach(([X, Y, r], i) => { trunk(x, X, y(Y + 30), y(-26), 13, BARK); const b = canopy(X, y(Y), r, i + 5); foliage(x, b, LEAF, { wrap: W, seed: 40 + i, leaf: 6 }); sprinkle(x, b.slice(1), 13, 60 + i, 'coral'); });
    R(x, 231, y(-112), 3, 92, '#453a3d'); R(x, 229, y(-26), 7, 8, '#453a3d'); R(x, 226, y(-124), 13, 13, '#453a3d'); R(x, 228, y(-122), 9, 9, '#fbe6a6'); R(x, 229, y(-121), 3, 6, '#fff8dc'); R(x, 224, y(-126), 17, 3, '#5f5152'); R(x, 230, y(-129), 5, 3, '#453a3d');
    const hedge: Blob[] = [[116, -38, 13], [132, -42, 14], [152, -37, 13], [170, -41, 12], [196, -37, 12], [214, -40, 13], [238, -37, 12], [258, -41, 14], [280, -38, 13], [300, -42, 13], [320, -37, 13], [342, -40, 12]].map(([a, b, r]) => [a, y(b), r]);
    foliage(x, hedge, LEAF, { seed: 70 }); sprinkle(x, hedge, 15, 81, 'coral');
    const wx = 112, ww = 250; // brick wall with a stone cap, between two pillars
    R(x, wx, y(-34), ww, 22, '#6f3f33');
    for (let r = 0; r < 3; r++) for (let i = -1; i < 20; i++) { const X = wx + i * 14 + (r % 2) * 7, a = Math.max(wx, X + 1), b = Math.min(wx + ww, X + 13), t = hash(i, r, 6); if (b <= a) continue; R(x, a, y(-27 + r * 5), b - a, 4, t > 0.66 ? '#cf7f5c' : t > 0.3 ? '#bd6a4c' : '#a9583f'); R(x, a, y(-27 + r * 5), b - a, 1, t > 0.3 ? '#dd946d' : '#bd6a4c'); }
    for (let i = 0; i < 19; i++) { const a = wx + i * 14, w = Math.min(14, wx + ww - a); if (w <= 1) break; R(x, a, y(-34), w, 7, '#8a5f47'); R(x, a + 1, y(-34), w - 1, 6, '#e0b98a'); R(x, a + 1, y(-34), w - 1, 2, '#f3d5a8'); R(x, a + 1, y(-29), w - 1, 1, '#c79a70'); }
    for (const X of [104, 350]) {
      R(x, X - 1, y(-40), 22, 30, '#653529');
      for (let r = 0; r < 5; r++) for (let i = 0; i < 2; i++) { const a = X + (r % 2 ? i * 13 : i * 8), w = r % 2 ? (i ? 7 : 12) : i ? 12 : 7; R(x, a, y(-34 + r * 4.8), w, 4, i ? '#a9583f' : '#c97856'); R(x, a, y(-34 + r * 4.8), w, 1, i ? '#bd6a4c' : '#dd946d'); }
      R(x, X - 4, y(-42), 28, 8, '#7a533f'); R(x, X - 3, y(-41), 26, 5, '#e6c193'); R(x, X - 3, y(-41), 26, 2, '#f8dfb5'); R(x, X + 15, y(-39), 8, 3, '#d0a67b');
    }
    for (const [dx, dy, h, cc] of [[0, -39, 5, '#c98a56'], [0, -32, 5, '#b5764a'], [-2, -24, 5, '#d79a63']] as const) { R(x, 206 + dx, y(dy), 48 - dx * 2, h, '#5f3f30'); R(x, 207 + dx, y(dy + 1), 46 - dx * 2, h - 2, cc); }
    for (const X of [210, 246]) { R(x, X, y(-39), 3, 32, '#453a3d'); R(x, X - 2, y(-9), 7, 2, '#453a3d'); }
    const small: Blob[] = [[92, -16, 8], [99, -20, 8], [376, -18, 8], [4, -14, 7]].map(([a, b, r]) => [a, y(b), r]);
    foliage(x, small, LEAF, { wrap: W, seed: 90 }); sprinkle(x, small.slice(0, 3), 4, 93, 'pink');
    for (let i = 0; i < 170; i++) { const X = Math.floor(hash(i, 5, 8) * W), h = 3 + hash(i, 6, 8) * 5, b = hash(i, 7, 8) * 8; if (X > 16 && X < 104) continue; R(x, X, y(-2 - b - h), 1, h, hash(i, 8, 8) > 0.5 ? '#b7cc78' : '#7b9f50'); R(x, X + 1, y(-1 - b - h * 0.7), 1, h * 0.6, '#8fb25c'); }
    for (let i = 0; i < W; i++) if (Math.abs(i - 60) > 42) R(x, i, y(-2), 1, 2, '#6f8f4b');
    strips.push({ c, y: -16 - G, k: 0.68, x: 60 });
  }
  // front: flowering bushes closest to us
  const front: Strip[] = [1.45, 1.9, 2.3].map((k, i) => {
    const W = 300, H = 110, [c, x] = cv(W, H), leaf = i ? 10 : 6;
    const b: Blob[] = Array.from({ length: 12 }, (_, j) => [j * 25 + hash(j, i, 11) * 10, 42 + hash(j, i, 12) * 14, 20 + hash(j, i, 13) * 9] as Blob);
    foliage(x, b, LEAF, { wrap: W, seed: 100 + i, leaf }); sprinkle(x, b, 13, 110 + i, ['coral', 'gold', 'pink'][i]);
    const g = x.getImageData(0, 0, W, H), d = new Uint32Array(g.data.buffer), base = u32(LEAF[0]);
    for (let q = 62 * W; q < d.length; q++) if (!d[q]) d[q] = base;
    x.putImageData(g, 0, 0);
    return { c, y: 0, k, x: 0 };
  });

  // ---- floor: perspective tiles, scrolled row by row (the 16-bit trick, see groundOf) ----
  const F = { base: u32('#e2a077'), alt: u32('#e8aa81'), alt2: u32('#da966e'), hi: u32('#f2c198'), grout: u32('#bd7a5c'), spot: u32('#cf8a66'), back: u32('#a98457') };
  const L = { a: u32('#f3bd90'), b: u32('#e9a97e'), c: u32('#cf8a64'), g: u32('#93513f') }, BR = { a: u32('#b86a4e'), b: u32('#a85b43'), c: u32('#c67a5a'), g: u32('#7c4534') };
  const HZ = 50, LIP = 14, FACE = 22, row = (k: number) => Math.floor(7.2 / k);
  const floor = groundOf((wx, v, k) => {
    if (v < LIP) {
      const r = row(k), fx = mod(wx + 15, 30);
      if (v < -15) return F.back;
      if (row(k + 1 / HZ) !== r || fx < 1 / k) return F.grout;
      if (row(k - 1 / HZ) !== r || fx < 2 / k) return F.hi;
      const n = hash(Math.floor(wx / 3), v, 22), q = hash(Math.floor((wx + 15) / 30), r, 21); return n > 0.972 ? F.spot : n < 0.025 ? F.hi : q > 0.7 ? F.alt2 : q > 0.35 ? F.base : F.alt;
    }
    if (v < FACE) { const t = v - LIP; return mod(wx + 15, 30) < 1 ? L.g : t === 0 ? F.hi : t < 5 ? (hash(Math.floor(wx / 5), t, 23) > 0.9 ? L.b : L.a) : t < 7 ? L.c : L.g; }
    const t = v - FACE, b = Math.floor(t / 8), bx = wx + (b % 2) * 11, q = hash(Math.floor(bx / 22), b, 24);
    return t % 8 === 7 || mod(bx, 22) < 1 || t < 2 ? BR.g : t % 8 === 0 ? BR.c : q > 0.6 ? BR.a : q > 0.2 ? BR.b : BR.c;
  }, 17 + FACE + 44, (v) => Math.min(v, LIP) / HZ + 1);

  const SKY = ['#8fc6dc', '#a9d5e2', '#c3e1e5', '#d5e7e2', '#e4ead6', '#f1ebcf', '#fbebc7', '#fde2b4'].map(u32);
  const skyAt = (H: number, feet: number) => {
    const [c, x] = cv(4, H), im = x.createImageData(4, H), d = new Uint32Array(im.data.buffer);
    for (let y = 0; y < H; y++) for (let i = 0; i < 4; i++) { const t = Math.max(0, Math.min(6.99, 7 - (feet - 60 - y) / 30)), k = Math.floor(t); d[y * 4 + i] = SKY[t - k > BAYER[(y % 4) * 4 + i] ? k + 1 : k]; }
    x.putImageData(im, 0, 0); return c;
  };

  const [block, b] = cv(19, 19);
  R(b, 0, 0, 19, 19, '#7a4a1e'); R(b, 1, 1, 17, 17, '#e9a82c'); R(b, 1, 1, 17, 2, '#fbd76a'); R(b, 1, 1, 2, 17, '#fbd76a'); R(b, 1, 16, 17, 2, '#b97818'); R(b, 16, 1, 2, 17, '#c98a1e');
  for (const [i, j] of [[3, 3], [15, 3], [3, 15], [15, 15]]) R(b, i, j, 1, 1, '#7a4a1e');
  for (const [dx, dy, c] of [[1, 1, '#a8660f'], [0, 0, '#fffaf0']] as const) ['.WWWW.', 'WW..WW', 'WW..WW', '...WW.', '..WW..', '..WW..', '......', '..WW..', '..WW..'].forEach((r, j) => [...r].forEach((q, i) => { if (q === 'W') R(b, 6 + i + dx, 5 + j + dy, 1, 1, c); }));
  const [petal, pc] = cv(6, 6); flower(pc, 0, 0, 0);
  return { strips, front, skyAt, block, floor, petal };
}
