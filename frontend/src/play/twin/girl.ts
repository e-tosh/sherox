/**
 * Everyone in the game. Drawn as SVG at 1 unit = 1 art pixel (feet at 0,0; 122 tall like the PDF sprite),
 * then turned into a real sprite by raster.ts. Every moving part is a jointed limb, so any pose works in any outfit.
 */
import { body, BODY_K, faceSide, head as big, onHead } from './face';
import { front } from './front';
import { mix } from './raster';

export type LookId = 'set' | 'chic' | 'casual' | 'classic' | 'man' | 'mother';
export type Hair = 'pony' | 'braid' | 'bun' | 'hijab' | 'short' | 'open' | 'bob' | 'low';
export interface Look { name: string; hair: Hair; top: Cloth; bottom: Cloth; fit: 'bra' | 'tee' | 'long'; loose: boolean; scarf?: Cloth; hem?: number }
export type Cloth = 'sage' | 'rust' | 'cream' | 'coal' | 'olive' | 'scarf' | 'blue' | 'moss';
/** Base colours sampled from the PDF sprites; each has its own shadow, light and outline. */
export const CLOTH: Record<Cloth, string> = { sage: '#7f9a80', rust: '#c26b4e', cream: '#e6c9aa', coal: '#4a4c48', olive: '#9b9770', scarf: '#b98357', blue: '#4f7088', moss: '#98a070' };
const BANDS: Record<string, [string, string, string]> = {
  '#7f9a80': ['#64806c', '#8fab8e', '#3f5549'], '#c26b4e': ['#a5523c', '#d27e5d', '#6e3325'], '#e6c9aa': ['#cdaa88', '#f2dcc0', '#86634b'],
  '#4a4c48': ['#393b3a', '#5b5e59', '#25282a'], '#9b9770': ['#7d7957', '#aeaa82', '#4f4c35'], '#b98357': ['#986742', '#cf9d70', '#5f3c27'],
  '#4f7088': ['#3d5a71', '#6586a0', '#263c4e'], '#98a070': ['#7c8558', '#abb384', '#465036'],
};
export const LOOKS: Record<LookId, Look> = {
  set: { name: 'Matching set', hair: 'pony', top: 'sage', bottom: 'sage', fit: 'bra', loose: false },
  chic: { name: 'Covered-up chic', hair: 'braid', top: 'rust', bottom: 'sage', fit: 'tee', loose: true },
  casual: { name: 'Casual athleisure', hair: 'bun', top: 'cream', bottom: 'coal', fit: 'tee', loose: false },
  classic: { name: 'Classic sport', hair: 'pony', top: 'blue', bottom: 'coal', fit: 'tee', loose: true },
  mother: { name: 'Mother', hair: 'low', top: 'cream', bottom: 'coal', fit: 'long', loose: true, hem: -34 },
  man: { name: 'Him', hair: 'short', top: 'moss', bottom: 'coal', fit: 'tee', loose: true },
};
/** Hair is her own choice, separate from the outfit. With a hijab every outfit comes full-length. */
export function dress(id: LookId, hair?: Hair): Look {
  const l = LOOKS[id], h = hair ?? l.hair;
  return h === 'hijab' ? { ...l, hair: h, fit: 'long', scarf: 'scarf' } : { ...l, hair: h, scarf: undefined };
}
export interface Pose {
  side: boolean; lean: number; dy: number; aU: number; aF: number; bU: number; bF: number; aT: number; aS: number; bT: number; bS: number;
  swing: number; blink?: boolean; smile?: boolean; open?: boolean; talk?: number; cheer?: boolean; mallet?: number;
}
export const HAIR = ['#3d2b29', '#5b453e', '#231919'];
/** Every skin colour used in the sprites, so one drawing can be re-toned (see sprites.ts). */
export const SKIN = '#cb8556', SKIN_L = '#d99a68', SKIN_D = '#a8653f', SKIN_I = '#6b3524';
const H = '#3d2b29', HL = '#5b453e', HI = '#231919';
export const ink = (c: string) => BANDS[c]?.[2] ?? (c === SKIN || c === SKIN_D ? SKIN_I : c === H ? HI : mix(c, '#26191d', 0.66));
export const shade = (c: string) => BANDS[c]?.[0] ?? (c === SKIN ? SKIN_D : mix(c, '#33283a', 0.25));
export const hi = (c: string) => BANDS[c]?.[1] ?? mix(c, '#fff1cf', 0.22);
const lite = hi;

