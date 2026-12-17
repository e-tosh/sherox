/** The camera. Two canvases: the painted place behind (small, enlarged softly) and, sharp in front of it, the people. */
import { buildChase, type Chase } from './chase';
import { slowly } from './park';
import { drawFlag, place, placeCalmly, thing, type Place, type PlaceId, type ThingId } from './places';
import { pose, type Clip, type Who } from './sprites';

export interface Actor extends Who {
  x: number; clip: Clip;
  flip?: boolean; dim?: boolean; hop?: number; high?: number; flag?: 'green' | 'red';
  tx?: number; arrive?: () => void; once?: number; after?: () => void;   // walking to a spot / playing a move once
}
export type Shot = 'front' | 'side' | 'chase';
const stage = document.getElementById('stage') as HTMLCanvasElement, g = stage.getContext('2d', { alpha: false, willReadFrequently: true })!;   // a tiny canvas with a hand-painted floor: much faster kept in memory than on the graphics chip
const cast = document.getElementById('cast') as HTMLCanvasElement, d = cast.getContext('2d')!;
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wide = () => innerWidth > innerHeight * 1.15;

/** What the story tells the camera. near: 0 = whole person, 1 = face to face. shift: what the camera looks at. */
export const cam = {
  shot: 'front' as Shot, at: 'park' as PlaceId, actors: [] as Actor[], speaker: -1, talking: false,
  near: 0, shift: 0, run: 0, blocks: false, thing: null as ThingId | null, glitch: false, confetti: false, gate: -1,
  floor: 0,       // css px: her feet must stay above this line (the finish, where a sheet of paper lies below her)
  clear: 0,       // css px: her head must stay below this line
};
export const out = { px: 1, mid: 0, feet: 0, travelled: 0, caught: 0 };   // where she is now, in css px
export const on = { pop: (_n: number) => {}, hopDone: () => {} };

let W = 0, H = 0, S = 1, CW = 0, CH = 0, D = 1, feet = 0, cx = 0, trip = 0, go = 0, speed = 0, air = -1, now = 0, near = 0, shift = 0, dip = 0, lift = 0, iris = 1, irisTo = 1;
let sky: HTMLCanvasElement, skyKey = '', P: Place = place('park');
const views = new Map<string, ReturnType<typeof slowly<Chase>>>();
const view = (id: PlaceId) => { const k = id === 'track' ? 'track' : 'park'; if (!views.has(k)) views.set(k, slowly(buildChase(place(k), k))); return views.get(k)!; };
const idle: (() => unknown)[] = []; let busy = false;
const later = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 900 }) : setTimeout(f, 60));
/** Work to do while she is talking or you are reading, one small piece at a time, so no cut ever waits for it. */
export function soon(...jobs: (() => unknown)[]) {
  idle.push(...jobs); if (busy) return; busy = true;
  const next = () => { const f = idle.shift(); if (!f) { busy = false; return; } void Promise.resolve().then(f).catch(() => {}).then(() => later(next)); };
  later(next);
}
/** Have a place (and the view down its path) painted before the cut to it. */
export function ready(id: PlaceId, path = false) { place(id); if (path) view(id).now(); }
/** The same, long before it is needed: a piece at a time, so nothing on screen stutters. */
export async function prepare(id: PlaceId, path = false) { await placeCalmly(id); if (path) await view(id).calmly(); }

const popped = new Map<number, number>();
const bits: { x: number; y: number; vx: number; vy: number; t: number; c: string; life: number; heart?: boolean }[] = [];
const GOLD = ['#fbd76a', '#f59a80', '#e8705c', '#fffbe6'], CHIPS = ['#d79a63', '#b5764a', '#ecbd87', '#8a5a38'], PARTY = ['#f2c14e', '#e8705c', '#7fc0a8', '#fff6e2', '#d9608f', '#4f7088'];
const HEART = new Path2D('M0,5 C-7,0 -6,-5 -3,-5 C-1.4,-5 -0.4,-4 0,-3 C0.4,-4 1.4,-5 3,-5 C6,-5 7,0 0,5Z');
/** Little hearts that float up on both sides of her, never over her face. */
export function hearts(x: number, up: number, n = 9) { if (still) return; for (let q = 0; q < n; q++) bits.push({ x: x + (q % 2 ? 1 : -1) * (34 + Math.random() * 16), y: feet - up + Math.random() * 26, vx: (Math.random() - 0.5) * 16, vy: -22 - Math.random() * 22, t: -q * 70, c: ['#e8705c', '#f08fa6', '#f7b4b0'][q % 3], life: 1700, heart: true }); }
export function burst(x: number, up: number, n = 22, kind: 'gold' | 'wood' = 'gold') { const c = kind === 'wood' ? CHIPS : GOLD; for (let q = 0; q < n; q++) bits.push({ x, y: feet - up, vx: (Math.random() - 0.5) * 130, vy: -40 - Math.random() * 90, t: 0, c: c[q % 4], life: 900 }); }
export const toWorld = (cssX: number) => cssX / out.px - cx + shift;

