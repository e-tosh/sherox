/** One page at a time: the colour of the chapter, the question in big type, her in the middle, and your answers on the tray. */
import { lang, t } from '../i18n';
import { sfx, voice } from '../sfx';
import { CITIES } from '../survey/engine';
import type { Option } from '../survey/types';
import { h, haptic } from '../ui/dom';
import { answerIcon, icon } from '../ui/icons';
import { ALIAS, TOWNS } from './cheer';
import { cart as stageCart, cartPoint, drop, flip, gate, headPoint, move, nudge, talk, onTap, peek, react, show, spin, target, tint, win, type Actor, type Move } from './stage';
export type { Actor };

/** A line in English and Hinglish. A plain string is looked up in i18n/hinglish.json. *stars* mark the question itself. */
export type L = readonly [string, string] | string;
export const l = (x: L) => (typeof x === 'string' ? t(x) : x[lang() === 'hi' ? 1 : 0]);

const $ = (id: string) => document.getElementById(id)!;
export const ans = $('ans'), say = $('say'), scene = $('cast');
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------- one turn at a time ----------------
let turn = 0;
/** She went back, or another tab moved on: whatever the page was still doing is dropped. */
export class Left extends Error {}
export const newTurn = () => ++turn;
export const guard = <T>(id: number, p: Promise<T>) => p.then((v) => { if (id !== turn) throw new Left(); return v; });
export const wait = (id: number, ms: number) => guard(id, new Promise<void>((r) => setTimeout(r, still ? Math.min(ms, 40) : ms)));
// ---------------- one page becomes the next ----------------
/**
 * Everything that changes within a moment is changed in one go, inside a view transition, so the headline, the tray and each
 * answer grow out of the ones before them instead of sliding in. Browsers without it (and reduced motion) just swap.
 */
type Doc = Document & { startViewTransition?: (fn: () => void) => { ready?: Promise<unknown>; finished?: Promise<unknown>; updateCallbackDone?: Promise<unknown> } };
const canMorph = !still && typeof (document as Doc).startViewTransition === 'function';
document.documentElement.classList.toggle('vt', canMorph);
let queue: (() => void)[] = [], due = 0;
function flush() { due = 0; const run = queue; queue = []; const go = () => { for (const f of run) f(); }; let ran = false; const once = () => { if (!ran) { ran = true; go(); } };
  try { if (document.hidden) once(); else { const v = (document as Doc).startViewTransition!(once), quiet = () => {}; v.ready?.catch(quiet); v.finished?.catch(quiet); v.updateCallbackDone?.catch(quiet); } } catch { once(); } }
export function morph(fn: () => void) { if (!canMorph) { fn(); return; } queue.push(fn); due ||= window.setTimeout(flush, 24); }
export const hideAnswers = () => morph(() => { ans.className = ''; ans.replaceChildren(); });
export const announce = (msg: string) => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = msg; }, 60); };

