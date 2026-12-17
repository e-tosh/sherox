/** Talking and answering: her words, your replies, and where both sit so that neither ever covers her face. */
import { lang, t } from '../i18n';
import { sfx, voice } from '../sfx';
import { CITIES } from '../survey/engine';
import type { Option } from '../survey/types';
import { h, haptic } from '../ui/dom';
import { answerIcon, icon } from '../ui/icons';
import { cam, out, still, wide } from './stage';
import { thing } from './places';

/** A line in English and Hinglish. A plain string is looked up in i18n/hinglish.json. *stars* mark the question itself. */
export type L = readonly [string, string] | string;
export const l = (x: L) => (typeof x === 'string' ? t(x) : x[lang() === 'hi' ? 1 : 0]);

const $ = (id: string) => document.getElementById(id)!;
export const bubble = $('say'), ans = $('ans');
const line = $('line'), sub = $('sub');

// ---------------- one turn at a time ----------------
let turn = 0;
/** She went back, or another tab moved on: whatever the scene was still doing is dropped. */
export class Left extends Error {}
export const newTurn = () => { cam.talking = false; rush = () => {}; return ++turn; };
export const guard = <T>(id: number, p: Promise<T>) => p.then((v) => { if (id !== turn) throw new Left(); return v; });
export const wait = (id: number, ms: number) => guard(id, new Promise<void>((r) => setTimeout(r, ms)));
export const hideAnswers = () => { ans.className = ''; ans.replaceChildren(); };
export const hush = () => { bubble.className = ''; hideAnswers(); };
export const announce = (msg: string) => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = msg; }, 60); };