const CLOSE = () => (wide() ? 1.2 : 1.5);
let sink = 0.12;   // how far the camera lifts or dips this frame: the same speed on slow and fast phones
/** Whole-number pixels at every zoom step, so moving the camera in never blurs or tears the art. */
function frame() {
  const dpr = devicePixelRatio || 1, vw = document.documentElement.clientWidth, vh = innerHeight;
  const b = Math.max(1, Math.min(Math.round((vw * dpr) / 225), Math.floor((vh * dpr) / 205)));
  const s = Math.max(1, Math.round(b * (1 + near * CLOSE()))), w = Math.ceil((vw * dpr) / s), h = Math.ceil((vh * dpr) / s);
  if (w !== W || h !== H || s !== S || !stage.style.width) {
    W = w; H = h; S = s; stage.width = W; stage.height = H;
    stage.style.width = `${(W * s) / dpr}px`; stage.style.height = `${(H * s) / dpr}px`;
  }
  D = Math.min(dpr, 2); const a = Math.round(vw * D), c = Math.round(vh * D);
  if (a !== CW || c !== CH) { CW = cast.width = a; CH = cast.height = c; cast.style.width = `${vw}px`; cast.style.height = `${vh}px`; }
  const far = H - Math.round(Math.max(40, Math.min(H * 0.34, H - 166))), face = Math.round(H * (wide() ? 0.46 : 0.43)) + 94;
  feet = cam.shot === 'chase' ? H - Math.round(wide() ? H * 0.09 : Math.max(14, H * 0.075)) : Math.round(far + (face - far) * near);
  const rise = cam.floor && cam.shot === 'front' ? Math.max(0, feet - Math.max(124, Math.floor((cam.floor * dpr) / s))) : 0;
  lift = still || Math.abs(rise - lift) < 0.5 ? rise : lift + (rise - lift) * sink; feet -= Math.round(lift);
  const want = cam.shot === 'side' || !cam.clear ? 0 : Math.max(0, Math.ceil((cam.clear * dpr) / s) + 130 - feet);
  dip = still || Math.abs(want - dip) < 0.5 ? want : dip + (want - dip) * sink;
  feet += Math.round(dip);
  const left = !wide() || (cam.shot === 'side' && cam.speaker < 0) || (cam.actors.length > 3 && cam.speaker < 0) ? 0.5 : cam.shot === 'side' ? 0.22 : vh < 375 && (cam.shot === 'chase' || cam.near > 0.5) ? 0.18 : cam.shot === 'chase' ? 0.3 : 0.28;
  cx = Math.round(W * left);
  P = place(cam.at);
  const k = `${H}|${feet}|${cam.shot}|${cam.at}`; if (k !== skyKey) { skyKey = k; sky = P.skyAt(H, cam.shot === 'chase' ? feet - 50 : feet); }
  const px = s / dpr; Object.assign(out, { px, mid: cx * px, feet: feet * px, travelled: cam.shot === 'chase' ? go : trip });
}
/** The floor is worked out pixel by pixel, so keep the last one and only paint a new one when the camera moves. */
const ground = document.createElement('canvas'), gg = ground.getContext('2d', { willReadFrequently: true })!; let groundKey = '';
function floor(at: number) {
  const top = feet - 17, h = H - top; if (h <= 0) return;
  const a = Math.round(at * 2) / 2, k = [cam.at, W, h, cx, a].join();
  if (k !== groundKey) { groundKey = k; if (ground.width !== W || ground.height !== h) { ground.width = W; ground.height = h; } else gg.clearRect(0, 0, W, h); P.floor(gg, W, h, 17, a, cx); }
  g.drawImage(ground, 0, top);
}
let skyPaint: CanvasPattern, skyOf: HTMLCanvasElement | null = null;
const paintSky = () => { if (skyOf !== sky) { skyOf = sky; skyPaint = g.createPattern(sky, 'repeat')!; } g.fillStyle = skyPaint; g.fillRect(0, 0, W, H); };
const tile = (c: HTMLCanvasElement, x: number, y: number) => { const p = c.width; for (let i = -(((Math.round(x) % p) + p) % p); i < W; i += p) g.drawImage(c, i, Math.round(y)); };
const spark = (x: number, y: number, s: number) => { g.fillStyle = '#f2bd55'; g.fillRect(x - s, y, s * 2 + 1, 1); g.fillRect(x, y - s, 1, s * 2 + 1); if (s > 2) { g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = '#fffbe6'; g.fillRect(x, y, 1, 1); } };