let keys = false;   // using a keyboard: move the focus along with the story
addEventListener('keydown', () => { keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true);
const focusFirst = () => { if (keys) ans.querySelector<HTMLElement>('button:not(:disabled),input,textarea')?.focus({ preventScroll: true }); };

// ---------------- the page ----------------
export type Tone = 'sun' | 'move' | 'wear' | 'calm' | 'crew' | 'glitch' | 'fact' | 'win';
export interface Page { tone: Tone; eyebrow?: string; says: L; sub?: L; lock?: boolean; word?: string }
/** Turn to a new page. The words are all there at once: nobody waits for a sentence to finish. */
export function page(p: Page) {
  const full = l(p.says), small = p.sub ? l(p.sub) : '';
  const line = h('h1', { id: 'line', class: full.replaceAll('*', '').length > 96 ? 'long' : full.length > 60 ? 'mid' : '' });
  full.split(/(\*[^*]+\*)/).filter((x) => x.trim()).forEach((part, i, all) => {
    const key = part.startsWith('*');
    line.append(h(key ? 'strong' : 'span', { class: !key && i === 0 && all.length > 1 ? 'lead' : '' }, key ? part.slice(1, -1) : part), ' ');
  });
  morph(() => {
    document.body.dataset.tone = p.tone; brand(null); { const word = p.word ?? (p.eyebrow ?? '').split(' ').pop() ?? '', sc = $('scene'); if (word && sc.dataset.word && sc.dataset.word !== word && !tools.hidden) sfx('whoosh'); sc.dataset.word = word; gate(word.toUpperCase()); peek(null); }
    say.replaceChildren(h('p', { id: 'eyebrow' }, p.eyebrow ?? '', p.lock ? h('span', { class: 'lock' }, icon('lock', 13), l(['Private', 'Private'])) : null), line);
    if (small) say.append(h('p', { id: 'sub' }, small));
    say.classList.remove('in'); void say.offsetWidth; say.classList.add('in'); paint();
  });
  announce(`${full.replaceAll('*', '')} ${small}`); speak(full);
}
let spoken = 0;
/** She says the line: her mouth moves, her hand comes up, and (with sound on) a few soft syllables go with it. */
function speak(line: string) {
  const n = Math.min(9, Math.max(3, Math.round(line.replaceAll('*', '').split(/\s+/).length * 0.8))), mine = ++spoken; if (still) return;
  setTimeout(() => { if (mine === spoken) talk(380 + n * 150); }, 320);
  for (let i = 0; i < n; i++) setTimeout(() => { if (mine === spoken) voice(430 + ((i * 97 + line.length * 13) % 7) * 34 + (i === n - 1 && line.includes('?') ? 150 : 0)); }, 420 + i * 150);
}

// ---------------- her ----------------
let onStage = '';
/** Who is standing on the page. Drawn again only when something about them has changed. */
export function cast(people: Actor[], label = '') {
  const key = JSON.stringify(people); if (key === onStage) return; onStage = key;
  scene.className = people.length > 1 ? `many n${people.length}` : people.length ? 'one' : 'none';
  show(scene, people, label);
}
export function hop(i = 0) { if (!still) spin(i); }
/** A word floats up beside her and fades. It never holds the game up. */
export function shout(says: L, big = false) {
  document.querySelector('.yay')?.remove(); const el = $('scene').appendChild(h('div', { class: `yay${big ? ' big' : ''}`, 'aria-hidden': 'true' }, l(says))); setTimeout(() => el.remove(), big ? 1900 : 1200);
}
/** She says a line of her own in a speech bubble and acts it out. Like a shout, it never holds the game up. */
export function quip(says: L, how: 'wave' | 'rattle' | 'spark' | 'nod' = 'nod', feel?: readonly [Move | '', string]) {
  document.querySelector('.quip')?.remove(); document.querySelector('.yay')?.remove(); const text = l(says);
  const el = $('scene').appendChild(h('div', { class: 'quip', 'aria-hidden': 'true' }, text)); setTimeout(() => el.remove(), 2300);
  if (feel?.[0] && !still) act(feel[0]); else if (!still) react(how);
  if (feel?.[1]) emote(feel[1]); sfx('pop'); announce(text);
}
/** She does a move: a dance, a yoga pose, a jump for joy. */
export function act(what: Move) { if (!still) move(what); }
/** A feeling floats up from her head: three of the same little picture, one after another. */
export function emote(what: string) {
  if (still) return; const p = headPoint(), q = $('scene').getBoundingClientRect(), x = p ? p.x - q.left : q.width * 0.5, y = p ? Math.max(40, p.y - q.top) : q.height * 0.3;
  for (let i = 0; i < 3; i++) { const el = $('scene').appendChild(h('i', { class: 'emo', 'aria-hidden': 'true', style: `left:${x}px;top:${y}px;--dx:${(i - 1) * 34}px;animation-delay:${i * 130}ms` }, what)); setTimeout(() => el.remove(), 1700 + i * 130); }
}

// ---------------- the postcard from her city ----------------
const B = (x: number, w: number, hh: number) => `<rect x="${x}" y="${160 - hh}" width="${w}" height="${hh}"/>`;
const dome = (cx: number, y: number, r: number) => `<path d="M${cx - r} ${y}A${r} ${r * 1.15} 0 0 1 ${cx + r} ${y}Z"/><rect x="${cx - 1}" y="${y - r * 1.15 - 8}" width="2" height="9"/>`;
const arch = (cx: number, w: number, hh: number) => `<path class="cut" d="M${cx - w / 2} 160V${160 - hh + w / 2}A${w / 2} ${w / 2} 0 0 1 ${cx + w / 2} ${160 - hh + w / 2}V160Z"/>`;
const city = () => [B(4, 26, 62), B(34, 20, 96), B(58, 30, 48), B(300, 24, 84), B(328, 32, 58), B(364, 22, 104), B(388, 16, 40)].join('');
/** Each city's best-known outline, drawn from blocks, domes and arches on a strip 400 wide and 160 tall. */
const SKY: Record<string, () => string> = {
  // the Gateway of India, and the Sea Link behind it
  mumbai: () => `<g class="far"><path d="M250 160V52h6V160Z"/><path class="wire" d="M253 54L196 160M253 54L214 160M253 54L232 160M253 54L310 160M253 54L292 160M253 54L274 160"/><rect x="180" y="138" width="220" height="5"/></g>${B(4, 22, 70)}${B(30, 18, 104)}${B(350, 20, 92)}${B(374, 24, 60)}
    <rect x="96" y="76" width="118" height="84"/><rect x="88" y="70" width="134" height="8"/>${dome(155, 70, 22)}${B(84, 16, 104)}${B(210, 16, 104)}${dome(92, 56, 9)}${dome(218, 56, 9)}${arch(155, 34, 62)}${arch(116, 14, 40)}${arch(194, 14, 40)}`,
  // India Gate, and the Qutub Minar
  delhi: () => `${city()}<path d="M300 160L306 34h10l6 126Z"/><rect x="303" y="70" width="16" height="3"/><rect x="302" y="104" width="18" height="3"/>
    <rect x="112" y="58" width="100" height="102"/><rect x="104" y="50" width="116" height="10"/><rect x="124" y="38" width="76" height="13"/><rect x="140" y="28" width="44" height="11"/>${arch(162, 40, 76)}`,
  // the Vidhana Soudha
  bengaluru: () => `${city()}<rect x="84" y="104" width="190" height="56"/><rect x="76" y="96" width="206" height="9"/><rect x="150" y="70" width="58" height="28"/>${dome(179, 70, 24)}${dome(100, 96, 10)}${dome(258, 96, 10)}
    ${[96, 114, 132, 150, 168, 186, 204, 222, 240, 258].map((x) => `<rect class="cut" x="${x}" y="114" width="7" height="46"/>`).join('')}<circle class="tree" cx="52" cy="140" r="16"/><circle class="tree" cx="296" cy="144" r="13"/>`,
  // the Charminar
  hyderabad: () => `${city()}<rect x="118" y="84" width="92" height="76"/><rect x="112" y="76" width="104" height="9"/><rect x="126" y="62" width="76" height="14"/>
    ${[112, 204].map((x) => `<rect x="${x}" y="24" width="12" height="136"/>${dome(x + 6, 24, 8)}<rect x="${x - 3}" y="56" width="18" height="4"/><rect x="${x - 3}" y="84" width="18" height="4"/>`).join('')}${arch(164, 44, 62)}`,
  // Howrah Bridge, and the Victoria Memorial
  kolkata: () => `${B(4, 22, 60)}<path class="wire" d="M40 160V60h8V160M150 160V60h8V160M40 62Q99 108 158 62M48 62L48 118M70 80V118M99 86V118M128 80V118M158 62Q230 120 262 118M40 62Q10 100 0 104"/><rect x="0" y="116" width="268" height="6"/>
    <rect x="286" y="104" width="104" height="56"/>${dome(338, 104, 26)}${dome(296, 104, 8)}${dome(380, 104, 8)}${arch(338, 20, 40)}`,
  // the lighthouse on Marina Beach, and Central station
  chennai: () => `${B(4, 26, 56)}<path d="M60 160L66 40h14l6 120Z"/><rect x="62" y="30" width="22" height="11"/><path class="wire" d="M73 30L20 18M73 30L130 14"/>
    <rect x="170" y="100" width="170" height="60"/><rect x="240" y="48" width="30" height="112"/><path d="M236 48L255 22L274 48Z"/><circle class="cut" cx="255" cy="66" r="8"/>${[176, 326].map((x) => `<rect x="${x}" y="78" width="14" height="82"/><path d="M${x - 2} 78L${x + 7} 62L${x + 16} 78Z"/>`).join('')}${B(360, 30, 74)}`,
  // the gate of Shaniwar Wada, and the hills
  pune: () => `<path class="far" d="M0 160V96Q60 50 130 92Q190 40 270 88Q330 54 400 96V160Z"/><rect x="92" y="96" width="216" height="64"/>${[92, 124, 156, 188, 220, 252, 284].map((x) => `<rect x="${x}" y="88" width="16" height="9"/>`).join('')}
    <path d="M70 160V84a22 22 0 0 1 44 0V160ZM286 160V84a22 22 0 0 1 44 0V160Z"/>${arch(200, 44, 54)}`,
  // the Hawa Mahal
  jaipur: () => `${B(4, 26, 52)}${B(366, 28, 60)}${[[70, 260, 44], [92, 216, 74], [114, 172, 98], [136, 128, 118], [158, 84, 134], [180, 40, 146]].map(([x, w, hh]) => `<rect x="${x}" y="${160 - hh}" width="${w}" height="${hh}"/>${dome(x + 10, 160 - hh, 9)}${dome(x + w - 10, 160 - hh, 9)}`).join('')}${dome(200, 14, 12)}
    ${[84, 112, 140, 168, 196, 224, 252, 280, 308].map((x) => arch(x + 4, 12, 30)).join('')}${[126, 154, 182, 210, 238, 266].map((x) => `<path class="cut" d="M${x} 110V96a5 5 0 0 1 10 0V110Z"/>`).join('')}`,
};
const RIDE: Record<string, string> = {
  train: '<rect x="0" y="6" width="150" height="22" rx="5"/><path class="cut" d="M8 11h20v8H8zM34 11h20v8H34zM60 11h20v8H60zM86 11h20v8H86zM112 11h30v8H112z"/>',
  metro: '<rect x="0" y="6" width="130" height="20" rx="10"/><path class="cut" d="M12 11h22v7H12zM40 11h22v7H40zM68 11h22v7H68zM96 11h24v7H96z"/>',
  tram: '<rect x="0" y="8" width="84" height="20" rx="4"/><path class="cut" d="M6 12h14v8H6zM26 12h14v8H26zM46 12h14v8H46zM66 12h12v8H66z"/><path class="wire" d="M42 8V0M30 0H54"/>',
  auto: '<path d="M4 28V16Q6 4 22 4h14q8 0 10 12v12Z"/><path class="cut" d="M12 16Q13 8 22 8h6v8Z"/><circle cx="12" cy="28" r="4"/><circle cx="40" cy="28" r="4"/>',
};
/** Her city's postcard: the skyline comes up, the name stamps in, something local rolls past. It is over in a moment and asks nothing. */
export function postcard(name: string): number {
  const town = name.trim(), key = town.toLowerCase(), k = ALIAS[key] ?? key, known = TOWNS[k]; if (!town || still) return 0;
  document.querySelector('.pc')?.remove();
  const art = h('div', { class: 'sky' }); art.innerHTML = `<svg viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${(SKY[known?.sky ?? ''] ?? city)()}</svg>`;
  const ride = h('div', { class: 'ride' }); ride.innerHTML = `<svg viewBox="0 0 150 32" aria-hidden="true">${RIDE[known?.ride ?? 'auto']}</svg>`;
  const el = $('scene').appendChild(h('div', { class: `pc${known ? ` c-${known.sky}` : ''}`, 'aria-hidden': 'true' }, h('i', { class: 'sun' }), art, ride,
    h('div', { class: 'words' }, h('small', null, l(['Greetings from', 'Namaste from'])), h('b', { style: `font-size:clamp(24px,${Math.min(17, 150 / town.length).toFixed(1)}cqw,92px)` }, town), h('span', null, known ? l(known.says) : l(['Pinned on our map.', 'Hamare map pe pin ho gaya.'])))));
  sfx('whoosh'); setTimeout(() => sfx('flag'), 420); act('namaste'); setTimeout(() => el.remove(), 3000); return 2700;
}
export function confetti(on: boolean) {
  document.querySelector('.confetti')?.remove(); if (!on || still) return;
  const c = ['#F2A6BC', '#F3F1EC', '#8A8A8F'];
  $('scene').append(h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 18 }, (_, i) => h('i', { style: `left:${(i * 37) % 100}%;background:${c[i % c.length]};animation-delay:${(i % 9) * 0.18}s;--r:${(i * 47) % 360}deg` }))));
}

