/** The other worlds, painted by code in the same palette and on the same pixel grid as the park. */
import { BARK, buildPark, canopy, cv, foliage, groundOf, hash, LEAF, mod, R, slowly, sprinkle, trunk, u32, type C2, type Park, type Strip } from './park';

type Ctx = CanvasRenderingContext2D;
export type PlaceId = 'park' | 'trial' | 'gym' | 'street' | 'track';
export interface Place extends Park { indoor?: boolean; under: string }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

function skyOf(colors: string[], step = 30, base = 60): Park['skyAt'] {
  const SKY = colors.map(u32), n = SKY.length - 1;
  return (H, feet) => {
    const [c, x] = cv(4, H), im = x.createImageData(4, H), d = new Uint32Array(im.data.buffer);
    for (let y = 0; y < H; y++) for (let i = 0; i < 4; i++) { const t = Math.max(0, Math.min(n - 0.01, n - (feet - base - y) / step)), k = Math.floor(t); d[y * 4 + i] = SKY[t - k > BAYER[(y % 4) * 4 + i] ? k + 1 : k]; }
    x.putImageData(im, 0, 0); return c;
  };
}
/** Floorboards: long planks that get wider towards us. */
function boards(cols: string[], line: string, hi: string, rug?: (wx: number, v: number, k: number) => number | null) {
  const C = cols.map(u32), L = u32(line), Q = u32(hi), row = (k: number) => Math.floor(9 - 9 / k + 40 - 22 / k);
  return groundOf((wx, v, k) => {
    const r0 = rug?.(wx, v, k); if (r0 != null) return r0;
    const r = row(k), off = hash(r, 1, 61) * 90, p = Math.floor((wx + off) / 90);
    if (row(k + 0.02) !== r || mod(wx + off, 90) < 1 / k) return L;
    if (row(k - 0.02) !== r) return Q;
    const g = hash(Math.floor(wx / 9), v >> 1, 63);
    return g > 0.93 ? L : C[Math.floor(hash(p, r, 62) * C.length)];
  }, 400);
}
function bricks(x: Ctx, X: number, Y: number, w: number, h: number, c = ['#cf7f5c', '#bd6a4c', '#a9583f', '#7c4534']) {
  R(x, X, Y, w, h, c[3]);
  for (let r = 0; r * 7 < h; r++) for (let i = -1; i * 16 < w; i++) {
    const a = Math.max(X, X + i * 16 + (r % 2) * 8), b = Math.min(X + w, X + i * 16 + (r % 2) * 8 + 15), t = hash(i, r, 6), bh = Math.min(6, h - r * 7); if (b <= a) continue;
    R(x, a, Y + r * 7, b - a, bh, t > 0.72 ? c[0] : t > 0.25 ? c[1] : c[2]); R(x, a, Y + r * 7, b - a, 1, t > 0.25 ? '#d98e69' : c[1]);
  }
}
const frameRect = (x: Ctx, X: number, Y: number, w: number, h: number, c: [string, string, string]) => { R(x, X, Y, w, h, c[0]); R(x, X + 1, Y + 1, w - 2, h - 2, c[1]); R(x, X + 1, Y + 1, w - 2, 1, c[2]); R(x, X + 1, Y + 1, 1, h - 2, c[2]); };
const ceilings = (x: Ctx, W: number, h: number) => { // beams and boards above a room
  R(x, 0, 0, W, h, '#7d4f36');
  for (let i = 0; i < W; i += 26) { R(x, i, 0, 1, h, '#653d2a'); R(x, i + 1, 0, 1, h, '#946244'); }
  for (let y = h - 46; y > 0; y -= 74) { R(x, 0, y, W, 12, '#5f3826'); R(x, 0, y + 1, W, 9, '#8f5b3c'); R(x, 0, y + 1, W, 2, '#b07a50'); }
  R(x, 0, h - 14, W, 14, '#5f3826'); R(x, 0, h - 13, W, 10, '#9a6240'); R(x, 0, h - 13, W, 2, '#c08a5c'); R(x, 0, h, W, 2, 'rgba(90,50,30,.35)');
};
const lampAt = (x: Ctx, X: number, Y: number, c = '#3f5f5c', drop = 16) => { R(x, X, Y, 1, drop, '#453a3d'); for (let i = 0; i < 7; i++) R(x, X - 2 - i * 1.6, Y + drop + i, 5 + i * 3.2, 1, i < 2 ? '#2e4644' : c); R(x, X - 8, Y + drop + 7, 18, 3, '#fff3c4'); for (let i = 0; i < 22; i++) { x.fillStyle = `rgba(255,240,190,${0.16 - i * 0.006})`; x.fillRect(Math.round(X - 9 - i * 1.4), Y + drop + 10 + i * 2, Math.round(19 + i * 2.8), 2); } };
/** one garment on a hanger */
function garment(x: Ctx, X: number, Y: number, kind: 'bra' | 'tee' | 'leg' | 'dress', c: string, d: string, l: string) {
  R(x, X + 6, Y - 5, 1, 4, '#8a8078'); R(x, X + 2, Y - 1, 9, 1, '#8a6a4a');
  if (kind === 'bra') { R(x, X + 2, Y, 2, 6, c); R(x, X + 9, Y, 2, 6, c); R(x, X + 1, Y + 5, 11, 10, c); R(x, X + 1, Y + 13, 11, 3, d); R(x, X + 3, Y + 7, 4, 1, l); }
  if (kind === 'tee') { R(x, X - 1, Y + 1, 15, 8, c); R(x, X + 1, Y + 1, 11, 26, c); R(x, X + 10, Y + 5, 2, 22, d); R(x, X + 4, Y + 1, 5, 2, d); R(x, X + 3, Y + 6, 1, 16, l); R(x, X + 1, Y + 26, 11, 1, d); }
  if (kind === 'leg') { R(x, X + 1, Y, 11, 5, d); R(x, X + 1, Y + 5, 5, 34, c); R(x, X + 7, Y + 5, 5, 34, c); R(x, X + 10, Y + 5, 2, 34, d); R(x, X + 2, Y + 6, 1, 28, l); }
  if (kind === 'dress') { R(x, X, Y, 13, 14, c); R(x, X - 1, Y + 14, 15, 24, c); R(x, X + 11, Y + 2, 2, 36, d); for (let i = 0; i < 6; i++) R(x, X + 1 + (i % 2) * 5, Y + 6 + i * 5, 3, 2, l); R(x, X - 1, Y + 36, 15, 2, d); }
}