function person(a: Actor, x: number, y: number, i: number, up = 0) {
  if (a.hop !== undefined) up += Math.sin(Math.min(1, a.hop / 400) * Math.PI) * (a.high ?? 12);
  const k = out.px * D, r = Math.max(8, 20 - up * 0.2); d.save(); d.setTransform(k, 0, 0, k, x * k, y * k);
  const s = d.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, 'rgba(70,30,35,.42)'); s.addColorStop(0.6, 'rgba(70,30,35,.26)'); s.addColorStop(1, 'rgba(70,30,35,0)');
  d.save(); d.scale(1, 0.24); d.fillStyle = s; d.beginPath(); d.arc(0, 0, r, 0, 7); d.fill(); d.restore();
  d.globalAlpha = a.dim ? 0.4 : 1; d.translate(0, -up);
  const says = i === cam.speaker && cam.talking, clip = a.tx !== undefined ? 'run' : says && /idle|wave|cheer/.test(a.clip) ? 'talk' : a.clip;
  if (a.flag && a.clip === 'wave') drawFlag(d, 17, -78, now, a.flag);
  if (a.flip) d.scale(-1, 1);
  pose(d, a, clip, still ? 0 : now + i * 530, a.once); d.restore();
}
/** Petals (leaves at sunset) drift behind the people, so one never lands on a face. */
function petals() {
  if (still || P.indoor) return;
  const dusk = cam.at === 'track';
  for (let i = 0; i < 12; i++) {
    const t = now / 1000 + i * 37.7, w = W + 20, x = ((((i * 97.3 + Math.sin(t * 0.9) * 12 - t * 7 - trip * 0.8) % w) + w) % w) - 10, y = (i * 53 + t * 13) % (Math.min(H, feet) + 10), f = Math.sin(t * 4) > 0;
    g.fillStyle = dusk ? (i % 3 ? '#f2a65a' : '#ffd99a') : i % 3 ? '#f08a72' : '#f9c0a8'; g.fillRect(Math.round(x), Math.round(y), f ? 2 : 1, f ? 1 : 2);
  }
}