// ---------------- the mission she is on ----------------
/** One mission on the list: done, the one she is on, or still ahead. */
export interface Leg { name: string; state: 'done' | 'now' | 'next' }
/** What the tracker shows: which mission, the goal of this stop, and how many stops it has. Never a score or a clock. */
export interface Quest { label: string; name: string; goal: string; stop: number; stops: number; legs: Leg[] }
let quest: Quest | null = null;
const tracker = h('button', { type: 'button', id: 'mission', hidden: true, onclick: () => openMap() });
$('scene').append(tracker);
/** The route as a row of numbered stamps joined by a line. */
export function strip(legs: Leg[]) {
  return h('ol', { class: 'legs' }, legs.map((x, i) => h('li', { class: x.state, 'aria-current': x.state === 'now' ? 'step' : null }, h('i', null, x.state === 'done' ? icon('check', 13) : String(i + 1)), h('span', null, x.name))));
}
/** Put the mission tracker up (or away, with null). It only redraws when something on it has changed. */
export function mission(q: Quest | null) {
  const was = quest ? `${quest.label}|${quest.goal}|${quest.stop}` : ''; quest = q; tracker.hidden = !q; document.body.classList.toggle('questing', !!q); if (!q) return;
  if (was === `${q.label}|${q.goal}|${q.stop}`) return;
  tracker.setAttribute('aria-label', `${q.label}: ${q.name}. ${q.goal}. ${l(['See all missions', 'Saare missions dekho'])}`);
  tracker.replaceChildren(h('small', null, q.label, h('em', null, q.name)), h('b', null, q.goal),
    h('span', { class: 'dots', 'aria-hidden': 'true' }, Array.from({ length: q.stops }, (_, i) => h('i', { class: i < q.stop ? 'done' : i === q.stop ? 'now' : '' }))));
  tracker.classList.remove('new'); void tracker.offsetWidth; tracker.classList.add('new');
}
/** The goal marker in the aisle: on while a stop is waiting for its answer. */
export const aim = (on: boolean) => target(on && !tools.hidden);
/** A mission is done: a stamp comes down over the scene, lights go up, she waves. */
export function stamp(top: string, name: string) {
  document.querySelector('.stamped')?.remove(); win(); sfx('reveal'); haptic(18); announce(`${top}: ${name}`);
  const el = $('scene').appendChild(h('div', { class: 'stamped', 'aria-hidden': 'true' }, h('small', null, top), h('b', null, name))); setTimeout(() => el.remove(), 1500);
}
function openMap() {
  if (!quest) return;
  let d = document.getElementById('map') as HTMLDialogElement | null; if (!d) { d = document.body.appendChild(h('dialog', { id: 'map' })); d.addEventListener('close', () => sfx('close')); d.addEventListener('click', (e) => { if (e.target === d) d!.close(); }); }
  d.replaceChildren(
    h('div', { class: 'carthead' }, h('h2', null, l(['Your missions', 'Tumhare missions'])), h('button', { type: 'button', class: 'round', 'aria-label': t('Close'), onclick: () => d!.close() }, icon('close', 18))),
    strip(quest.legs), h('p', { class: 'now' }, h('small', null, l(['This stop', 'Yeh stop'])), quest.goal),
    h('p', { class: 'fine' }, l(['Each mission is a part of the shop. No score and no clock: go at your own pace.', 'Har mission shop ka ek hissa hai. Na score, na timer: aaram se khelo.'])));
  sfx('open'); d.showModal();
}

