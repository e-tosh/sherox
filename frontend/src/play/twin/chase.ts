/** The same park seen from behind her, down the path. Every row of ground and every tree is placed in real depth. */
import { BARK, canopy, cv, foliage, hash, LEAF, mod, PALE, R, sprinkle, trunk, u32, type C2, type Park } from './park';

type Ctx = CanvasRenderingContext2D;
interface Thing { c: C2[]; w: number; h: number }          // c: big, middle and far versions of the same thing
const CAM = 96;                                             // camera height: the horizon sits this far above her feet
const NEAR = 120;                                           // distance from the camera to her
const GAP = 92;                                             // distance between rows of trees

const DUSK = ['#7a4a52', '#94564c', '#b5653f', '#d07a44', '#e6974f', '#f2b866'], DUSK_P = ['#b5767a', '#c98674', '#d99a74', '#e6ae7c', '#f0c088', '#f7d09a'];
const LETTERS: Record<string, string[]> = { F: ['####', '#...', '###.', '#...', '#...'], I: ['###', '.#.', '.#.', '.#.', '###'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'], S: ['.###', '#...', '.##.', '...#', '###.'], H: ['#..#', '#..#', '####', '#..#', '#..#'] };

/** theme: the morning park path, or the running track at sunset with a FINISH banner waiting at the end. */
export type Chase = (g: Ctx, W: number, H: number, feet: number, cx: number, go: number, time: number, sky: C2, her: () => void, gate?: number) => void;
export function* buildChase(park: Park, theme: 'park' | 'track' = 'park'): Generator<void, Chase> {
  const dusk = theme === 'track', near = dusk ? DUSK : LEAF, pale = dusk ? DUSK_P : PALE;
  const tree = (seed: number, tint: string): Thing => ({ w: 124, h: 178, c: [1, 0.5, 0.24].map((k, i) => {
    const [c, x] = cv(Math.round(124 * k), Math.round(178 * k)), b = canopy(62 * k, 62 * k, 50 * k, seed);
    trunk(x, 62 * k, 88 * k, 176 * k, 13 * k, i === 2 ? ['#8a7460', '#a1876d', '#b2977a', '#c2a98a'] : BARK);
    foliage(x, b, i === 2 ? pale : near, { seed: seed + 40, leaf: [6, 4, 3][i], rough: [1, 0.8, 0.5][i] });
    if (i < 2 && !dusk) sprinkle(x, b.slice(1), [14, 5][i], seed + 60, tint);
    return c;
  }) });
  const bush = (seed: number, tint: string): Thing => ({ w: 70, h: 44, c: [1, 0.5, 0.24].map((k, i) => {
    const [c, x] = cv(Math.round(70 * k), Math.round(44 * k)), b = [[16, 27, 13], [34, 20, 17], [53, 27, 13], [34, 32, 13]].map((v) => v.map((n) => n * k)) as [number, number, number][];
    foliage(x, b, i === 2 ? pale : near, { seed, leaf: [5, 4, 3][i], rough: [1, 0.7, 0.5][i] });
    if (i < 2 && !dusk) sprinkle(x, b, [6, 2][i], seed + 5, tint);
    return c;
  }) });
  const [lc, lx] = cv(20, 118);
  R(lx, 8, 16, 4, 98, '#453a3d'); R(lx, 5, 110, 10, 8, '#453a3d'); R(lx, 2, 5, 16, 17, '#453a3d'); R(lx, 4, 7, 12, 13, '#fbe6a6'); R(lx, 5, 8, 4, 10, '#fff8dc'); R(lx, 0, 3, 20, 3, '#5f5152'); R(lx, 7, 0, 6, 3, '#453a3d');
  const lamp: Thing = { w: 20, h: 118, c: [lc] };
  const banner: Thing = (() => {
    const [c, x] = cv(190, 168);
    for (const X of [4, 180]) { R(x, X, 8, 6, 160, '#6f6560'); R(x, X + 1, 8, 2, 160, '#cfc5b8'); R(x, X - 2, 2, 10, 7, '#b0492a'); }
    for (let i = 0; i < 170; i++) { const o = Math.round(Math.sin((i / 170) * Math.PI) * 6); R(x, 10 + i, 14 + o, 1, 44, '#8a5f47'); R(x, 10 + i, 15 + o, 1, 42, i % 34 > 30 ? '#efdcc0' : '#fff6e2'); }
    let cx = 30; for (const l of 'FINISH') { const p = LETTERS[l]; p.forEach((row, j) => [...row].forEach((q, i) => { if (q === '#') { const o = Math.round(Math.sin((cx - 10 + i * 5) / 170 * Math.PI) * 6); R(x, cx + i * 5, 24 + o + j * 5, 5, 5, '#b0492a'); R(x, cx + i * 5, 24 + o + j * 5, 5, 1, '#d9785a'); } })); cx += p[0].length * 5 + 5; }
    return { w: 190, h: 168, c: [c] };
  })();
  const trees: Thing[] = []; for (const [n, tint] of [[5, 'coral'], [6, 'coral'], [8, 'gold']] as const) { trees.push(tree(n, tint)); yield; }
  const bushes = [bush(71, 'coral'), bush(77, 'pink')];
  const C = { a: u32('#e2a077'), b: u32('#e8aa81'), c: u32('#da966e'), hi: u32('#f2c198'), g: u32('#bd7a5c'), far: u32('#e0a27b'), kerb: u32('#f3d5a8'), kerb2: u32('#c79a70'), edge: u32('#8a5f47'), g1: u32('#9cbb63'), g2: u32('#93b35c'), g3: u32('#b2c96c'), g4: u32('#7b9f50'), gf: u32('#b0c97a') };

  const T = { a: u32('#c9593c'), b: u32('#c05236'), c: u32('#d36648'), w: u32('#f9e2cf'), far: u32('#d0694a'), g1: u32('#a3a052'), g2: u32('#97964b'), g3: u32('#c2b660'), g4: u32('#83853f'), gf: u32('#c8a860') };
  let im: ImageData | null = null, last = '';
  function ground(g: Ctx, W: number, H: number, hz: number, cx: number, go: number) {
    const h = H - hz; if (h <= 0) return;
    const key = [W, h, cx, go].join(); if (im && key === last) { g.putImageData(im, 0, hz); return; }
    last = key; if (!im || im.width !== W || im.height !== h) im = g.createImageData(W, h);
    const d = new Uint32Array(im.data.buffer);
    for (let j = 0; j < h; j++) {
      const k = (j + 0.5) / CAM, z = NEAR / k + go, dz = NEAR / k - NEAR / (k + 1 / CAM), far = dz > 9, o = j * W;
      const tr = Math.floor(z / 26), mz = mod(z, 26), seam = mz < Math.max(1.6, dz), hot = !seam && mz > 25 - Math.max(1.8, dz), band = mod(Math.floor(z / 60), 2);
      for (let i = 0; i < W; i++) {
        const u = (i + 0.5 - cx) / k, a = Math.abs(u); let c: number;
        if (dusk) {
          if (a < 72) { const l = Math.min(Math.abs(a - 70), Math.abs(a - 24)); if (l < Math.max(1.3, 0.8 / k)) c = T.w; else if (far) c = T.far; else { const n = hash(Math.floor(u), Math.floor(z / 2), 33), q = hash(Math.floor(u / 9), Math.floor(z / 22), 34); c = n > 0.9 ? T.c : n < 0.1 || q > 0.6 ? T.b : T.a; } }
          else if (dz > 14) c = T.gf; else { const n = hash(Math.floor(u / 3), Math.floor(z / 5), 33); c = n > 0.93 ? T.g3 : n < 0.07 ? T.g4 : band ? T.g1 : T.g2; }
          d[o + i] = c; continue;
        }
        if (a < 56) {
          if (far) c = C.far;
          else {
            const bx = u + (tr & 1 ? 14 : 0) + 280, f = mod(bx, 28);
            if (seam || f < 1 / k) c = C.g; else if (hot || f < 2 / k) c = C.hi;
            else { const q = hash(Math.floor(bx / 28), tr, 21), n = hash(Math.floor(bx / 3), Math.floor(z / 4), 22); c = n > 0.975 ? C.g : q > 0.68 ? C.c : q > 0.34 ? C.a : C.b; }
          }
        } else if (a < 64) c = far ? C.kerb : mod(z, 40) < Math.max(1.6, dz) ? C.edge : a > 62.4 ? C.kerb2 : C.kerb;
        else if (a < 66 && !far) c = C.g4;
        else if (dz > 14) c = C.gf;
        else { const n = hash(Math.floor(u / 3), Math.floor(z / 5), 33); c = n > 0.93 ? C.g3 : n < 0.07 ? C.g4 : band ? C.g1 : C.g2; }
        d[o + i] = c;
      }
    }
    g.putImageData(im, 0, hz);
  }
  const put = (g: Ctx, t: Thing, u: number, z: number, hz: number, cx: number) => {
    const k = NEAR / z, c = t.c[Math.min(t.c.length - 1, k > 0.5 ? 0 : k > 0.22 ? 1 : 2)], w = Math.max(1, Math.round(t.w * k)), h = Math.max(1, Math.round(t.h * k));
    g.drawImage(c, Math.round(cx + u * k - w / 2), Math.round(hz + CAM * k - h + 2 * k), w, h);
  };
  let skyOf: C2 | null = null, paint: CanvasPattern;
  /** go: how far she has run. her(): draws her, in the right place between far and near things. */
  return function chase(g: Ctx, W: number, H: number, feet: number, cx: number, go: number, time: number, sky: C2, her: () => void, gate = -1) {
    const hz = feet - CAM;
    g.imageSmoothingEnabled = false;
    if (skyOf !== sky) { skyOf = sky; paint = g.createPattern(sky, 'repeat')!; } g.fillStyle = paint; g.fillRect(0, 0, W, H);
    const strip = (c: C2, x: number, y: number) => { for (let i = -mod(Math.round(x), c.width); i < W; i += c.width) g.drawImage(c, i, Math.round(y)); };
    if (dusk) { const [sun, palms] = park.strips; strip(sun.c, 450 - cx, hz - 158); strip(palms.c, 190 - cx, hz - 138); }
    else {
      const [cl1, cl2, hills, mids] = park.strips;
      strip(cl1.c, time * 1.1 + 80 - cx, hz - 262); strip(cl2.c, time * 1.6 + 245 - cx, hz - 150);
      strip(hills.c, 170 - cx, hz - 78); strip(mids.c, 270 - cx, hz - 106);
    }
    ground(g, W, H, hz, cx, go);
    let drawn = false, gz = gate - go + NEAR;
    const n0 = Math.floor(go / GAP);
    for (let n = n0 + 13; n >= n0 - 1; n--) {
      const z = n * GAP - go + NEAR * 0.62; if (z < 34) continue;
      if (gate > 0 && gz > 34 && z < gz) { if (gz < NEAR && !drawn) { her(); drawn = true; } put(g, banner, 0, gz, hz, cx); gz = -1; }
      if (!drawn && z < NEAR) { her(); drawn = true; }
      for (const s of [-1, 1]) {
        const q = hash(n, s, 41);
        put(g, trees[Math.floor(q * 3)], s * (232 + q * 30), z + 10, hz, cx);
        put(g, trees[Math.floor(q * 7) % 3], s * (128 + q * 16), z + 4, hz, cx);
        put(g, bushes[(n & 1) ^ (s > 0 ? 1 : 0)], s * ((dusk ? 104 : 92) + q * 8), z, hz, cx);
        if (mod(n, 2) === 0) put(g, lamp, s * (dusk ? 84 : 74), z - 6, hz, cx);
      }
    }
    if (!drawn) her();
  };
}