type P = [number, number];
const D = Math.PI / 180, f = (n: number) => Math.round(n * 100) / 100;
const at = (p: P, l: number, a: number): P => [p[0] + l * Math.sin(a * D), p[1] + l * Math.cos(a * D)];
const mid = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const cap = (p: P, q: P, a: number, b: number) => {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = -(q[1] - p[1]) / d, y = (q[0] - p[0]) / d;
  return `M${f(p[0] + x * a)},${f(p[1] + y * a)}L${f(q[0] + x * b)},${f(q[1] + y * b)}A${b},${b} 0 0 0 ${f(q[0] - x * b)},${f(q[1] - y * b)}L${f(p[0] - x * a)},${f(p[1] - y * a)}A${a},${a} 0 0 0 ${f(p[0] + x * a)},${f(p[1] + y * a)}Z`;
};
const chain = (pts: [P, number][], grow = 0, ox = 0, oy = 0) => pts.slice(1).map((q, i) => { const p = pts[i]; return cap([p[0][0] + ox, p[0][1] + oy], [q[0][0] + ox, q[0][1] + oy], Math.max(0.3, p[1] + grow), Math.max(0.3, q[1] + grow)); }).join('');
const path = (d: string, fill: string, e = '') => `<path d="${d}" fill="${fill}" ${e}/>`;
const line = (d: string, c: string, w = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="butt" stroke-linejoin="round"/>`;
const px = (x: number, y: number, w: number, h: number, c: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
/** ink edge -> shadow -> base -> a lit strip: the four hard bands the PDF sprites use */
const solid = (pts: [P, number][], c: string, far = false) => {
  const b = far ? shade(c) : c;
  return path(chain(pts, 1), ink(c)) + path(chain(pts), far ? mix(b, '#33283a', 0.2) : shade(c)) + path(chain(pts, -1.1, 0.9, -0.3), b);
};
const shape = (d: string, c: string) => `<path d="${d}" fill="${c}" stroke="${ink(c)}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`;

export function girl(id: LookId, q: Pose, hair?: Hair): string {
  if (!q.side) return front(id, { up: q.dy, blink: q.blink, smile: q.smile, talk: q.talk, cheer: q.cheer, wave: q.open ? q.bF : undefined }, hair);
  const L0 = dress(id, hair), L = { ...L0, top: CLOTH[L0.top], bottom: CLOTH[L0.bottom], scarf: L0.scarf && CLOTH[L0.scarf] }, s = q.side, out: string[] = [];
  // legs first, so the lowest foot always touches the ground
  const hx = s ? 2 : 6, hipY = -53;
  const leg = (x: number, t: number, k: number) => { const h: P = [x, hipY], n = at(h, 22, t), a = at(n, 21, t + k); return { h, n, a, t: t + k }; };
  const A = leg(-hx, q.aT, q.aS), B = leg(hx, q.bT, q.bS);
  const down = -9.5 - Math.max(A.a[1], B.a[1]) + q.dy;
  const mv = (p: P): P => [p[0], p[1] + down];
  const R = (x: number, y: number): P => { const c = Math.cos(q.lean * D), n = Math.sin(q.lean * D), yy = y - hipY; return [x * c - yy * n, hipY + down + x * n + yy * c]; };
  const T = (d: string) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => { const p = R(+x, +y); return `${f(p[0])},${f(p[1])}`; });
  const sw = s ? 5.5 : 12;
  const arm = (x: number, u: number, k: number) => { const h = R(x, -86), e = at(h, 18.5, u + q.lean * 0.5), w = at(e, 16, u + k + q.lean * 0.5); return { h, e, w, a: u + k }; };
  const aa = arm(s ? 2 : -sw, q.aU, q.aF), ab = arm(s ? -2 : sw, q.bU, q.bF);
  const hc = R(s ? 2 : 0, -105), hp: P = [Math.round(hc[0] * BODY_K), Math.round((hc[1] + 13.75) * BODY_K)];   // her chin
  const flush = () => { const b = body(out.splice(done).join('')); out.push(b); done = out.length; };   // what is drawn so far is body
  let done = 0; const top = (t: string) => { if (t) { flush(); out.push(big(t, ...hp)); done = out.length; } };

  const drawLeg = (l: typeof A, far: boolean, dir: number) => {
    const h = mv(l.h), n = mv(l.n), a = mv(l.a), c = L.bottom;
    let o = '';
    o += solid([[mid(n, a, 0.75), 2.1], [a, 2.1]], SKIN, far);
    o += shoe(a, dir, s ? -l.t * 0.8 : 0, far);
    const end = mid(n, a, L.loose ? 0.9 : 0.84);
    o += L.loose
      ? solid([[h, 7], [mid(h, n, 0.55), 6.6], [n, 5.6], [mid(n, a, 0.6), 5.8], [end, 4.2]], c, far)
      : solid([[h, 6.6], [mid(h, n, 0.45), 6.3], [n, 4], [mid(n, a, 0.32), 4.3], [end, 2.7]], c, far);
    if (!far) {
      o += line(`M${f(n[0] - 2)},${f(n[1] + 1)}l3,1.4`, shade(c), 1);
      if (L.loose) o += line(`M${f(end[0] - 4)},${f(end[1])}h8`, ink(c), 1);
    }
    return o;
  };
  const drawArm = (m: typeof aa, far: boolean) => {
    let o = hand(m.e, m.w, far, !!q.open && !far);
    o += solid([[m.h, 3.1], [mid(m.h, m.e, 0.6), 2.9], [m.e, 2.4], [mid(m.e, m.w, 0.4), 2.5], [m.w, 1.8]], SKIN, far);
    if (L.fit === 'tee') o += solid([[m.h, 4.2], [mid(m.h, m.e, 0.82), 4.7]], L.top, far);
    if (L.fit === 'long') o += solid([[m.h, 4.2], [m.e, 4], [mid(m.e, m.w, 0.82), 3.4]], L.top, far);
    return o;
  };

  // ---- back to front ----
  top(hairBack(L, [0, 0], q, s));
  if (s) out.push(drawArm(aa, true));
  out.push(drawLeg(A, s, s ? 1 : -1));
  out.push(drawLeg(B, false, 1));
  // hips join the legs
  const c = L.bottom;
  if (s) out.push(path(T('M-6,-67 C-9,-60 -9,-52 -5,-48 L6,-48 C8,-54 7,-60 6,-67 Z'), c), line(T('M-6,-67 C-9,-60 -9,-54 -7,-50'), ink(c)));
  else out.push(path(T('M-9,-68 C-12,-60 -13,-54 -12.4,-49 L-1.5,-45 L1.5,-45 L12.4,-49 C13,-54 12,-60 9,-68 Z'), c), line(T('M-9.4,-68 C-12.6,-61 -13.4,-55 -13.2,-49'), ink(c)), line(T('M9.4,-68 C12.6,-61 13.4,-55 13.2,-49'), ink(c)),
    path(T('M-9,-62 C-12,-57 -12.4,-54 -12,-49 L-9.5,-48 C-10,-54 -9,-58 -7.5,-62Z'), shade(c)), line(T('M0,-60 L0,-47'), shade(c)));
  // neck + body
  const neck = s ? 'M-2,-96 L-2,-88 L4,-88 L5,-96Z' : 'M-3.6,-96 L-4,-88 L4,-88 L3.6,-96Z';
  out.push(shape(T(neck), SKIN), path(T(s ? 'M-2,-95 L5,-95 L4,-91 L-2,-92Z' : 'M-3.6,-95 L3.6,-95 L3.4,-92 L-3.4,-91Z'), SKIN_D));
  if (L.fit === 'bra') {
    const bodyD = s ? 'M-5,-90 C-8,-86 -7,-76 -6,-66 L6,-66 C7,-72 8,-80 6,-89 Z' : 'M-9,-90 C-13,-88 -12,-80 -10.5,-74 L-9.5,-66 L9.5,-66 L10.5,-74 C12,-80 13,-88 9,-90 C5,-91 -5,-91 -9,-90Z';
    out.push(shape(T(bodyD), SKIN), path(T(s ? 'M-6,-76 L-5.6,-67 L-2,-67 L-3,-76Z' : 'M-10,-74 L-9,-67 L-5.5,-67 L-7,-74Z'), SKIN_D), path(T(s ? 'M2,-73 L2,-69 L5,-69 L5,-73Z' : 'M2,-73 L3,-69 L7.5,-69 L8,-73Z'), SKIN_L));
    out.push(s
      ? shape(T('M-4,-90 L-1.5,-90 C-1,-85 3,-84 4,-90 L6,-89 C10,-84 10,-79 7,-74 L-6.6,-74 C-8,-81 -7,-86 -4,-90Z'), L.top)
      : shape(T('M-8.5,-90 L-5.5,-90 C-5.5,-83 5.5,-83 5.5,-90 L8.5,-90 C9,-85 12,-83 11,-78 L10,-73.6 L-10,-73.6 L-11,-78 C-12,-83 -9,-85 -8.5,-90Z'), L.top));
    out.push(line(T(s ? 'M-7,-76.5 L8,-76.5' : 'M-10,-76.6 L10,-76.6'), shade(L.top)), s ? path(T('M3,-84 L7,-84 L7.5,-80 L4,-80Z'), lite(L.top)) : path(T('M-8,-82 C-5,-79 -2,-79 0,-80 L0,-78 L-9,-78Z'), shade(L.top)) + path(T('M3,-83 L8,-83 L8,-81 L4,-81Z'), lite(L.top)));
    out.push(shape(T(s ? 'M-6.6,-68 L6.4,-68 L7,-63 L-7.6,-63Z' : 'M-9.6,-68.5 L9.6,-68.5 L11,-63 L-11,-63Z'), c), path(T(s ? 'M-7,-63.5 L6.6,-63.5 L7,-60 L-8,-60Z' : 'M-10.6,-63.5 L10.6,-63.5 L11.6,-60 L-11.6,-60Z'), c), line(T(s ? 'M-7.4,-63 L7,-63' : 'M-10.6,-63 L10.6,-63'), shade(c)));
  } else {
    const hem = L.fit === 'long' ? -41 : -47, sy = q.swing * 0.5;
    const bodyD = s
      ? `M-5,-91 C-10,-88 -9,-76 -9,-66 L${f(-10.5 - sy)},${hem} L${f(8.5 - sy)},${hem + 1} C9,-62 ${L.hair === 'short' ? 9 : 11},-78 7,-89 L3,-91Z`
      : `M-6,-92 C-13,-91 -15,-86 -14,-78 L-12.6,-66 L-13.6,${hem} L13.6,${hem} L12.6,-66 L14,-78 C15,-86 13,-91 6,-92 C4,-89 -4,-89 -6,-92Z`;
    out.push(shape(T(bodyD), L.top));
    out.push(path(T(s ? `M-9,-74 L${f(-10.4 - sy)},${hem} L${f(-6 - sy)},${hem} C-7,-58 -6,-68 -7,-80Z` : `M-12.6,-74 L-13.4,${hem} L-9,${hem} C-10,-58 -9,-66 -11,-80Z`), shade(L.top)));
    out.push(path(T(s ? 'M3,-82 L6,-80 L6,-70 L4,-70Z' : 'M7,-86 L10,-84 L10,-68 L8,-68Z'), lite(L.top)));
    out.push(line(T(s ? `M0,-62 L-2,-52` : `M-3,-64 L-5,-53`), shade(L.top)), line(T(s ? `M4,-58 L4,-50` : `M5,-58 L6,-50`), shade(L.top)));
    out.push(line(T(s ? `M${f(-10 - sy)},${hem - 2.5} L${f(8 - sy)},${hem - 1.5}` : `M-13,${hem - 2.5} L13,${hem - 2.5}`), shade(L.top)));
    if (L.fit === 'tee' && !s) out.push(line(T('M-5.6,-91 C-4,-87 4,-87 5.6,-91'), ink(L.top)));
  }
  if (!s) out.push(drawArm(aa, false));
  if (!s) out.push(drawArm(ab, false));
  if (L.scarf) out.push(scarfDrape(L.scarf, T, s, q));
  flush(); out.push(onHead(faceSide(q, L.hair === 'short'), ...hp)); done = out.length; top(headgear(L));
  if (L.hair === 'braid') top(braid([0, 0], q, s));
  if (s) out.push(drawArm(ab, false));
  if (q.mallet !== undefined) { // the big golden hammer, held in both hands
    const a = q.mallet, w = ab.w, e = at(w, 25, a), o = at(w, -6, a);
    out.push(path(cap(o, e, 2.6, 2.6), '#5a3420'), path(cap(o, e, 1.5, 1.5), '#b5764a'),
      `<g transform="translate(${f(e[0])} ${f(e[1])}) rotate(${f(-a)})">` + path('M-13,-7 H13 V8 H-13Z', '#6e4312') + path('M-12,-6 H12 V7 H-12Z', '#e9a82c') + path('M-12,-6 H12 V-3 H-12Z', '#fbd76a') + path('M-12,4 H12 V7 H-12Z', '#b97818') + path('M-9,-6 H-7 V7 H-9Z M7,-6 H9 V7 H7Z', '#c98a1e') + '</g>',
      hand(ab.e, ab.w, false, false));
  }
  flush();
  return out.join('');
}