// ---------------- you answer ----------------
export interface Ask {
  opts: Option[]; style: string; now?: string[];
  multi?: boolean; min?: number; max?: number; optional?: boolean;
  stay?: boolean;                                   // one answer, but she tries it on first: wait for OK
  ok?: string; live?: (v: string, on: boolean, b: HTMLElement, all: string[]) => void;
  pic?: (o: Option) => Node | null;                 // a picture for this answer (the outfit rail)
}
const PAINT: Record<string, string> = { pattern: 'repeating-linear-gradient(45deg,#E6297B 0 6px,#FFB422 6px 12px,#0E8F8A 12px 18px)', rainbow: 'conic-gradient(#E6297B,#FFB422,#C9F27B,#0E8F8A,#3440C9,#E6297B)' };
/** "Studio (yoga, Pilates, dance)" reads better as a name with a small line under it. */
function words(o: Option, style: string): [string, string] {
  if (/stamp|flags/.test(style)) return o.short && o.short !== o.label ? [t(o.short), style.includes('flags') ? t(o.label) : ''] : [t(o.label), ''];
  const full = t(o.label), m = /^(.+?) \((.+)\)$/.exec(full);
  return m ? [m[1], m[2]] : [full, o.hint ? t(o.hint) : ''];
}
function button(o: Option, i: number, a: Ask) {
  const style = a.style, [name, hint] = words(o, style), b = h('button', { type: 'button', class: `opt${o.exclusive ? ' only' : ''}`, 'data-v': o.value });
  b.style.setProperty('--i', String(i)); if (i < 12) b.style.setProperty('view-transition-name', `opt${i}`);
  if (HUES[o.value]) b.dataset.hue = HUES[o.value]; if (o.color && !PAINT[o.color]) b.dataset.c = o.color; if (i < 9) b.dataset.key = String(i + 1);
  if (style.includes('stamp') && o.short) b.setAttribute('aria-label', t(o.label));
  const pic = a.pic?.(o);
  if (pic) b.append(h('i', { class: 'fig' }, pic));
  else if (o.color) b.append(h('i', { class: 'dot', style: `background:${PAINT[o.color] ?? o.color}` }));
  else if (o.icon && style.includes('posts')) b.append(h('i', { class: 'ic big' }, icon(o.icon, 26)));
  // brands get the same plain letter badge each: real logos would pull taps towards the famous ones
  else if (style.includes('tiles')) { if (!o.exclusive && o.value !== 'other') b.append(h('i', { class: 'ic letter', 'aria-hidden': 'true' }, name[0])); }
  else if (/list|pair|flags/.test(style)) { const p = answerIcon(o.value); if (p) b.append(h('i', { class: 'ic' }, p)); }
  b.append(h('span', { class: 'tx' }, name, hint ? h('small', null, hint) : null));
  if (style.includes('stamp')) b.append(h('i', { class: 'ink', 'aria-hidden': 'true' }, l(['Smashed', 'Tod diya'])));
  return b;
}
export function nope(b: Element) { b.classList.remove('nope'); void (b as HTMLElement).offsetWidth; b.classList.add('nope'); sfx('nope'); }