function* trial(park: Park): Generator<void, Place> {
  const W = 520, G = 420, TOP = G - 218, [c, x] = cv(W, G);          // G = where the wall meets the floor
  R(x, 0, TOP, W, G - TOP, '#f3dfbd');
  for (let y = TOP; y < G; y++) for (let i = 0; i < W; i++) { const t = (y - TOP) / (G - TOP); if (t < 0.4 && BAYER[(y % 4) * 4 + (i % 4)] > t * 2.4) R(x, i, y, 1, 1, '#faebcd'); else if (t > 0.72 && BAYER[(y % 4) * 4 + (i % 4)] < (t - 0.72) * 2.2) R(x, i, y, 1, 1, '#e8cca2'); }
  ceilings(x, W, TOP);
  R(x, 0, G - 10, W, 10, '#5f3826'); R(x, 0, G - 9, W, 8, '#9a6240'); R(x, 0, G - 9, W, 2, '#c08a5c');
  // the big carved mirror, right behind her
  const mx = 208, my = G - 186, mw = 104, mh = 182;
  frameRect(x, mx, my, mw, mh, ['#5a3420', '#a06a3c', '#cf9a5c']); R(x, mx + 8, my + 8, mw - 16, mh - 16, '#5a3420');
  for (let i = 0; i < 40; i++) { const a = i / 40; R(x, mx + 4 + a * (mw - 10), my + 3 + (i % 2), 2, 2, i % 2 ? '#e6bd7c' : '#7a4a2a'); R(x, mx + 4 + a * (mw - 10), my + mh - 5 - (i % 2), 2, 2, i % 2 ? '#e6bd7c' : '#7a4a2a'); }
  for (let i = 0; i < 66; i++) { const a = i / 66; R(x, mx + 3 + (i % 2), my + 4 + a * (mh - 10), 2, 2, i % 2 ? '#e6bd7c' : '#7a4a2a'); R(x, mx + mw - 5 - (i % 2), my + 4 + a * (mh - 10), 2, 2, i % 2 ? '#e6bd7c' : '#7a4a2a'); }
  R(x, mx + 10, my + 10, mw - 20, mh - 20, '#e6dcc4');
  R(x, mx + 10, my + mh - 46, mw - 20, 36, '#d3a67c'); R(x, mx + 10, my + mh - 48, mw - 20, 3, '#b98a62'); R(x, mx + 16, my + 40, 14, mh - 88, '#d8b7a0'); R(x, mx + 70, my + 60, 18, 46, '#c9cdbb');
  for (let y = 0; y < mh - 20; y++) for (const [o, w] of [[6, 10], [22, 4]]) { const X = mx + 10 + o + (mh - 20 - y) * 0.42; if (X + w < mx + mw - 10 && X > mx + 10) { x.fillStyle = 'rgba(255,252,240,.5)'; x.fillRect(Math.round(X), my + 10 + y, w, 1); } }
  // carved corners under the beam
  for (const [X, s] of [[mx - 22, 1], [mx + mw + 22, -1]] as const) for (let i = 0; i < 34; i++) for (let j = 0; j < 34 - i; j++) { const on = (i + j) % 6 < 2 || (i - j + 60) % 6 < 2 || j < 3 || i < 3 || i + j > 31; if (on) R(x, X + s * i - (s < 0 ? 1 : 0), TOP + j, 1, 1, (i + j) % 6 === 0 ? '#b07a50' : '#80502f'); }
  // curtained cubicles on the left
  for (const [X, cc] of [[34, ['#b5513a', '#cf6c4e', '#8c3a28', '#e08a66']], [112, ['#4f7462', '#6b927d', '#3a5749', '#8fb09a']]] as [number, string[]][]) {
    R(x, X - 4, TOP + 24, 70, 3, '#8a6a4a'); R(x, X - 4, TOP + 24, 70, 1, '#c9a06a');
    for (let i = 0; i < 62; i++) { const f = Math.sin(i * 0.62) * 0.5 + 0.5, b = G - 8 - Math.round(Math.sin(i * 0.3) * 2); R(x, X + i, TOP + 27, 1, b - TOP - 27, f > 0.72 ? cc[3] : f > 0.42 ? cc[1] : f > 0.16 ? cc[0] : cc[2]); }
    for (let i = 0; i < 62; i += 8) R(x, X + i, TOP + 22, 3, 5, '#c9a06a');
    R(x, X, G - 30, 62, 2, cc[3]); R(x, X, G - 26, 62, 1, cc[2]);
  }
  R(x, 182, TOP + 74, 20, 5, '#80502f'); for (const X of [184, 190, 196]) { R(x, X, TOP + 79, 2, 5, '#c9a06a'); R(x, X, TOP + 83, 4, 1, '#c9a06a'); }
  // shelf and clothes rail on the right
  R(x, 334, TOP + 52, 124, 5, '#5f3826'); R(x, 334, TOP + 52, 124, 3, '#b07a50');
  ([[340, '#6f9d8a'], [366, '#e6c9aa'], [392, '#c26b4e'], [420, '#4f7088']] as [number, string][]).forEach(([X, k], i) => { for (let j = 0; j < 3 + (i % 2); j++) { R(x, X, TOP + 46 - j * 6, 22, 6, '#5a3d30'); R(x, X + 1, TOP + 47 - j * 6, 20, 4, j % 2 ? k : i % 2 ? '#d7b48c' : '#8fab8e'); R(x, X + 1, TOP + 47 - j * 6, 20, 1, '#f2dcc0'); } });
  R(x, 334, TOP + 84, 124, 3, '#8a8078'); R(x, 334, TOP + 84, 124, 1, '#c9c0b4'); R(x, 336, TOP + 57, 2, 28, '#8a8078'); R(x, 454, TOP + 57, 2, 28, '#8a8078');
  ([['tee', '#c26b4e', '#a5523c', '#d98a68'], ['bra', '#7f9a80', '#64806c', '#a3bba3'], ['dress', '#3f7f86', '#2f6268', '#f2c14e'], ['leg', '#4a4c48', '#393b3a', '#6a6d67'], ['tee', '#e6c9aa', '#cdaa88', '#f7e6cf'], ['leg', '#7f9a80', '#64806c', '#a3bba3'], ['bra', '#d98aa0', '#b8687e', '#f0b3c2']] as const).forEach(([k, a, b, l], i) => garment(x, 340 + i * 16, TOP + 92, k, a, b, l));
  // bench, basket, plant
  R(x, 470, G - 30, 46, 6, '#5f3826'); R(x, 470, G - 34, 46, 6, '#c26b4e'); R(x, 470, G - 34, 46, 2, '#dd8f72'); for (const X of [473, 508]) R(x, X, G - 24, 4, 22, '#80502f');
  R(x, 4, G - 34, 22, 32, '#5f3826'); for (let j = 0; j < 8; j++) for (let i = 0; i < 5; i++) R(x, 5 + i * 4, G - 33 + j * 4, 4, 3, (i + j) % 2 ? '#c99358' : '#a5713f'); R(x, 2, G - 37, 26, 4, '#d9a86c');
  lampAt(x, 178, TOP, '#c9913f', 8); lampAt(x, 326, TOP, '#c9913f', 8);
  const K = { r: u32('#b8503a'), d: u32('#8c3527'), g: u32('#e6b56c'), l: u32('#d4745a'), f: u32('#f0d9ac') };
  const floor = boards(['#c98d5e', '#c08253', '#d39a6a', '#b97a4c'], '#8f5a3a', '#e0ac7c', (wx, v) => {
    const a = Math.abs(mod(wx + 260, 520) - 260); if (v < -7 || v > 22 || a > 84) return null;
    if (a > 80) return (v & 1) ? K.f : null;
    const e = Math.min(v + 7, 22 - v, (80 - a) / 2); if (e < 1) return K.d; if (e < 3) return K.g; if (e < 4) return K.d;
    const q = (a + Math.abs(v - 8) * 2.4) % 22; return q < 2 ? K.g : q < 5 ? K.d : (a ^ v) % 7 === 0 ? K.l : K.r;
  });
  return { ...park, indoor: true, under: '#5f3826', strips: [{ c, y: -17 - G, k: 1, x: 260 }], front: [], skyAt: (H) => { const [q, z] = cv(4, H); R(z, 0, 0, 4, H, '#7d4f36'); return q; }, floor };
}