function shoe(a: P, dir: number, rot: number, far: boolean) {
  const c = far ? '#cfc0ae' : '#efe4d3', i = '#4a3d3d';
  return `<g transform="translate(${f(a[0])} ${f(a[1])}) rotate(${f(Math.max(-70, Math.min(40, rot)))}) scale(${dir} 1)">`
    + `<path d="M-4,0 L3,0 L5,3 L10,5.5 L10.4,9 L-5,9 L-5,4Z" fill="${c}" stroke="${i}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`
    + path('M-5,7 H10.5 V9.4 H-5Z', far ? '#a3978c' : '#c9bba6') + path('M-4,3 L0,3 L1,7 H-5Z', far ? '#b5a798' : '#d8c9b4') + line('M2,1.5 L5,3.4 M3.4,4.5 L7,5.8', '#a08f80', 1) + '</g>';
}
function hand(e: P, w: P, far: boolean, open: boolean) {
  const a = Math.atan2(w[1] - e[1], w[0] - e[0]) / D, c = far ? SKIN_D : SKIN;
  const d = open ? 'M-1,-2.4 L2,-3.4 L2,-6 L4,-5.6 L5,-3 L9,-3.6 L9,-1 L10,0 L9,2.4 L4,3 L-1,2Z' : 'M-1,-2 L4,-2.8 L7,-1.6 L7,1.8 L3,2.6 L-1,2Z';
  return `<g transform="translate(${f(w[0])} ${f(w[1])}) rotate(${f(a)})"><path d="${d}" fill="${c}" stroke="${SKIN_I}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>${open ? line('M5,-1 H8.6 M5,1 H8.4', SKIN_D, 0.9) : ''}</g>`;
}