export async function ask(id: number, a: Ask): Promise<string[]> {
  const born = performance.now(), hold = a.multi || a.stay;
  let cur = (a.now ?? []).filter((v) => a.opts.some((o) => o.value === v));
  const bs = a.opts.map((o, i) => button(o, i, a)), min = a.min ?? (a.optional ? 0 : 1);
  const ok = h('button', { type: 'button', class: 'ok' });
  // the kind of round this is, and for a pick-several round how many are in. Price and private pages stay plain.
  const plain = a.style.includes('tags') || !!document.querySelector('#eyebrow .lock'), tally = h('b');
  const kind: L = a.style.includes('stamp') ? ['Smash round', 'Tod-phod round'] : a.style.includes('pair') ? ['This or that', 'Yeh ya woh'] : a.multi && a.max ? ['Top picks', 'Top picks'] : a.multi ? ['Mix and match', 'Mix and match'] : a.stay ? ['Try it on', 'Try karke dekho'] : ['One tap', 'Ek tap'];
  const head = plain ? null : h('div', { class: 'mode' }, h('span', null, h('i'), h('i'), h('i'), l(kind)), a.multi ? tally : null);
  let had = -1;
  const show = () => {
    if (a.multi && cur.length !== had) { had = cur.length; tally.textContent = a.max ? `${cur.length}/${a.max}` : cur.length ? `${cur.length} ${l(['in', 'ho gaye'])}` : ''; tally.classList.remove('bump'); void tally.offsetWidth; tally.classList.add('bump'); }
    bs.forEach((b, i) => { const on = cur.includes(a.opts[i].value); if (hold) b.setAttribute('aria-pressed', String(on)); else b.classList.toggle('was', on); });
    ok.disabled = cur.length < min; ok.textContent = !cur.length && a.optional ? t('Skip') : min > 1 && cur.length < min ? `${cur.length}/${min}` : a.ok ?? (a.multi && cur.length && !plain ? `${l(['Lock in', 'Lock karo'])} · ${cur.length}` : l(['That’s it', 'Ho gaya!']));
  };
  show();
  morph(() => {
    ans.className = `on ${a.style}${hold ? ' multi' : ''}${a.opts.length > 9 ? ' lots' : ''}`;
    ans.replaceChildren(...(head ? [head] : []), h('div', { class: 'opts', 'data-or': l(['or', 'ya']) }, bs), ...(hold || a.optional ? [h('div', { class: 'foot' }, ok)] : []));
    ans.scrollTop = 0; focusFirst();
  });
  return guard(id, new Promise<string[]>((res) => {
    const only = (v: string) => a.opts.find((o) => o.value === v)?.exclusive;
    bs.forEach((b, i) => {
      b.onclick = () => {
        if (performance.now() - born < 200 || ans.classList.contains('done')) return; // a tap meant for the page before
        const v = a.opts[i].value, on = !cur.includes(v); haptic(8);
        if (!hold) { cur = [v]; ans.classList.add('done'); b.classList.add('me'); sfx('tap'); toCart(b); setTimeout(() => res(cur), still ? 60 : 420); return; }
        if (!a.multi) { cur = [v]; a.live?.(v, true, b, cur); } else {
          if (on) {
            const keep = only(v) ? [] : cur.filter((x) => !only(x));
            if (a.max && keep.length >= a.max) { nope(b); announce(t('pick up to {n}').replace('{n}', String(a.max))); return; }
            cur = [...keep, v];
          } else cur = cur.filter((x) => x !== v);
          a.live?.(v, on, b, cur); if (on) toCart(b); else fromCart();
        }
        sfx('tap'); show();
      };
    });
    ok.onclick = () => { if (ok.disabled || performance.now() - born < 200) return; ok.disabled = true; haptic(8); sfx('tap'); if (a.stay && cur.length) { toCart(bs[a.opts.findIndex((o) => o.value === cur[0])] ?? ok); setTimeout(() => res(cur), still ? 60 : 380); } else res(cur); };
  }));
}