function draw(dt: number) {
  now += dt;
  const ease = (a: number, b: number, ms: number, eps: number) => (still || Math.abs(b - a) < eps ? b : a + (b - a) * (1 - Math.exp(-dt / ms)));
  near = ease(near, cam.near, 170, 0.004); shift = ease(shift, cam.shift, 150, 0.5); iris = ease(iris, irisTo, irisTo ? 150 : 80, 0.01);
  speed += (cam.run - speed) * Math.min(1, dt / 240); if (!cam.run && speed < 2) speed = 0;
  if (cam.shot === 'chase') go += (speed * 1.5 * dt) / 1000; else trip += (speed * dt) / 1000;
  for (const a of cam.actors) {
    if (a.hop !== undefined && (a.hop += dt) > 400) { a.hop = undefined; a.high = undefined; }
    if (a.once !== undefined && (a.once += dt) > 430) { a.once = undefined; const f = a.after; a.after = undefined; f?.(); }
    if (a.tx !== undefined) { const d = a.tx - a.x, st = (dt / 1000) * 380; if (Math.abs(d) <= st || still) { a.x = a.tx; a.tx = undefined; const f = a.arrive; a.arrive = undefined; f?.(); } else { a.x += Math.sign(d) * st; a.flip = d < 0; } }
  }
  sink = 1 - Math.exp(-dt / 130); frame(); d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, CW, CH);

  if (cam.shot === 'chase') {
    view(cam.at).now()(g, W, H, feet, cx, go, still ? 0 : now / 1000, sky, () => { petals(); if (cam.actors[0]) person({ ...cam.actors[0], clip: speed > 10 ? 'back' : 'backIdle' }, cx, feet, 0); }, cam.gate);
  } else {
    g.imageSmoothingEnabled = false;
    paintSky();
    const at = trip + shift;
    for (const s of P.strips) tile(s.c, at * s.k + (still ? 0 : (now / 1000) * (s.drift ?? 0)) + s.x - cx, feet + s.y);
    floor(at); petals();
    if (cam.shot === 'side') {
      const jump = air >= 0 ? Math.sin(Math.min(1, air / 560) * Math.PI) * 30 : 0, SP = 230;
      if (cam.blocks) for (let n = Math.max(1, Math.floor((trip - cx - 60) / SP)); n <= Math.ceil((trip + cx + 60) / SP); n++) for (let i = -1; i <= 1; i++) {
        const id = n * 3 + i, bx = Math.round(n * SP - trip) + cx + i * 19, by = feet - 157 + (still ? 0 : Math.round(Math.sin(now / 420 + n) * 1.5));
        if (!popped.has(id) && jump > 14 && Math.abs(bx - cx - 3) < 12) { popped.set(id, now); out.caught++; burst(bx - cx + trip, 157, 14); on.pop(out.caught); }
        const h = popped.get(id), t = h === undefined ? 1e9 : now - h, up = Math.round(Math.max(0, Math.sin(Math.min(1, t / 200) * Math.PI)) * 7);
        g.drawImage(P.block, bx - 9, by - up);
        if (h !== undefined) { g.globalAlpha = 0.28; g.fillStyle = '#7a4a1e'; g.fillRect(bx - 9, by - up, 19, 19); g.globalAlpha = 1; if (t < 900) g.drawImage(P.petal, bx - 3, by - 8 - Math.round(Math.min(26, t / 18))); }
      }
      if (cam.actors[0]) person({ ...cam.actors[0], clip: air >= 0 ? 'jump' : speed > 14 ? 'run' : 'idle' }, cx, feet, 0, jump);
      if (air >= 0 && (air += dt) > 560) air = -1;
    } else {
      if (cam.thing) { const t = thing(cam.thing); g.drawImage(t, Math.round(cx + 26 + (cam.actors[0]?.x ?? 0) - shift), feet - t.height); }
      cam.actors.forEach((a, i) => person(a, cx + a.x - shift, feet, i));
      const s = cam.actors.find((a) => a.clip === 'wave' && !a.flag);
      if (s) [[-29, -92], [31, -118], [-31, -76], [25, -126]].forEach(([x, y], i) => { const p = Math.sin(now / 340 + i * 1.7); if (p > -0.2) spark(Math.round(cx + s.x - shift) + x, feet + y, p > 0.3 && i < 2 ? 3 : 1); });
    }
    if (!P.indoor && P.front.length) { g.fillStyle = P.under; g.fillRect(0, feet + 62, W, H); P.front.forEach((s, i) => { const y = feet + 40 + i * 48; if (y < H) tile(s.c, at * s.k + i * 120 - cx, y); }); }
  }
  if (cam.confetti && !still && bits.length < 90 && Math.random() < dt / 34) bits.push({ x: (Math.random() - 0.5) * W, y: -4, vx: (Math.random() - 0.5) * 30, vy: 34 + Math.random() * 26, t: 0, c: PARTY[Math.floor(Math.random() * 6)], life: 7000 });
  const ox = cx - (cam.shot === 'side' ? trip : shift);
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.t += dt; if (b.t < 0) continue; if (b.life < 2000 && !b.heart) b.vy += dt * 0.28; b.x += ((b.vx + (b.life > 2000 ? Math.sin(b.t / 260 + i) * 26 : 0)) * dt) / 1000; b.y += (b.vy * dt) / 1000;
    if (b.t > b.life || b.y > H + 6) { bits.splice(i, 1); continue; }
    if (b.heart) { const k = out.px * D, z = k * (0.7 + (i % 3) * 0.2) * Math.min(1, b.t / 200); d.setTransform(z, 0, 0, z, (b.x + ox + Math.sin(b.t / 240 + i) * 3) * k, b.y * k); d.globalAlpha = Math.max(0, Math.min(1, (b.life - b.t) / 500)); d.fillStyle = b.c; d.fill(HEART); d.globalAlpha = 1; continue; }
    const f = b.life > 2000 && Math.sin(b.t / 90 + i) > 0; g.fillStyle = b.c; g.fillRect(Math.round(b.x + ox), Math.round(b.y), f ? 3 : 2, f ? 1 : 2);
  }
  if (cam.glitch && !still) for (let i = 0; i < 7; i++) { // the picture slips sideways for a moment
    if (Math.sin(now / 90 + i * 2.1) < 0.35) continue;
    const y = Math.floor(((Math.sin(now / 310 + i * 9.7) + 1) / 2) * H), h = 2 + (i % 4) * 2, d0 = Math.round(Math.sin(now / 47 + i) * 7); if (y + h >= H) continue;
    g.drawImage(stage, 0, y, W, h, d0, y, W, h); g.fillStyle = i % 2 ? 'rgba(127,192,168,.35)' : 'rgba(232,112,92,.35)'; g.fillRect(0, y, W, 1);
    const k = CH / H, Y = Math.round(y * k), hh = Math.round(h * k); d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'copy'; d.save(); d.beginPath(); d.rect(0, Y, CW, hh); d.clip(); d.drawImage(cast, Math.round(d0 * k), 0); d.restore(); d.globalCompositeOperation = 'source-over';
  }
  if (iris < 0.995) { // round cut between two camera angles
    const k = out.px * D; d.setTransform(1, 0, 0, 1, 0, 0); d.fillStyle = '#5b3440'; d.beginPath(); d.rect(0, 0, CW, CH); const r = Math.max(0, iris * Math.hypot(CW, CH) * 0.75); d.moveTo(cx * k + r, CH * 0.45); d.arc(cx * k, CH * 0.45, r, 0, Math.PI * 2, true); d.fill();
  }
}