function* gym(park: Park): Generator<void, Place> {
  const W = 520, G = 420, TOP = G - 216, [c, x] = cv(W, G);
  bricks(x, 0, TOP, W, G - TOP);
  ceilings(x, W, TOP);
  // three tall windows onto the trees
  for (const [X, w] of [[42, 96], [196, 128], [382, 96]] as const) {
    const Y = TOP + 44, h = 100;
    R(x, X - 5, Y - 5, w + 10, h + 10, '#5d4a44'); R(x, X - 4, Y - 4, w + 8, h + 8, '#a79c92'); R(x, X - 4, Y - 4, w + 8, 2, '#d0c6ba');
    const [t, q] = cv(w, h); for (let y = 0; y < h; y++) R(q, 0, y, w, 1, y < 26 ? '#cfe3e0' : y < 52 ? '#e6ead2' : '#fbebc7');
    foliage(q, [[w * 0.15, 74, 22], [w * 0.5, 84, 18], [w * 0.86, 70, 24]], ['#8aac92', '#9ab997', '#aac499', '#bacd9f', '#c9d6a9', '#d4ddb2'], { seed: X, edge: false }); R(q, 0, 88, w, 12, '#b7cc78');
    for (let y = 0; y < h; y++) for (const [o, ww] of [[0, 14], [24, 5]]) { const a = Math.round(o + (h - y) * 0.55 + w * 0.2); if (a < w) { q.fillStyle = 'rgba(255,253,240,.42)'; q.fillRect(a, y, ww, 1); } }
    x.drawImage(t, X, Y); for (let i = 1; i < Math.round(w / 42); i++) R(x, X + (i * w) / Math.round(w / 42) - 1, Y, 3, h, '#8d8278'); R(x, X, Y + 34, w, 2, '#8d8278');
    R(x, X - 7, Y + h + 4, w + 14, 5, '#7a6f66'); R(x, X - 7, Y + h + 4, w + 14, 2, '#cfc5b8');
  }
  for (const [X, a, b] of [[160, '#b5513a', '#f2c14e'], [344, '#3f6f86', '#f6e3b8']] as const) { for (let j = 0; j < 46; j++) { const w = j < 34 ? 24 : 24 - (j - 34) * 2; R(x, X + (24 - w) / 2, TOP + 26 + j, w, 1, j < 2 || w < 3 ? '#5a3420' : a); } R(x, X + 3, TOP + 30, 18, 1, b); R(x, X + 8, TOP + 38, 8, 8, b); R(x, X + 10, TOP + 40, 4, 4, a); R(x, X - 3, TOP + 24, 30, 2, '#80502f'); }
  R(x, 0, G - 30, W, 30, '#6b4030'); for (let i = 0; i < W; i += 20) { R(x, i, G - 28, 19, 24, '#a56a46'); R(x, i, G - 28, 19, 2, '#c98f66'); R(x, i + 3, G - 23, 13, 15, '#965c3c'); } R(x, 0, G - 32, W, 3, '#d9a674'); R(x, 0, G - 4, W, 4, '#5a3426');
  // dumbbell rack
  for (const j of [0, 1]) { const Y = G - 46 + j * 20; R(x, 352, Y + 8, 112, 4, '#4a4648'); R(x, 352, Y + 8, 112, 1, '#7d7779'); for (let i = 0; i < 6; i++) { const X = 355 + i * 18; R(x, X, Y, 5, 9, '#2f3236'); R(x, X + 10, Y, 5, 9, '#2f3236'); R(x, X, Y, 5, 2, '#5b6067'); R(x, X + 10, Y, 5, 2, '#5b6067'); R(x, X + 5, Y + 3, 5, 3, '#a8a2a0'); } }
  for (const X of [350, 462]) { R(x, X, G - 44, 4, 42, '#4a4648'); R(x, X - 3, G - 3, 10, 3, '#2f3236'); }
  // bench, kettlebells, mats, ball
  R(x, 66, G - 24, 64, 7, '#7a2f25'); R(x, 66, G - 24, 64, 4, '#c0503d'); R(x, 66, G - 24, 64, 1, '#e07f68'); for (const X of [72, 118]) { R(x, X, G - 17, 4, 14, '#4a4648'); R(x, X - 4, G - 4, 12, 3, '#2f3236'); }
  for (const [X, k] of [[150, '#3f6f86'], [170, '#4a4c48']] as const) { R(x, X + 3, G - 20, 8, 2, '#2f3236'); R(x, X + 2, G - 19, 2, 6, '#2f3236'); R(x, X + 10, G - 19, 2, 6, '#2f3236'); R(x, X, G - 14, 14, 11, k); R(x, X + 1, G - 14, 12, 2, '#8a97a0'); }
  for (const [X, a, b] of [[480, '#7f9a80', '#a3bba3'], [492, '#c26b4e', '#e08f72'], [504, '#d9a441', '#f4cd78']] as const) { R(x, X, G - 58, 10, 55, '#4a3a34'); R(x, X + 1, G - 57, 8, 53, a); R(x, X + 2, G - 57, 2, 53, b); }
  for (let y = -12; y <= 12; y++) { const w = Math.sqrt(146 - y * y); R(x, 28 - w, G - 15 + y, w * 2, 1, y > 6 ? '#b0456a' : '#d9608f'); if (y < -3) R(x, 25 - w * 0.4, G - 15 + y, w * 0.5, 1, '#f08fb0'); }
  for (const X of [96, 258, 420]) lampAt(x, X, TOP, '#3f6f6a', 12);
  return { ...park, indoor: true, under: '#8f5a3a', strips: [{ c, y: -17 - G, k: 1, x: 260 }], front: [], skyAt: (H) => { const [q, z] = cv(4, H); R(z, 0, 0, 4, H, '#7d4f36'); return q; }, floor: boards(['#d39a6a', '#c98d5e', '#dca878', '#c48656'], '#9c6542', '#ebbd90') };
}