function hairBack(L: { hair: Look['hair']; scarf?: string }, h: P, q: Pose, s: boolean) {
  const g = (d: string) => `<g transform="translate(${h[0]} ${h[1]})">${d}</g>`;
  if (L.hair === 'pony') {
    const w = q.swing;
    if (s) return g(shape(`M-5,-13 C-14,-17 -22,${f(-13 + w * 0.4)} -25,${f(-5 + w)} C-27,${f(1 + w)} -33,${f(2 + w * 1.3)} -36,${f(1 + w * 1.6)} C-31,${f(8 + w * 1.2)} -23,${f(8 + w)} -19,${f(2 + w * 0.7)} C-16,-3 -13,-6 -7,-6Z`, H) + line(`M-9,-13 C-17,-13 -20,${f(-6 + w * 0.6)} -22,${f(w)}`, HL, 1.2) + px(-9, -14, 3, 6, '#7f9a80'));
    return g(shape(`M1,-16 C10,-20 16,-13 ${f(15 + w * 0.3)},-3 C${f(15 + w * 0.4)},4 ${f(18 + w)},7 ${f(17 + w)},13 C${f(15 + w)},17 ${f(12 + w)},19 ${f(10 + w * 0.8)},18 C7,12 9,4 9,-4Z`, H) + line(`M12,-12 C14,-4 ${f(12 + w * 0.5)},4 ${f(13 + w)},14`, HL, 1.1) + px(2, -19, 6, 3, '#7f9a80'));
  }
  if (L.hair === 'bun') return g(shape(`M${s ? -14 : -7},-15 C${s ? -16 : -9},-25 ${s ? -1 : 7},-26 ${s ? 0 : 8},-16 L4,-10 L-6,-10Z`, H) + line(s ? 'M-12,-18 C-9,-22 -5,-22 -3,-18' : 'M-5,-18 C-2,-22 3,-22 5,-17 M-2,-15 C0,-18 3,-17 3,-14', HL, 1) );
  if (L.hair === 'open') { const w = q.swing; return g(shape(`M-6,-14 C-16,-13 -18,-2 -21,${f(6 + w)} C-24,${f(12 + w)} -29,${f(15 + w * 1.4)} -32,${f(16 + w * 1.6)} C-26,${f(22 + w)} -17,${f(22 + w)} -10,18 L1,13 L2,-6Z`, H) + line(`M-11,-9 C-15,-2 -17,${f(6 + w * 0.6)} -23,${f(14 + w)} M-8,-2 C-10,6 -12,${f(12 + w * 0.5)} -16,${f(18 + w)}`, HL, 1.2)); }
  if (L.hair === 'bob' || L.hair === 'low') return g(shape(`M-6,-15 C-15,-13 -16,-2 -15,${f(6 + q.swing * 0.3)} C-14,10 -11,12 -8,11 L1,9 L2,-6Z`, H) + line('M-11,-8 C-13,-2 -13,4 -11,9', HL, 1.2) + (L.hair === 'low' ? shape('M-17,4 C-20,7 -18,13 -13,13 C-9,13 -8,8 -10,5Z', H) : ''));
  if (L.hair === 'braid') return g(shape(s ? 'M-13,-6 C-15,4 -12,12 -7,13 L2,12 L2,-6Z' : 'M-12.5,-5 C-14,4 -13,11 -9,13 L9,13 C13,11 14,4 12.5,-5Z', H));
  return '';
}
function braid(h: P, q: Pose, s: boolean) {
  let o = '';
  const x = s ? -9 : -10;
  for (let i = 0; i < 5; i++) {
    const y = 8 + i * 5 - (s ? i * i * 0.35 : 0), sx = x + (s ? -i * 3.1 - Math.abs(q.swing) * i * 0.1 : q.swing * i * 0.12 + 0.3 * i), w = 3.6 - i * 0.25;
    o += `<ellipse cx="${f(sx)}" cy="${f(y)}" rx="${f(w)}" ry="3.4" fill="${H}" stroke="${HI}" stroke-width="2" paint-order="stroke"/>` + line(`M${f(sx - w + 1)},${f(y - 1.5)} L${f(sx)},${f(y + 1)} L${f(sx + w - 1)},${f(y - 1.5)}`, HL, 1);
    if (i === 4) o += `<ellipse cx="${f(sx + (s ? -2.5 : 0))}" cy="${f(y + (s ? 2 : 5.5))}" rx="2" ry="3" fill="${H}" stroke="${HI}" stroke-width="1.6" paint-order="stroke"/>` + px(Math.round(sx) - 2, Math.round(y) + 2, 4, 2, '#c8694a');
  }
  return `<g transform="translate(${h[0]} ${h[1]})">${o}</g>`;
}
function scarfDrape(c: string, T: (d: string) => string, s: boolean, q: Pose) {
  return s
    ? shape(T('M-8,-97 C-11,-90 -9,-85 -2,-83 C6,-82 10,-86 8,-94Z'), c) + shape(T(`M-6,-89 C-13,-88 -19,${f(-84 + q.swing)} -25,${f(-80 + q.swing * 1.4)} L-21,${f(-75 + q.swing)} C-15,-79 -9,-82 -4,-83Z`), c) + line(T('M-7,-91 C-2,-87 4,-87 8,-91'), shade(c), 1.1)
    : shape(T('M3,-86 L10,-85 L10,-64 L4,-65Z'), c) + line(T('M7,-82 L7,-66'), shade(c)) + shape(T('M-9,-97 C-14,-90 -13,-84 -4,-81 C4,-79 13,-83 13,-89 C12,-94 10,-96 9,-97Z'), c) + line(T('M-11,-90 C-5,-84 5,-84 11,-91'), shade(c), 1.2) + line(T('M-8,-85 C-3,-82 4,-82 9,-85'), shade(c), 1);
}

