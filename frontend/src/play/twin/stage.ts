/**
 * Who is standing on the page. The 3D twin is its own download, fetched once the page is up; a phone that cannot draw 3D
 * gets the flat drawing from figure.ts instead, so the game always works.
 */
import { portrait, twin, type Pose, type Who } from './figure';
import type { Move } from './model3d';

export interface Actor extends Who { pose?: Pose; dim?: boolean }
type Model = typeof import('./model3d');

function canDraw() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
let model: Promise<Model | null> | null = null;
const load = () => (model ??= canDraw() ? import('./model3d').then(async (m) => { await m.ready(); return m; }).catch(() => null) : Promise.resolve(null));

let live: ReturnType<Model['mount']> | null = null, flat = false;
let want: { host: HTMLElement; people: Actor[]; label: string } | null = null;

function drawFlat() {
  if (!want) return;
  want.host.replaceChildren(...want.people.map((p) => { const s = twin(p, p.pose ?? 'idle', want!.label); if (p.dim) s.classList.add('dim'); return s; }));
}
export function show(host: HTMLElement, people: Actor[], label: string) {
  want = { host, people, label };
  if (flat) { drawFlat(); return; }
  if (live && (!people.some((p) => p.look === 'man') || manReady)) { live.set(people, label); return; }
  void load().then(async (m) => {
    if (m && people.some((p) => p.look === 'man')) await m.readyMan().catch(() => {});
    manReady ||= people.some((p) => p.look === 'man');
    if (!want) return;
    if (m && !live && !flat) { try { live = m.mount(want.host); } catch { flat = true; } } else if (!m) flat = true;
    if (live) { live.set(want.people, want.label); live.pace(striding); live.cart(carted); if (worded) live.gate(worded); if (onTapped) live.onTap(onTapped); live.target(aimed); if (lit) live.tint(lit); } else drawFlat();
  });
}
let carted: number | null = null, lit: string | null = null, manReady = false;
/** Her trolley: how many things are in it, or null to put it away. */
export function cart(n: number | null) { carted = n; live?.cart(n); }
export const drop = (colour: string) => { if (carted !== null) carted++; live?.drop(colour); };
export const cartPoint = () => live?.point() ?? null;
export const flip = () => live?.flip() ?? false;
export function tint(colour: string | null) { if (colour === lit) return; lit = colour; live?.tint(colour); }
export const nudge = (by: number) => live?.nudge(by);
export const peek = (colour: string | null) => live?.peek(colour);
let worded = '', onTapped: ((what: 'her' | 'cart' | 'shelf') => void) | null = null;
/** The next part of the shop has a name: its gateway comes down the aisle. */
export function gate(word: string) { worded = word; live?.gate(word); }
export function onTap(fn: (what: 'her' | 'cart' | 'shelf') => void) { onTapped = fn; live?.onTap(fn); }
let aimed = false;
/** The goal of this stop: a lit marker beside the trolley (false: none on this page). */
export function target(on: boolean) { aimed = on; live?.target(on); }
/** A mission is done. */
export const win = () => live?.win();
/** She acts out a line. */
export const react = (how: 'wave' | 'rattle' | 'spark' | 'nod') => live?.react(how);
/** She does a move: a dance, a yoga pose, a jump for joy. */
export const move = (what: Move) => live?.move(what);
export const headPoint = () => live?.head() ?? null;
/** She says something: her mouth moves and her free hand comes up. */
export const talk = (ms: number) => live?.talk(ms);
export type { Move };
let striding = true;
/** Walking, or stopped at the trolley and turned to you. */
export function pace(on: boolean) { striding = on; live?.pace(on); }
export const is3d = () => !!live;
/** The 3D code, for the opening film; null on a phone that cannot draw it. */
export const cinema = () => load().then(async (m) => { if (!m) return null; const f = await import('./film'); await f.ready(); return f; }).catch(() => null);
/** A turn on the spot: her answer to yours. */
export function spin(i = 0) {
  if (live) { live.spin(i); return; }
  const el = want?.host.children[i]; if (!el) return; el.classList.remove('hop'); void (el as HTMLElement).getBoundingClientRect(); el.classList.add('hop');
}
const cache = new Map<string, Promise<HTMLImageElement>>();
const image = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('picture')); i.src = src; });
/** A still picture of one figure, for the outfit rail and the story card. */
export function photo(w: Who, pose: Pose, width: number, height: number): Promise<HTMLImageElement> {
  const key = JSON.stringify([w.look, w.hair, w.skin, w.tint, pose, width, height]); let p = cache.get(key);
  if (!p) { p = load().then(async (m) => { if (!m || flat) return portrait(w, pose); if (w.look === 'man') await m.readyMan().catch(() => {}); try { return image(m.photo(w, pose, width, height)); } catch { return portrait(w, pose); } }); cache.set(key, p); if (cache.size > 40) cache.delete(cache.keys().next().value!); }
  return p;
}
/** The same picture as an element that fills itself in when it is ready. */
export function shot(w: Who, pose: Pose = 'idle'): HTMLImageElement {
  const el = new Image(); el.alt = ''; el.className = 'shot'; void photo(w, pose, 360, 520).then((i) => { el.src = i.src; el.classList.add('in'); }).catch(() => {});
  return el;
}