function* street(park: Park): Generator<void, Place> {
  const strips: Strip[] = [park.strips[0], park.strips[1], { ...park.strips[2], k: 0.14 }];
  { // trees at the end of the side streets
    const [c, x] = cv(360, 150);
    [[70, 60, 40], [190, 70, 34], [300, 56, 42]].forEach(([X, Y, r], i) => { trunk(x, X, Y + 16, 148, 8, BARK); foliage(x, canopy(X, Y, r, i + 12), ['#5f8560', '#719863', '#86a967', '#9cbb6f', '#b4cb7f', '#cbd992'], { wrap: 360, seed: 130 + i }); });
    strips.push({ c, y: -166, k: 0.4, x: 180 }); yield;
  }
  { // the shop fronts
    const W = 560, G = 330, [c, x] = cv(W, G);
    const house = (X: number, w: number, h: number, wall: string[], o: { awn: string[]; sign: string; kind: 'cafe' | 'shop' | 'books' }) => {
      const Y = G - h; R(x, X, Y, w, h, '#6f3f33'); R(x, X + 1, Y, w - 2, h, wall[0]); R(x, X + w - 14, Y, 13, h, wall[1]);
      for (let i = 0; i < (w * h) / 130; i++) { const a = X + 4 + hash(i, X, 9) * (w - 16), b = Y + 12 + hash(i, X, 10) * (h - 90); R(x, a, b, 7, 1, wall[1]); R(x, a, b + 4, 5, 1, wall[2]); }
      R(x, X - 3, Y - 4, w + 6, 7, '#7a533f'); R(x, X - 3, Y - 4, w + 6, 4, '#f0d3a6'); R(x, X - 3, Y - 4, w + 6, 1, '#fff0cf');
      // upstairs: shuttered windows with flower boxes
      const n = Math.max(1, Math.floor((w - 16) / 52)), sp = (w - 16) / n;
      for (let f = 0; f * 74 < h - 150; f++) for (let i = 0; i < n; i++) {
        const a = Math.round(X + 8 + sp * i + sp / 2 - 14), b = Y + 18 + f * 74;
        R(x, a - 8, b - 2, 44, 42, '#7a533f'); R(x, a - 7, b - 1, 7, 40, '#4f8278'); R(x, a + 28, b - 1, 7, 40, '#4f8278'); for (let j = 1; j < 38; j += 3) { R(x, a - 7, b + j, 7, 1, '#6fa398'); R(x, a + 28, b + j, 7, 1, '#6fa398'); }
        R(x, a, b - 1, 28, 40, '#fbf1dc'); R(x, a + 2, b + 1, 24, 36, '#7fa0a6'); R(x, a + 2, b + 1, 24, 14, '#a6c4c4'); R(x, a + 13, b, 2, 38, '#fbf1dc'); R(x, a + 2, b + 15, 24, 2, '#fbf1dc'); R(x, a + 4, b + 3, 3, 9, '#dcecea');
        R(x, a - 6, b + 42, 40, 8, '#6f3f33'); R(x, a - 5, b + 43, 38, 6, '#b5653f'); R(x, a - 5, b + 43, 38, 1, '#dd946d');
        const fb = [[a, b + 39, 6], [a + 9, b + 37, 7], [a + 19, b + 39, 6], [a + 28, b + 38, 6]] as [number, number, number][]; foliage(x, fb, LEAF, { seed: X + i + f * 9 }); sprinkle(x, fb, 3, X + i * 3 + f, i % 2 ? 'pink' : 'coral');
      }
      // ground floor
      const gY = G - 92; R(x, X + 1, gY - 22, w - 2, 12, '#6f3f33'); R(x, X + 3, gY - 21, w - 6, 10, o.sign); R(x, X + 3, gY - 21, w - 6, 2, '#fff0cf');
      for (let i = 0; i < w - 40; i += 6) R(x, X + 20 + i, gY - 17, hash(i, X) > 0.3 ? 4 : 0, 3, '#fff6e2');
      const gw = w - 52; R(x, X + 8, gY + 10, gw, 72, '#5a3a30'); R(x, X + 10, gY + 12, gw - 4, 60, '#f7d79a'); R(x, X + 10, gY + 12, gw - 4, 20, '#e8b878');
      if (o.kind === 'cafe') { for (let i = 0; i < gw - 16; i += 18) { R(x, X + 14 + i, gY + 40, 13, 2, '#80502f'); R(x, X + 16 + i, gY + 33, 4, 7, ['#c26b4e', '#7f9a80', '#f6f0e2'][(i / 18) % 3 | 0]); R(x, X + 22 + i, gY + 35, 4, 5, '#f6f0e2'); } R(x, X + 10, gY + 58, gw - 4, 14, '#9a6240'); R(x, X + 10, gY + 58, gw - 4, 2, '#c08a5c'); R(x, X + 26, gY + 46, 12, 12, '#8a8078'); R(x, X + 28, gY + 48, 8, 4, '#d8d0c4'); }
      if (o.kind === 'shop') { const g3 = Math.floor((gw - 8) / 20); for (let i = 0; i < g3; i++) garment(x, X + 15 + i * 20, gY + 22, (['tee', 'leg', 'bra', 'dress'] as const)[i % 4], ['#c26b4e', '#4a4c48', '#7f9a80', '#d98aa0'][i % 4], ['#a5523c', '#393b3a', '#64806c', '#b8687e'][i % 4], '#f7e6cf'); R(x, X + 12, gY + 17, gw - 8, 1, '#8a8078'); }
      if (o.kind === 'books') for (let j = 0; j < 3; j++) { for (let i = 0; i < gw - 12; i += 5) R(x, X + 14 + i, gY + 18 + j * 18 + hash(i, j) * 4, 4, 13 - hash(i, j) * 4, ['#c26b4e', '#4f7088', '#d9a441', '#7f9a80', '#8f5f86'][Math.floor(hash(i, j, 4) * 5)]); R(x, X + 12, gY + 31 + j * 18, gw - 8, 2, '#80502f'); }
      for (let y = 0; y < 58; y++) { const a = X + 12 + (58 - y) * 0.5; R(x, a, gY + 13 + y, 5, 1, 'rgba(255,255,255,.3)'); } R(x, X + 10 + gw / 2, gY + 12, 2, 60, '#5a3a30'); R(x, X + 8, gY + 72, gw, 18, '#80502f'); R(x, X + 10, gY + 75, gw - 4, 11, '#9a6240'); R(x, X + 10, gY + 75, gw - 4, 1, '#c08a5c');
      const dx = X + w - 38; R(x, dx, gY + 10, 30, 82, '#5a3a30'); R(x, dx + 2, gY + 12, 26, 80, '#3f6b57'); R(x, dx + 5, gY + 16, 20, 40, '#a6c4c4'); R(x, dx + 5, gY + 16, 20, 12, '#cfe3e0'); R(x, dx + 5, gY + 62, 20, 24, '#345a49'); R(x, dx + 23, gY + 58, 2, 5, '#f2c14e');
      // striped awning with a scalloped edge
      for (let j = 0; j < 22; j++) for (let i = -4; i < w + 4; i++) { const s = Math.floor((i + 4) / 9) % 2; const drop = j > 15 ? ((i + 4) % 9 < 1 || (i + 4) % 9 > 7 ? 18 : 22) : 22; if (j >= drop) continue; R(x, X + i, gY - 10 + j, 1, 1, j > 15 ? (s ? o.awn[1] : o.awn[2]) : j < 2 ? '#fff6e2' : s ? o.awn[0] : '#fbf1dc'); }
      R(x, X - 4, gY + 12, w + 8, 2, 'rgba(70,30,20,.35)');
    };
    house(6, 178, 236, ['#e0946a', '#c97a55', '#efad84'], { awn: ['#c0503d', '#9c3c2d', '#e0c9a6'], sign: '#80502f', kind: 'cafe' }); yield;
    house(232, 146, 284, ['#f0cf98', '#dcb378', '#fbe3b8'], { awn: ['#3f8278', '#2f6259', '#e0c9a6'], sign: '#2f5a52', kind: 'shop' }); yield;
    house(396, 120, 214, ['#d9a08c', '#bf8270', '#eab9a6'], { awn: ['#d9a441', '#b07f28', '#e0c9a6'], sign: '#8a3f30', kind: 'books' });
    strips.push({ c, y: -16 - G, k: 0.74, x: 208 }); yield;
  }
  { // close to her: café table, street tree, auto-rickshaw, scooter
    const W = 700, G = 240, [c, x] = cv(W, G);
    const tr = canopy(330, 66, 56, 9); trunk(x, 330, 96, G - 6, 11, BARK); foliage(x, tr, LEAF, { seed: 55, leaf: 6 }); sprinkle(x, tr.slice(1), 10, 57, 'gold'); R(x, 312, G - 8, 36, 8, '#6f3f33'); R(x, 313, G - 7, 34, 6, '#b5653f'); R(x, 313, G - 7, 34, 2, '#dd946d');
    const chair = (X: number, s: number) => { R(x, X, G - 46, 3, 46, '#80502f'); R(x, X + s * 2 - (s < 0 ? 14 : 0), G - 24, 17, 4, '#80502f'); R(x, X + s * 2 - (s < 0 ? 14 : 0), G - 24, 17, 2, '#c08a5c'); R(x, X + s * 15, G - 21, 3, 21, '#80502f'); for (const j of [42, 36, 30]) R(x, X - 1, G - j, 5, 3, '#c08a5c'); };
    chair(112, 1); chair(184, -1); R(x, 132, G - 36, 36, 5, '#5f3826'); R(x, 132, G - 36, 36, 3, '#c98f5e'); R(x, 149, G - 31, 3, 29, '#80502f'); R(x, 142, G - 3, 17, 3, '#5f3826'); R(x, 138, G - 43, 7, 7, '#fbf1dc'); R(x, 145, G - 41, 2, 3, '#fbf1dc'); R(x, 157, G - 45, 5, 9, '#7fb0a0'); sprinkle(x, [[159, G - 49, 5]], 2, 8, 'pink');
    { // auto-rickshaw
      const X = 470, Y = G - 72; R(x, X + 8, Y, 66, 24, '#3a2f20'); R(x, X + 9, Y + 1, 64, 22, '#f0b92e'); R(x, X + 9, Y + 1, 64, 4, '#ffdc72'); R(x, X + 4, Y + 22, 6, 28, '#2d5a43'); R(x, X + 14, Y + 22, 24, 22, '#4b5a58'); R(x, X + 44, Y + 22, 24, 22, '#4b5a58'); R(x, X + 16, Y + 24, 9, 10, '#a6c4c4'); R(x, X + 38, Y + 20, 5, 30, '#2d5a43'); R(x, X + 68, Y + 20, 6, 30, '#2d5a43');
      R(x, X + 2, Y + 43, 76, 20, '#1f4030'); R(x, X + 3, Y + 44, 74, 17, '#3f8a5e'); R(x, X + 3, Y + 44, 74, 3, '#6fb88a'); R(x, X + 46, Y + 46, 20, 12, '#2d6b48'); R(x, X + 1, Y + 50, 5, 5, '#fff3c4'); R(x, X + 74, Y + 50, 4, 5, '#c0503d');
      for (const w of [16, 62]) for (let y = -9; y <= 9; y++) { const q = Math.sqrt(84 - y * y); R(x, X + w - q, G - 10 + y, q * 2, 1, Math.abs(y) < 4 && q > 6 ? '#3a3436' : '#2a2628'); if (Math.abs(y) < 4) R(x, X + w - 3, G - 10 + y, 6, 1, '#b8b0a8'); }
    }
    { // scooter
      const X = 600; for (const w of [10, 50]) for (let y = -8; y <= 8; y++) { const q = Math.sqrt(66 - y * y); R(x, X + w - q, G - 9 + y, q * 2, 1, '#2a2628'); if (Math.abs(y) < 4) R(x, X + w - 3, G - 9 + y, 6, 1, '#b8b0a8'); }
      R(x, X + 12, G - 18, 34, 5, '#8fb09a'); R(x, X + 34, G - 32, 24, 17, '#4f7462'); R(x, X + 35, G - 31, 22, 14, '#8fb09a'); R(x, X + 35, G - 31, 22, 3, '#c3d9c9'); R(x, X + 30, G - 37, 26, 6, '#5a3a30'); R(x, X + 30, G - 37, 26, 2, '#8a5f47'); R(x, X + 8, G - 44, 5, 34, '#8fb09a'); R(x, X + 5, G - 34, 8, 18, '#a9c8b4'); R(x, X + 4, G - 48, 14, 4, '#453a3d'); R(x, X + 3, G - 44, 5, 5, '#fff3c4');
    }
    strips.push({ c, y: -13 - G, k: 1, x: 250 }); yield;
  }
  const S = { a: u32('#c9bcae'), b: u32('#bfb1a3'), c: u32('#d4c8ba'), h: u32('#e3d8ca'), g: u32('#93857a'), k1: u32('#e0d4c4'), k2: u32('#a3968a'), k3: u32('#6f6560'), r: u32('#5d5a5f'), r2: u32('#555258'), w: u32('#efe4d0'), s: u32('#b3a497') };
  const row = (k: number) => Math.floor(8.4 / k);
  const floor = groundOf((wx, v, k) => {
    if (v < 24) {
      const r = row(k), o = (r & 1) * 18, f = mod(wx + o, 36); if (row(k + 0.02) !== r || f < 1 / k) return S.g; if (row(k - 0.02) !== r) return S.h;
      const q = hash(Math.floor((wx + o) / 36), r, 71), sh = hash(Math.floor(wx / 11), Math.floor(v / 4), 72); return sh > 0.86 ? S.s : q > 0.66 ? S.a : q > 0.3 ? S.b : S.c;
    }
    if (v < 33) return mod(wx, 60) < 1 ? S.k3 : v < 28 ? S.k1 : v < 31 ? S.k2 : S.k3;
    if (v > 74 && v < 80 && mod(wx, 64) < 36) return S.w;
    return hash(Math.floor(wx), v, 73) > 0.8 ? S.r2 : S.r;
  }, 400);
  return { ...park, under: '#5d5a5f', strips, front: [], floor };
}