let keys = false;   // using a keyboard: move the focus along with the story
addEventListener('keydown', () => { keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true);
const focusFirst = () => { if (keys) ans.querySelector<HTMLElement>('button:not(:disabled),input,textarea')?.focus({ preventScroll: true }); };

// ---------------- she speaks ----------------
let rush = () => {};
export const hurry = () => { if (!cam.talking) return false; rush(); return true; };
/** The whole sentence is laid out first and then uncovered, so lines never jump while she talks. */
export async function speak(id: number, text: L, under: L = '', him = false) {
  const full = l(text), small = under && l(under);
  $('who').textContent = t('Your twin'); bubble.className = him ? 'on him' : 'on'; bubble.classList.toggle('long', full.length > 105);
  announce(`${full.replaceAll('*', '')} ${small}`);
  const all: HTMLElement[] = []; line.replaceChildren();
  for (const part of full.split(/(\*[^*]+\*)/).filter(Boolean)) {
    const key = part.startsWith('*'), box = key ? line.appendChild(h('b')) : line;
    for (const word of (key ? part.slice(1, -1) : part).split(/(\s+)/)) {
      if (!word.trim()) { box.append(word); continue; }
      const w = box.appendChild(h('span', { class: 'w' }));
      w.textContent = word; all.push(w);
    }
  }
  sub.textContent = small; sub.className = '';
  cam.talking = true; let fast = still; rush = () => { fast = true; };
  for (let i = 0; i < all.length; i++) {
    const c = all[i].textContent!; all[i].className = 'w v';
    if (fast) continue;
    voice((him ? 230 : 420) + (c.charCodeAt(0) % 9) * 14);
    await wait(id, /[.?!,…:]$/.test(c) && i < all.length - 1 ? 130 : 48);
  }
  cam.talking = false; rush = () => {}; sub.className = 'v';
}

// ---------------- you answer ----------------
export interface Ask {
  opts: Option[]; style: string; now?: string[];
  multi?: boolean; min?: number; max?: number; optional?: boolean;
  stay?: boolean;                                   // one answer, but she tries it on first: wait for OK
  ok?: string; live?: (v: string, on: boolean, b: HTMLElement, all: string[]) => void;
}
const PAINT: Record<string, string> = { pattern: 'repeating-linear-gradient(45deg,#c65f3a 0 6px,#f2c14e 6px 12px,#6f9d80 12px 18px)', rainbow: 'conic-gradient(#c65f3a,#f2c14e,#6f9d80,#2e5f8a,#c65f3a)' };
/** "Studio (yoga, Pilates, dance)" reads better as a name with a small line under it. */
function words(o: Option, style: string): [string, string] {
  if (style.includes('crates')) return [t(o.short ?? o.label), ''];
  if (style.includes('flags')) return o.short && o.short !== o.label ? [t(o.short), t(o.label)] : [t(o.label), ''];
  const full = t(o.label), m = /^(.+?) \((.+)\)$/.exec(full);
  return m ? [m[1], m[2]] : [full, o.hint ? t(o.hint) : ''];
}
function button(o: Option, i: number, style: string) {
  const [name, hint] = words(o, style), b = h('button', { type: 'button', class: `opt${o.exclusive ? ' only' : ''}`, 'data-v': o.value });
  b.style.setProperty('--i', String(i));
  if (style.includes('crates') && o.short) b.setAttribute('aria-label', t(o.label));
  if (o.color) b.append(h('i', { class: 'dot', style: `background:${PAINT[o.color] ?? o.color}` }));
  else if (o.icon && /blocks|posts/.test(style)) b.append(h('i', { class: 'ico' }, icon(o.icon, 26)));
  else if (/stack|wrap|signs|pair/.test(style)) { const p = answerIcon(o.value); if (p) { b.classList.add('pic'); b.append(h('i', { class: 'ic' }, p)); } }
  // brands get the same plain letter badge each: real logos would pull taps towards the famous ones
  else if (style.includes('tiles') && !o.exclusive && o.value !== 'other') { b.classList.add('pic'); b.append(h('i', { class: 'ic', 'aria-hidden': 'true' }, name[0])); }
  b.append(h('span', null, name, hint ? h('small', null, hint) : null));
  return b;
}
export function nope(b: Element) { b.classList.remove('nope'); void (b as HTMLElement).offsetWidth; b.classList.add('nope'); sfx('nope'); }

export async function ask(id: number, a: Ask): Promise<string[]> {
  const born = performance.now(), hold = a.multi || a.stay, apart = a.style.includes('crates') ? a.opts.filter((o) => o.exclusive) : [];
  let cur = (a.now ?? []).filter((v) => a.opts.some((o) => o.value === v));
  const bs = a.opts.map((o, i) => button(o, i, a.style)), min = a.min ?? (a.optional ? 0 : 1);
  const ok = h('button', { type: 'button', class: 'ok' });
  const show = () => {
    bs.forEach((b, i) => { const on = cur.includes(a.opts[i].value); if (hold) b.setAttribute('aria-pressed', String(on)); else b.classList.toggle('was', on); });
    ok.disabled = cur.length < min; ok.textContent = !cur.length && a.optional ? t('Skip') : min > 1 && cur.length < min ? `${cur.length}/${min}` : a.ok ?? l(['That’s it', 'Ho gaya!']);
  };
  show();
  ans.className = `on ${a.style}${hold ? ' multi' : ''}${a.opts.length > 9 ? ' lots' : ''}`;
  ans.replaceChildren(...bs.filter((_, i) => !apart.includes(a.opts[i])), ...(hold || a.optional ? [h('div', { class: 'foot' }, ...bs.filter((_, i) => apart.includes(a.opts[i])), ok)] : []));
  ans.scrollTop = 0; focusFirst();
  return guard(id, new Promise<string[]>((res) => {
    const only = (v: string) => a.opts.find((o) => o.value === v)?.exclusive;
    bs.forEach((b, i) => {
      b.onclick = () => {
        if (performance.now() - born < 200 || ans.classList.contains('done')) return; // a tap meant for the screen before
        const v = a.opts[i].value, on = !cur.includes(v); haptic(8);
        if (!hold) { cur = [v]; ans.classList.add('done'); b.classList.add('me'); sfx('tap'); setTimeout(() => res(cur), still ? 60 : 260); return; }
        if (!a.multi) { cur = [v]; a.live?.(v, true, b, cur); } else {
          if (on) {
            const keep = only(v) ? [] : cur.filter((x) => !only(x));
            if (a.max && keep.length >= a.max) { nope(b); announce(t('pick up to {n}').replace('{n}', String(a.max))); return; }
            cur = [...keep, v];
          } else cur = cur.filter((x) => x !== v);
          a.live?.(v, on, b, cur);
        }
        sfx('tap'); show();
      };
    });
    ok.onclick = () => { if (ok.disabled || performance.now() - born < 200) return; ok.disabled = true; haptic(8); sfx('tap'); res(cur); };
  }));
}

/** A sheet of paper with anything in it. `done` ends the beat. */
export function sheet<T>(id: number, style: string, build: (done: (v: T) => void) => (Node | null | false)[]): Promise<T> {
  return guard(id, new Promise<T>((res) => { const b = build(res); ans.className = `on sheet ${style}`; ans.replaceChildren(...b.filter(Boolean) as Node[]); ans.scrollTop = 0; focusFirst(); })).then((v) => { hideAnswers(); return v; });
}

export function writeText(id: number, o: { value?: string; max: number; hint: string; rows?: number }): Promise<string> {
  return sheet(id, 'write', (done) => {
    const ok = h('button', { type: 'button', class: 'ok' }), box = (o.rows ? h('textarea', { rows: o.rows }) : h('input', { type: 'text' })) as HTMLInputElement;
    box.maxLength = o.max; box.placeholder = o.hint; box.value = o.value ?? ''; box.setAttribute('aria-label', o.hint);
    const label = () => { ok.textContent = box.value.trim() ? l(['That’s it', 'Ho gaya!']) : t('Skip'); };
    box.oninput = label; label(); ok.onclick = () => done(box.value.trim());
    if (!o.rows) box.onkeydown = (e) => { if (e.key === 'Enter') ok.click(); };
    return [box, ok];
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
    return [list, box, h('small', { class: 'fine' }, t('Don’t see your town? Pick your nearest city or district.')), ok];
  });
}

export function toast(msg: string, ms = 2200) { document.querySelector('.toast')?.remove(); const el = document.body.appendChild(h('div', { class: 'toast', role: 'status' }, msg)); setTimeout(() => el.remove(), ms); }

// ---------------- where everything sits ----------------
let placed = '', frameNo = 0;
/** Runs every frame: tells the page where she stands, and tells the camera how low her head must stay. */
export function layout() {
  if (frameNo++ % 2) return;      // measuring the page is slow; every other picture is enough
  const k = out.px, w = wide(), on = bubble.classList.contains('on'), top = /signs|blocks|crates/.test(ans.className) && ans.classList.contains('on');
  const under = on ? bubble.offsetTop + bubble.offsetHeight + 16 : 90, sp = cam.actors[cam.speaker], n = cam.actors.length, front = cam.shot === 'front', four = n === 4 && cam.speaker < 0;
  if (w) {   // four of her: heads below the bubble, but never so low that the names under their feet leave the screen
    const name = four ? ans.querySelector<HTMLElement>('.opt span')?.offsetHeight ?? 48 : 0;
    cam.clear = on && front && four ? Math.min(under - 8, innerHeight - name - 134 * k - 6) : 0;
  } else if (on) cam.clear = under + (top ? ans.offsetHeight + 10 : 0);
  cam.floor = !w && front && cam.near < 0.3 && ans.classList.contains('sheet') ? innerHeight - ans.offsetHeight - 40 : 0;
  const reach = front ? Math.max(0, ...cam.actors.map((a) => (a.tx ?? a.x) - cam.shift).filter((x) => x < 90)) : 0;
  const gap = cam.thing && front ? 38 + thing(cam.thing).width : reach + (n > 1 ? 34 : 38);
  const beside = Math.max(38 * k, Math.min(gap * k, innerWidth - out.mid - 300));   // always leave room for the answers
  const tail = Math.round(out.mid + (sp && front ? sp.x - cam.shift : 0) * k - bubble.offsetLeft), more = !ans.classList.contains('signs') && ans.scrollHeight - ans.clientHeight - ans.scrollTop > 12;
  const vv = visualViewport, kb = vv && innerHeight - vv.height > 110 && vv.scale < 1.05 ? Math.round(innerHeight - vv.height - vv.offsetTop) : 0;
  const key = [k, tail, out.mid, out.feet, under, cam.shot, w, n, beside, more, kb, innerWidth].join();
  if (key === placed) return;
  placed = key; const r = document.documentElement.style;
  for (const [name, v] of [['--col', 52 * k], ['--mid', out.mid], ['--feet', out.feet], ['--px', k], ['--under', under], ['--tail', tail], ['--gap', beside], ['--chin', out.feet - 73 * k], ['--kb', kb]] as const) r.setProperty(name, `${v}px`);
  document.body.className = `${w ? 'wide' : 'tall'} ${cam.shot}${four ? ' four' : ''}${more ? ' more' : ''}${kb ? ' kb' : ''}`;
}
