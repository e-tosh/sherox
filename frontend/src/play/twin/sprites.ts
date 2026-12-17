/** Every picture of every person: drawn once in code, then re-toned for the skin and colours she picked. */
import { back } from './back';
import { CLIPS, girl, type Hair, type LookId } from './girl';
import { u32 } from './park';
import { FINE, mix, pixelate, sharpen } from './raster';

export interface Who { look: LookId; hair: Hair; skin?: string; tint?: string }
export type Clip = 'idle' | 'wave' | 'run' | 'jump' | 'talk' | 'cheer' | 'smash' | 'back' | 'backIdle';
interface Box { x: number; y: number; w: number; h: number }
const BOX: Box = { x: 46, y: 144, w: 92, h: 150 }, SIDE: Box = { x: 78, y: 148, w: 128, h: 154 }, BIG: Box = { x: 78, y: 168, w: 142, h: 174 };
const still = CLIPS.idle.frames[0];
export const CLIP: Record<Clip, { ms: number; box: Box; svg: (l: LookId, h: Hair) => string[] }> = {
  idle: { ms: 190, box: BOX, svg: (l, h) => CLIPS.idle.frames.map((f) => girl(l, f, h)) },
  wave: { ms: 120, box: BOX, svg: (l, h) => CLIPS.wave.frames.map((f) => girl(l, f, h)) },
  run: { ms: 78, box: SIDE, svg: (l, h) => CLIPS.run.frames.map((f) => girl(l, f, h)) },
  jump: { ms: 100, box: SIDE, svg: (l, h) => CLIPS.jump.frames.map((f) => girl(l, f, h)) },
  cheer: { ms: 170, box: BOX, svg: (l, h) => CLIPS.cheer.frames.map((f) => girl(l, f, h)) },
  smash: { ms: 90, box: BIG, svg: (l, h) => CLIPS.smash.frames.map((f) => girl(l, f, h)) },
  talk: { ms: 105, box: BOX, svg: (l, h) => [0, 2, 1, 3, 0, 1, 2, 1].map((talk, i) => girl(l, { ...still, talk, dy: i > 3 ? -1 : 0 }, h)) },
  back: { ms: 78, box: BOX, svg: (l, h) => Array.from({ length: 8 }, (_, i) => back(l, i / 8, h)) },
  backIdle: { ms: 400, box: BOX, svg: (l, h) => [back(l, null, h)] },
};

// ---------------- colours ----------------
/** s3 is the tone everything is drawn in. */
const TONE: Record<string, string> = { s1: '#f0c8a6', s2: '#e0a97c', s4: '#b07045', s5: '#8c5634', s6: '#633d28' };
const BASE_SKIN = ['#cb8556', '#d99a68', '#a8653f', '#6b3524', '#bd774b', '#d3805c', '#cf7a58', '#96603f', '#7d4f37', '#9a6244', '#e58f77', '#b87449'];
function skinMap(s: string): [string, string][] {
  const t = TONE[s]; if (!t) return [];
  const dark = mix(t, '#4a2218', 0.28);
  const lips: [string, string][] = s === 's1' || s === 's2' ? [] : [['#963f34', s === 's6' ? '#2b1012' : '#5a1f20']]; // a smile has to read on every skin
  return [...lips, ...BASE_SKIN.map((c, i): [string, string] => [c, [t, mix(t, '#fff1cf', 0.22), dark, mix(t, '#2a1414', s === 's6' ? 0.6 : 0.56), mix(t, dark, 0.45), mix(t, '#d8604a', 0.3), mix(t, '#d8604a', 0.34), mix(t, '#3a221a', 0.36), mix(t, '#3a221a', 0.5), mix(t, '#3a221a', 0.34), mix(t, '#f0655a', 0.42), mix(t, '#4a3028', 0.16)][i]])];
}
const TOPS: Record<LookId, string[]> = {
  set: ['#7f9a80', '#64806c', '#8fab8e', '#3f5549'], chic: ['#c26b4e', '#a5523c', '#d27e5d', '#6e3325'], casual: ['#e6c9aa', '#cdaa88', '#f2dcc0', '#86634b'],
  classic: ['#4f7088', '#3d5a71', '#6586a0', '#263c4e'], man: ['#98a070', '#7c8558', '#abb384', '#465036'], mother: [],
};
const TINT: Record<string, string> = { neutrals: '#8f8b89', pastels: '#dcb0c4', bold: '#d8484f', earthy: '#a9744a', prints: '#e0a13c', mix: '#7c6bb0' };
const bands = (c: string) => [c, mix(c, '#33283a', 0.24), mix(c, '#fff1cf', 0.24), mix(c, '#26191d', 0.62)];