/** The tray with anything on it. `done` ends the beat. */
export function sheet<T>(id: number, style: string, build: (done: (v: T) => void) => (Node | null | false)[]): Promise<T> {
  return guard(id, new Promise<T>((res) => { const b = build(res); morph(() => { ans.className = `on sheet ${style}`; ans.replaceChildren(...b.filter(Boolean) as Node[]); ans.scrollTop = 0; focusFirst(); }); })).then((v) => { hideAnswers(); return v; });
}

export function writeText(id: number, o: { value?: string; max: number; hint: string; rows?: number }): Promise<string> {
  return sheet(id, 'write', (done) => {
    const ok = h('button', { type: 'button', class: 'ok' }), box = (o.rows ? h('textarea', { rows: o.rows }) : h('input', { type: 'text' })) as HTMLInputElement;
    box.maxLength = o.max; box.placeholder = o.hint; box.value = o.value ?? ''; box.setAttribute('aria-label', o.hint);
    const count = h('small', { class: 'fine count' }), label = () => { ok.textContent = box.value.trim() ? l(['That’s it', 'Ho gaya!']) : t('Skip'); count.textContent = o.rows ? `${box.value.length}/${o.max}` : ''; };
    box.oninput = label; label(); ok.onclick = () => done(box.value.trim());
    if (!o.rows) box.onkeydown = (e) => { if (e.key === 'Enter') ok.click(); };
    return [box, o.rows ? count : null, ok];
  });
}

/** Type to filter our list. Not on it? What she typed is kept, and she is asked for the nearest city. */
export function writeCity(id: number, value = ''): Promise<string> {
  return sheet(id, 'write', (done) => {
    const list = h('div', { class: 'sugs', role: 'listbox', id: 'cities' }), ok = h('button', { type: 'button', class: 'ok' }, l(['That’s it', 'Ho gaya!']));
    const box = h('input', { type: 'text', value, maxlength: 80, placeholder: t('Start typing your city…'), autocomplete: 'off', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'cities', 'aria-label': l(['Your city or town', 'Tumhari city ya town']) });
    let at = -1;
    const pick = (c: string) => { box.value = c; shut(); sfx('tap'); ok.disabled = false; done(c); };
    const shut = () => { list.replaceChildren(); box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant'); at = -1; };
    const draw = () => {
      const q = box.value.trim().toLowerCase(); ok.disabled = q.length < 2;
      const low = (c: string) => c.toLowerCase(), hits = q ? [...CITIES.filter((c) => low(c).startsWith(q)), ...CITIES.filter((c) => !low(c).startsWith(q) && low(c).includes(q))].slice(0, 4) : [];
      shut(); if (!hits.length || (hits.length === 1 && low(hits[0]) === q)) return;
      list.append(...hits.map((c, i) => h('div', { class: 'sug', role: 'option', id: `city-${i}`, 'aria-selected': 'false', onpointerdown: (e: Event) => { e.preventDefault(); }, onclick: () => pick(c) }, c)));
      box.setAttribute('aria-expanded', 'true');
    };
    box.oninput = draw; ok.disabled = value.trim().length < 2; ok.onclick = () => done(box.value.trim());
    box.onkeydown = (e) => {
      const it = [...list.children] as HTMLElement[];
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && it.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length; it.forEach((x, i) => x.setAttribute('aria-selected', String(i === at))); box.setAttribute('aria-activedescendant', it[at].id); }
      else if (e.key === 'Enter') { if (at >= 0 && it[at]) pick(it[at].textContent!); else if (!ok.disabled) ok.click(); } else if (e.key === 'Escape') shut();
    };
    return [box, list, h('small', { class: 'fine' }, t('Don’t see your town? Pick your nearest city or district.')), ok];
  });
}