/** Hair or scarf over the side of the face. */
function headgear(L: { hair: Look['hair']; scarf?: string }) {
  if (L.hair === 'hijab') {
    const c = L.scarf!;
    return path('M-4,-6 C-1,-12 8,-11 10,-6 L10.4,-8 C9,-14 -2,-15 -6,-8Z', '#fbf1e2')
      + `<path fill-rule="evenodd" d="M-12,-4 C-12,-19 10,-20 11.4,-7 L10,-6.4 C8,-11.4 -1,-12 -4,-6 C-6,0 -4,7 2,9.4 L8,10 L8,15 L-8,14 C-12,9 -12,2 -12,-4Z" fill="${c}" stroke="${ink(c)}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`
      + line('M-9,-9 C-5,-15 4,-16 9,-12', lite(c), 1.3) + line('M-9,2 C-9,7 -6,11 -2,12.6', shade(c), 1.6);
  }
  const ear = L.hair === 'open' || L.hair === 'bob' || L.hair === 'low' ? '' : shape('M-6.6,-1 C-8.4,-1 -8.4,4 -6,4.4 L-4.6,3 V-0.6Z', SKIN);
  if (L.hair === 'short') return ear + shape('M-10,1 C-13,-8 -9,-17 2,-17 C9,-17.6 13,-13 11,-8 C9,-9.6 4,-10 0,-9.6 L-3,-7 L-4.4,-1 L-6.4,-1.6 L-7.4,2Z', H) + line('M-7,-11 C-3,-15 4,-15 9,-13 M-8,-6 C-7,-9 -5,-10 -2,-11', HL, 1.3);
  return ear + shape('M-10,3 C-14,-8 -8,-17 2,-17 C9,-17 13,-12 11,-7 C9,-10 6,-11 3,-10.6 C0,-8 -3,-6 -5,-2 L-6.6,1.6Z', H) + line('M-7,-9 C-4,-14 3,-15 8,-12', HL, 1.4) + line('M-9,-3 C-8,-7 -6,-9 -3,-10', HL, 1);
}