function retone(src: HTMLCanvasElement, w: Who): HTMLCanvasElement {
  const pairs = [...skinMap(w.skin ?? 's3')], tint = w.tint && TINT[w.tint];
  if (tint) TOPS[w.look].forEach((c, i) => pairs.push([c, bands(tint)[i]]));
  if (w.look === 'mother') pairs.push(['#3d2b29', '#6a6666'], ['#5b453e', '#a39d99'], ['#231919', '#3a3636']);
  if (!pairs.length) return src;
  const map = new Map(pairs.map(([a, b]) => [u32(a), u32(b)])), c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d')!, im = src.getContext('2d')!.getImageData(0, 0, c.width, c.height), d = new Uint32Array(im.data.buffer);
  const print = w.tint === 'prints' || w.tint === 'mix' ? u32(TOPS[w.look][0] ?? '#000000') : 0, spots = w.tint === 'mix' ? ['#e8705c', '#f2bd55', '#7fc0a8'].map(u32) : ['#b8404a', '#fff1cf', '#b8404a'].map(u32);
  for (let i = 0; i < d.length; i++) {
    if (print && d[i] === print) { const x = i % c.width, y = Math.floor(i / c.width), r = (x + Math.floor(y / 4) * 3) % 7; if (y % 4 < 2 && r < 2) { d[i] = spots[(Math.floor(y / 4) + Math.floor(x / 7)) % 3]; continue; } }
    const v = map.get(d[i]); if (v !== undefined) d[i] = v;
  }
  g.putImageData(im, 0, 0);
  return c;
}

// ---------------- drawn when first needed ----------------
const bank = new Map<string, Promise<HTMLCanvasElement>>(), raw = new Map<string, Promise<HTMLCanvasElement[]>>(), clips = new Map<string, HTMLCanvasElement[]>(), making = new Map<string, Promise<void>>();
const nap = () => new Promise((r) => setTimeout(r, 0));
function drawRaw(l: LookId, h: Hair, n: Clip) {
  const key = `${l}|${h}|${n}`;
  if (!raw.has(key)) raw.set(key, (async () => {
    const out: HTMLCanvasElement[] = [], { box } = CLIP[n];
    for (const s of CLIP[n].svg(l, h)) {
      if (!bank.has(s)) { bank.set(s, pixelate(s, -box.x, -box.y, box.w, box.h, 6)); await bank.get(s); await nap(); }
      out.push(await bank.get(s)!);
    }
    return out;
  })());
  return raw.get(key)!;
}
const keyOf = (w: Who, n: Clip) => `${w.look}|${w.hair}|${n}|${w.skin ?? 's3'}|${w.tint ?? ''}`;
/** One picture at a time, with a breath in between, so the game keeps moving while her next moves are being made. */
async function dress(w: Who, n: Clip) {
  const seen = new Map<HTMLCanvasElement, HTMLCanvasElement>(), list = await drawRaw(w.look, w.hair, n);
  for (const c of new Set(list)) { const toned = retone(c, w); await nap(); seen.set(c, sharpen(toned)); await nap(); }
  return list.map((c) => seen.get(c)!);
}
export async function need(w: Who, ...names: Clip[]): Promise<void> {
  await Promise.all(names.map((n) => {
    const key = keyOf(w, n);
    if (!making.has(key)) making.set(key, dress(w, n).then((set) => { clips.set(key, set); }));
    return making.get(key)!;
  }));
}
export const frames = (w: Who, n: Clip): HTMLCanvasElement[] | undefined => clips.get(keyOf(w, n));
/** Draws one picture of a move with her feet at 0,0. Until that move is ready she simply stands. */
export function pose(g: CanvasRenderingContext2D, w: Who, want: Clip, t: number, once?: number) {
  let n = want, set = frames(w, n); if (!set) { void need(w, n); n = 'idle'; set = frames(w, n); } if (!set) return;
  const { box, ms } = CLIP[n], i = once !== undefined ? Math.min(set.length - 1, Math.floor(once / ms)) : Math.floor(t / ms) % set.length, im = set[i];
  g.imageSmoothingQuality = 'high'; g.drawImage(im, -box.x, -box.y, im.width / FINE, im.height / FINE);
}