export const close = () => { irisTo = 0; };
export const open = () => { irisTo = 1; };
/** Jump straight to the new camera position (used behind a closed iris). */
export function snap() { near = cam.near; shift = cam.shift; dip = lift = 0; trip = go = speed = 0; air = -1; bits.length = 0; popped.clear(); out.caught = 0; frame(); }
export const jump = () => { if (cam.shot === 'side' && air < 0 && speed > 30) { air = 0; return true; } return false; };
export const hop = (i: number, high = 12) => { const a = cam.actors[i]; if (a && a.hop === undefined) { a.hop = 0; a.high = high; } };
/** She runs to a spot, leaps and brings the hammer down. Resolves at the moment of impact. */
export function smash(x: number, high: number): Promise<void> {
  const a = cam.actors[0];
  return new Promise((res) => {
    a.arrive = () => { a.flip = false; a.clip = 'smash'; a.once = 0; a.hop = 0; a.high = high; a.after = () => { a.clip = 'idle'; }; setTimeout(res, 170); };
    a.tx = x; if (Math.abs(a.x - x) < 2) { a.tx = undefined; const f = a.arrive; a.arrive = undefined; f(); }
  });
}

/** A still picture of them in a place, w by h units at k pixels each, for the story card. */
export function photo(who: Actor[], at: PlaceId, w: number, h: number, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d')!, pl = place(at), f = h - 24, mid = w >> 1;
  q.fillStyle = q.createPattern(pl.skyAt(h, f), 'repeat')!; q.fillRect(0, 0, w, h);
  for (const s of pl.strips) { const p = s.c.width; for (let i = -(((Math.round(s.x - mid) % p) + p) % p); i < w; i += p) q.drawImage(s.c, i, f + s.y); }
  pl.floor(q, w, h, f, 0, mid);
  const big = document.createElement('canvas'); big.width = w * k; big.height = h * k; const b = big.getContext('2d')!;
  b.imageSmoothingQuality = 'high'; b.drawImage(c, 0, 0, w * k, h * k);
  for (const a of who) { b.setTransform(k, 0, 0, k, (mid + a.x) * k, f * k); b.fillStyle = 'rgba(70,30,35,.3)'; b.beginPath(); b.ellipse(0, 0, 19, 4, 0, 0, 7); b.fill(); pose(b, a, a.clip, 180); }
  return big;
}

let t0 = performance.now(), tick = () => {};
export function start(each: () => void) {
  tick = each; frame();
  // 60 pictures a second is plenty: fast screens would only drain the battery
  const loop = (t: number) => { requestAnimationFrame(loop); if (t - t0 < 13) return; draw(Math.max(0, Math.min(50, t - t0))); tick(); t0 = t; };
  requestAnimationFrame(loop);
}