export function toast(msg: string, ms = 2200) { document.querySelector('.toast')?.remove(); const el = document.body.appendChild(h('div', { class: 'toast', role: 'status' }, msg)); setTimeout(() => el.remove(), ms); }

/** A phone keyboard covers the bottom of the page: lift the tray above it and tuck her away while typing. */
const vv = window.visualViewport;
function keyboard() {
  const kb = vv && innerHeight - vv.height > 110 && vv.scale < 1.05 ? Math.round(innerHeight - vv.height - vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--kb', `${kb}px`); document.body.classList.toggle('kb', kb > 0);
}
vv?.addEventListener('resize', keyboard); vv?.addEventListener('scroll', keyboard);

/** Buttons catch the light where the pointer is. */
addEventListener('pointermove', (e) => {
  const b = (e.target as Element | null)?.closest?.('.opt,.ok,.start,.btn') as HTMLElement | null; if (!b) return;
  const q = b.getBoundingClientRect(); b.style.setProperty('--mx', `${e.clientX - q.left}px`); b.style.setProperty('--my', `${e.clientY - q.top}px`);
}, { passive: true });

// ---------------- her trolley, and everything you can poke ----------------
/** Options that carry a colour of their own: pointing at one lights the room in it. */
const HUES: Record<string, string> = { whatsapp: 'wa', instagram: 'ig', ig_creator: 'ig', email: 'mail' };
const BRAND: Record<string, string> = { wa: '#25D366', mail: '#EA4335', ig: '#E1306C', cash: '#1FA35B' };
let branded: string | null = null, held: string | null = null;
/** Light the room in a colour that belongs to what is under the pointer; null puts the chapter's own light back. */
export function brand(b: string | null) { if (b === branded) return; branded = b; if (b) document.body.dataset.brand = b; else delete document.body.dataset.brand; tint(b ? BRAND[b] : null); paint(); }
/** The colour that stays when nothing is hovered (the kind of contact picked, say). */
export function keepBrand(b: string | null) { held = b; brand(b); }
/** The phone's own bars take the colour of the room. */
function paint() { requestAnimationFrame(() => document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#0A0A0B')); }

let inCart = 0, list: () => { name: string; value: string }[] = () => [];
const badge = h('b', { 'aria-hidden': 'true' }), cartBtn = h('button', { type: 'button', class: 'round cartbtn', onclick: () => openCart() }, icon('cart', 19), badge);
const turnBtn = h('button', { type: 'button', class: 'round', onclick: () => turnRound() }, icon('turn', 19));
const tools = h('div', { id: 'tools' }, turnBtn, cartBtn), pill = h('div', { id: 'island', 'aria-hidden': 'true' });
$('scene').append(tools); document.body.append(pill);
function label() { cartBtn.setAttribute('aria-label', `${l(['Your cart', 'Tumhara cart'])}: ${inCart}`); turnBtn.setAttribute('aria-label', l(['See her from behind', 'Peeche se dekho'])); badge.textContent = inCart ? String(inCart) : ''; }
/** How many picks are in the trolley now (null: no trolley on this page), and how to list them. */
export function setCart(n: number | null, items?: () => { name: string; value: string }[]) {
  if (items) list = items; tools.hidden = n === null; inCart = n ?? 0; stageCart(n); label();
  if (n !== null && !hinted) { hinted = true; setTimeout(() => { if (!tools.hidden) island(l(['Tap her, the trolley or a shelf', 'Usse, trolley ya shelf ko tap karo']), 'turn'); }, 2200); }
}
let pillTimer = 0;
/** The little pill under the notch: it grows to say what just happened, then tucks away. */
export function island(text: string, kind = 'cart') {
  pill.replaceChildren(icon(kind, 15), h('span', null, text)); pill.classList.add('on'); clearTimeout(pillTimer); pillTimer = window.setTimeout(() => pill.classList.remove('on'), 1500);
}
/** What you picked leaves the tray and lands in her trolley. */
function toCart(from: HTMLElement) {
  if (tools.hidden) return; peek(null);
  inCart++; label(); const colour = from.dataset.c ?? getComputedStyle(document.body).getPropertyValue('--hi').trim() ?? '#F2A6BC';
  const parcel = () => drop(/^#|^rgb/.test(colour) ? colour : '#F2A6BC');
  const land = () => { if (still) parcel(); sfx('coin'); haptic(12); cartBtn.classList.remove('bump'); void cartBtn.offsetWidth; cartBtn.classList.add('bump'); island(`${l(['Added', 'Add ho gaya'])} · ${inCart}`); };
  if (still) { land(); return; }
  const a = from.getBoundingClientRect(), to = cartPoint() ?? (() => { const q = cartBtn.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })();
  const chip = document.body.appendChild(h('div', { class: 'fly', 'aria-hidden': 'true', style: `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px` }, from.querySelector('.tx')?.firstChild?.textContent ?? ''));
  const dx = to.x - (a.left + a.width / 2), dy = to.y - (a.top + a.height / 2); sfx('whoosh'); parcel();
  chip.animate([{ transform: 'translate(0,0) scale(1)', borderRadius: '14px', opacity: 1 }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 46}px) scale(.42)`, borderRadius: '40px', opacity: 1, offset: 0.55 }, { transform: `translate(${dx}px,${dy}px) scale(.08)`, borderRadius: '50%', opacity: 0.5 }], { duration: 380, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { chip.remove(); land(); };
}
function fromCart() { if (tools.hidden || !inCart) return; inCart--; label(); stageCart(inCart); sfx('out'); }
function turnRound() { sfx('turn'); haptic(8); const away = flip(); turnBtn.setAttribute('aria-pressed', String(away)); if (away) setTimeout(() => turnBtn.setAttribute('aria-pressed', 'false'), 2800); }
// the scene answers a tap: she waves, a shelf jumps, the trolley rattles and shows what is in it
onTap((what) => { haptic(8); sfx(what === 'cart' ? 'coin' : what === 'her' ? 'tap' : 'hover'); if (what === 'cart') setTimeout(openCart, 320); });
let hinted = false;
function openCart() {
  let d = document.getElementById('cartlist') as HTMLDialogElement | null; if (!d) { d = document.body.appendChild(h('dialog', { id: 'cartlist' })); d.addEventListener('close', () => sfx('close')); d.addEventListener('click', (e) => { if (e.target === d) d!.close(); }); }
  const items = list();
  d.replaceChildren(
    h('div', { class: 'carthead' }, h('h2', null, l(['Your cart', 'Tumhara cart'])), h('button', { type: 'button', class: 'round', 'aria-label': t('Close'), onclick: () => d!.close() }, icon('close', 18))),
    items.length ? h('ul', { class: 'cartitems' }, items.map((x, i) => h('li', { style: `--i:${i}` }, h('small', null, x.name), h('span', null, x.value)))) : h('p', null, l(['Nothing yet. Every answer you pick lands here.', 'Abhi khaali hai. Jo bhi chunogi, yahan aayega.'])),
    h('p', { class: 'fine' }, l(['These are your answers so far. Use the back arrow to change one.', 'Yeh tumhare ab tak ke answers hain. Badalna ho toh back arrow use karo.'])));
  sfx('open'); d.showModal();
}

// what the pointer is over: a quiet tick, a lean towards it, and a colour if it has one
let over: Element | null = null;
addEventListener('pointerover', (e) => {
  if (e.pointerType === 'touch') return;
  const b = (e.target as Element | null)?.closest?.('.opt,.btn,.ok,.start,.round,.sug') ?? null; if (b === over) return; over = b;
  if (!b || (b as HTMLButtonElement).disabled) { brand(held); peek(null); return; }
  const money = !!b.closest('.tags'); sfx(money ? 'cash' : 'hover');
  brand((b as HTMLElement).dataset.hue ?? (money ? 'cash' : held));
  peek(b.classList.contains('opt') && !b.classList.contains('sel') ? ((c) => (/^#|^rgb/.test(c) ? c : '#F2A6BC'))((b as HTMLElement).dataset.c ?? '') : null);
  if (b.classList.contains('opt')) { const q = b.getBoundingClientRect(); nudge(((q.left + q.width / 2) / innerWidth - 0.5) * 0.9); }
}, { passive: true });
// a keyboard: 1-9 pick an answer, Enter moves on, the arrows turn her, C opens the cart
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA)$/.test((e.target as Element).tagName)) return;
  if (/^[1-9]$/.test(e.key)) ans.querySelector<HTMLElement>(`.opt[data-key="${e.key}"]`)?.click();
  else if (e.key === 'Enter' && !(e.target as Element).closest('button')) ans.querySelector<HTMLButtonElement>('.ok:not(:disabled)')?.click();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') nudge(e.key === 'ArrowLeft' ? -2.4 : 2.4);
  else if (e.key.toLowerCase() === 'c' && !tools.hidden) openCart();
  else if (e.key.toLowerCase() === 'r' && !tools.hidden) turnRound();
});
setCart(null);