// ---------------- moves ----------------
const base: Pose = { side: false, lean: 0, dy: 0, aU: -9, aF: 5, bU: 9, bF: -5, aT: -2, aS: 1, bT: 2, bS: -1, swing: 0 };
export const CLIPS: Record<'idle' | 'wave' | 'run' | 'jump' | 'cheer' | 'smash', { ms: number; frames: Pose[] }> = {
  idle: { ms: 190, frames: Array.from({ length: 12 }, (_, i) => ({ ...base, dy: i > 2 && i < 9 ? -1 : 0, blink: i === 10 })) },
  wave: { ms: 120, frames: [8, 14, 24, 30, 24, 14].map((bF, i) => ({ ...base, dy: i > 2 ? -1 : 0, bF, smile: true, open: true })) },
  run: { ms: 78, frames: Array.from({ length: 8 }, (_, i) => {
    const p = (i / 8) * Math.PI * 2, s = Math.sin(p), c = Math.cos(p);
    const thigh = (x: number) => x * 40 + 8, shin = (k: number) => -14 - Math.max(0, k) * 88;
    return { ...base, side: true, lean: 9, dy: -Math.abs(c) * 5, bT: thigh(s), bS: shin(c), aT: thigh(-s), aS: shin(-c), bU: -s * 44 - 6, bF: 84, aU: s * 44 - 6, aF: 84, swing: Math.sin(p * 2) * 3, smile: true };
  }) },
  cheer: { ms: 170, frames: [10, 22, 30, 22].map((bF, i) => ({ ...base, dy: i % 2 ? -3 : 0, bF, smile: true, open: true, cheer: true })) },
  smash: { ms: 90, frames: [
    { ...base, side: true, lean: -6, bT: 14, bS: -20, aT: -16, aS: -14, bU: 150, bF: 24, aU: 144, aF: 30, swing: 3, mallet: 214 },
    { ...base, side: true, lean: 6, bT: 30, bS: -34, aT: -20, aS: -18, bU: 128, bF: 14, aU: 122, aF: 20, swing: 5, mallet: 140, smile: true },
    { ...base, side: true, lean: 16, bT: 36, bS: -40, aT: -26, aS: -12, bU: 76, bF: 10, aU: 70, aF: 16, swing: 7, mallet: 78, smile: true },
  ] },
  jump: { ms: 100, frames: [{ ...base, side: true, lean: 5, bT: 62, bS: -88, aT: -18, aS: -38, bU: -38, bF: 70, aU: 150, aF: 14, swing: 6, smile: true }] },
};