const DUSK = ['#7a4a52', '#94564c', '#b5653f', '#d07a44', '#e6974f', '#f2b866'];
function* track(park: Park): Generator<void, Place> {
  const strips: Strip[] = [];
  { // low sun with bands of cloud
    const [c, x] = cv(900, 190);
    for (let y = -46; y <= 46; y++) { const w = Math.sqrt(46 * 46 - y * y); R(x, 450 - w, 120 + y, w * 2, 1, y < -20 ? '#ffd27a' : y < 8 ? '#ffc25c' : '#ffab4e'); if (y < 30) R(x, 450 - w * 0.72, 120 + y, w * 1.44, 1, y < 0 ? '#ffe6a0' : '#ffd27a'); }
    for (let i = 0; i < 46; i++) { const X = hash(i, 1, 51) * 900, Y = 6 + hash(i, 2, 51) * 150, w = 26 + hash(i, 3, 51) * 90, n = 2 + Math.floor(hash(i, 4, 51) * 4); for (let j = 0; j < n; j++) R(x, X + hash(i, j, 52) * 24, Y + j * 2, w - Math.abs(j - n / 2) * 16, 2, Y < 60 ? ['#b98aa8', '#a6779c'][j % 2] : Y < 110 ? ['#f0a58c', '#e08f7e'][j % 2] : ['#ffcf90', '#f7b578'][j % 2]); }
    strips.push({ c, y: -196, k: 0.02, x: 450 }); yield;
  }
  { // palms and distant trees against the light
    const [c, x] = cv(520, 150);
    foliage(x, Array.from({ length: 26 }, (_, i) => [i * 20 + hash(i, 1) * 8, 128 - hash(i, 2) * 10, 13 + hash(i, 3) * 11] as [number, number, number]), ['#8f5a66', '#a5676a', '#bb766a', '#cf8a6c', '#df9f72', '#ecb57c'], { wrap: 520, seed: 14, edge: false });
    for (const [X, h] of [[70, 108], [104, 84], [300, 116], [430, 92]]) {
      for (let y = 0; y < h; y++) R(x, X + Math.sin(y * 0.03) * 5, 148 - y, 3, 1, y % 5 ? '#6f4450' : '#5c3845');
      const tx = X + Math.sin(h * 0.03) * 5 + 1, ty = 148 - h; for (let a = 0; a < 9; a++) { const an = (a / 9) * Math.PI * 2; for (let s = 0; s < 26; s++) { const px = tx + Math.cos(an) * s, py = ty + Math.sin(an) * s * 0.5 + (s * s) / 44; R(x, px, py, 2, 2, s % 3 ? '#6f4450' : '#8f5a5c'); if (s > 4) R(x, px, py + 2, 1, 3, '#5c3845'); } }
    }
    strips.push({ c, y: -166, k: 0.22, x: 190 }); yield;
  }
  { // lawn, warm trees, white rail, the crowd
    const W = 420, G = 190, [c, x] = cv(W, G);
    R(x, 0, G - 38, W, 38, '#a3a052'); for (let i = 0; i < 300; i++) R(x, hash(i, 1, 7) * W, G - 36 + hash(i, 2, 7) * 34, 2 + hash(i, 3, 7) * 5, 1, hash(i, 4, 7) > 0.5 ? '#8a8c46' : '#c2b660'); R(x, 0, G - 39, W, 2, '#d0bf6c');
    [[96, 78, 46], [330, 72, 50]].forEach(([X, Y, r], i) => { trunk(x, X, Y + 28, G - 26, 12, ['#4a2f33', '#6a4038', '#8a5640', '#ad714c']); const b = canopy(X, Y, r, i + 7); foliage(x, b, DUSK, { wrap: W, seed: 140 + i, leaf: 6 }); });
    foliage(x, Array.from({ length: 12 }, (_, i) => [10 + i * 36, G - 34 + hash(i, 8) * 4, 11 + hash(i, 9) * 5] as [number, number, number]), DUSK, { wrap: W, seed: 150 });
    const fan = (X: number, Y: number, top: string, hair: string, up: number) => { R(x, X, Y, 8, 9, '#7a4a36'); R(x, X + 1, Y + 2, 6, 6, '#b8744c'); R(x, X, Y - 1, 8, 4, hair); R(x, X - 1, Y + 9, 10, 13, top); R(x, X, Y + 22, 3, 12, '#4a3a44'); R(x, X + 5, Y + 22, 3, 12, '#4a3a44'); if (up & 1) R(x, X - 4, Y - 3, 3, 14, '#b8744c'); else R(x, X - 3, Y + 10, 3, 11, '#b8744c'); if (up & 2) R(x, X + 9, Y - 3, 3, 14, '#b8744c'); else R(x, X + 9, Y + 10, 3, 11, '#b8744c'); };
    ([[160, '#e6c9aa', 3], [178, '#c0503d', 1], [198, '#4f7088', 3], [216, '#d9a441', 2], [240, '#8f5f86', 3], [262, '#7f9a80', 1], [20, '#d98aa0', 3], [44, '#4f7088', 2]] as [number, string, number][]).forEach(([X, t, u], i) => fan(X, G - 52 + (i % 2) * 3, t, i % 3 ? '#3a2629' : '#5a3a2c', u));
    for (let i = 0; i < W; i += 14) { R(x, i, G - 24, 3, 22, '#8f8390'); R(x, i, G - 24, 1, 22, '#efe2da'); } for (const j of [24, 13]) { R(x, 0, G - j, W, 3, '#8f8390'); R(x, 0, G - j, W, 2, '#f4e8df'); }
    for (let i = 0; i < W; i += 42) for (let j = 0; j < 9; j++) R(x, i + j + 2, G - 21 + j, 18 - j * 2, 1, ['#c0503d', '#f2c14e', '#4f8278'][(i / 42) % 3]);
    strips.push({ c, y: -16 - G, k: 0.68, x: 214 }); yield;
  }
  const T = { a: u32('#c9593c'), b: u32('#c05236'), c: u32('#d36648'), w: u32('#f9e2cf'), w2: u32('#e8bfa4'), g: u32('#8a8c46'), g2: u32('#a3a052'), e: u32('#8f3d2a') };
  const floor = groundOf((wx, v, k) => {
    if (v < -14) return T.w; if (v > 118) return hash(Math.floor(wx / 2), v, 81) > 0.7 ? T.g2 : T.g; if (v > 114) return T.e;
    for (const l of [10, 50, 110]) { const w = 1 + k * 0.7; if (v >= l && v < l + w) return T.w; if (v >= l + w && v < l + w + 1) return T.w2; }
    const n = hash(Math.floor(wx), v, 82), b = hash(Math.floor(wx / 14), Math.floor(v / 2), 83); return n > 0.9 ? T.c : n < 0.1 ? T.b : b > 0.62 ? T.b : T.a;
  }, 400);
  return { ...park, under: '#8a8c46', strips, front: [], floor, skyAt: skyOf(['#75689c', '#8d76a8', '#ad84ac', '#cf93a3', '#eda58f', '#f9ba86', '#ffd08a', '#ffdf9e'], 27, 50) };
}

let park0: Park | undefined;
const BUILD: Record<PlaceId, (p: Park) => Generator<void, Place>> = { park: function* (p) { return { ...p, under: '#36584f' }; }, trial, gym, street, track };
const jobs = new Map<PlaceId, ReturnType<typeof slowly<Place>>>();
const job = (id: PlaceId) => { if (!jobs.has(id)) jobs.set(id, slowly(BUILD[id](park0 ??= buildPark()))); return jobs.get(id)!; };
export const place = (id: PlaceId): Place => job(id).now();
export const placeCalmly = (id: PlaceId) => job(id).calmly();

// ---------------- things she can hold up or stand next to ----------------
export type ThingId = 'tag' | 'bra' | 'leggings' | 'coord' | 'gift';
const things = new Map<ThingId, C2>();
export function thing(id: ThingId): C2 {
  if (things.has(id)) return things.get(id)!;
  const [c, x] = cv(44, 92);
  R(x, 21, 8, 3, 80, '#80502f'); R(x, 21, 8, 1, 80, '#c08a5c'); R(x, 10, 87, 25, 4, '#5f3826'); R(x, 10, 87, 25, 2, '#b07a50'); R(x, 6, 10, 33, 3, '#80502f'); R(x, 6, 10, 33, 1, '#c08a5c');
  const bra = (Y: number) => { R(x, 11, Y, 4, 10, '#3f5549'); R(x, 30, Y, 4, 10, '#3f5549'); R(x, 12, Y, 2, 11, '#7f9a80'); R(x, 31, Y, 2, 11, '#7f9a80'); R(x, 8, Y + 9, 29, 15, '#3f5549'); R(x, 9, Y + 9, 27, 13, '#7f9a80'); R(x, 10, Y + 10, 9, 2, '#a9c0a9'); R(x, 9, Y + 18, 27, 3, '#64806c'); R(x, 17, Y + 7, 11, 4, '#3f5549'); };
  const legs = (Y: number, h: number) => { R(x, 8, Y, 29, h, '#25282a'); R(x, 9, Y + 1, 27, 7, '#5b5e59'); R(x, 9, Y + 8, 12, h - 9, '#4a4c48'); R(x, 24, Y + 8, 12, h - 9, '#4a4c48'); x.clearRect(22, Y + 14, 1, h); R(x, 11, Y + 10, 2, h - 16, '#6a6d67'); R(x, 33, Y + 8, 3, h - 9, '#393b3a'); };
  if (id === 'tag') { R(x, 22, 13, 1, 8, '#b98a62'); for (let j = 0; j < 42; j++) { const w = j < 10 ? 12 + j * 2 : 32; R(x, 22 - w / 2 - 1, 20 + j, w + 2, 1, '#80502f'); R(x, 22 - w / 2, 20 + j, w, 1, j === 1 ? '#fff6e2' : '#f7e0b5'); } R(x, 6, 61, 33, 1, '#80502f'); R(x, 20, 24, 5, 5, '#80502f'); for (const j of [0, 6]) R(x, 15, 38 + j, 15, 2, '#b0492a'); R(x, 17, 38, 2, 18, '#b0492a'); R(x, 19, 47, 8, 2, '#b0492a'); for (let i = 0; i < 8; i++) R(x, 19 + i, 49 + i, 3, 1, '#b0492a'); }
  if (id === 'bra') bra(14);
  if (id === 'leggings') legs(14, 62);
  if (id === 'coord') { bra(13); legs(42, 42); }
  if (id === 'gift') { x.clearRect(0, 0, 44, 92); R(x, 5, 52, 35, 37, '#6e3325'); R(x, 6, 53, 33, 35, '#c26b4e'); R(x, 6, 53, 33, 9, '#d98a68'); R(x, 4, 50, 37, 11, '#6e3325'); R(x, 5, 51, 35, 9, '#dd8f72'); R(x, 19, 51, 7, 37, '#f2c14e'); R(x, 19, 51, 2, 37, '#fbe08c'); for (const s of [-1, 1]) for (let i = 0; i < 10; i++) R(x, 22 + s * (2 + i) - (s < 0 ? 1 : 0), 49 - Math.sin((i / 10) * 3.1) * 8, 2, 3, '#f2c14e'); }
  things.set(id, c); return c;
}
export function drawFlag(g: Ctx, x: number, y: number, t: number, kind: 'green' | 'red') {
  R(g, x, y - 44, 2, 54, '#80502f'); R(g, x, y - 44, 1, 54, '#c08a5c');
  const c = kind === 'green' ? ['#4f9a62', '#3b7a4c', '#7fc08c'] : ['#cf4a3c', '#a5372c', '#ea7f70'];
  for (let i = 0; i < 34; i++) { const o = Math.round(Math.sin(t / 130 - i * 0.28) * (1 + i * 0.07)), k = Math.sin(t / 130 - i * 0.28 + 1); R(g, x + 2 + i, y - 43 + o, 1, 22, k > 0.4 ? c[2] : k < -0.4 ? c[1] : c[0]); R(g, x + 2 + i, y - 22 + o, 1, 1, c[1]); }
}
