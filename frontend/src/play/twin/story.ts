/**
 * The game from title page to story card. Every screen of backend/survey/survey.v1.json is one or more pages here:
 * which chapter colour it wears, what it asks, and how you answer. Option values and their order always come from that file.
 */
import { api, ApiError, type LiveOut } from '../api';
import { lang, t } from '../i18n';
import { sfx } from '../sfx';
import { REF, store } from '../state';
import { assignPersona, fieldsFor, nextId, optionLabel, progress, screen, SURVEY } from '../survey/engine';
import type { Field, Option } from '../survey/types';
import { h, haptic } from '../ui/dom';
import { icon } from '../ui/icons';
import { FACTS, MILESTONES, PRAISE, QUIET, ACT, FEEL, QUIPS } from './cheer';
import { allyCard, FIELD, toBlob, twinCard } from './card';
import type { Hair, Look, Who } from './figure';
import { intro } from './intro';
import { cinema, pace, shot } from './stage';
import { act, aim, announce, ask, cast, emote, postcard, confetti, guard, hideAnswers, hop, keepBrand, l, Left, mission, morph, newTurn, page, quip, setCart, sheet, shout, stamp, strip, toast, wait, writeCity, writeText, type Actor, type L, type Leg, type Tone } from './ui';

const $ = (id: string) => document.getElementById(id)!;
const A = () => store.s.answers;
const ally = () => A().q1_mode === 'ally', young = () => A().q2_age === 'u18';

// ---------------- the people ----------------
const LOOKS = ['covered', 'athleisure', 'classic', 'studio'] as const;
/** SHE ROX is women-only: on the ally quest the figure is the woman he is shopping for, never a man. */
const HIM: Who = { look: 'man', hair: 'short', skin: 's4' };   // the men's side quest: his own character
const FRIEND: Who = { look: 'covered', hair: 'hijab', skin: 's5', tint: 'pastels' };
const GIRL: Who = { look: 'studio', hair: 'ponytail', skin: 's3', tint: 'bold' };
const WOMEN: Record<string, Who> = { partner: GIRL, sister: { look: 'covered', hair: 'braid', skin: 's4', tint: 'mix' }, mother: { look: 'mother', hair: 'low', skin: 's3' }, friend: { look: 'athleisure', hair: 'bun', skin: 's5', tint: 'pastels' } };
const FRIENDS: Who[] = [{ look: 'athleisure', hair: 'bun', skin: 's2', tint: 'pastels' }, { look: 'covered', hair: 'hijab', skin: 's5', tint: 'bold' }];
let trying: Look | null = null;        // Free Wardrobe: only for fun, never an answer
const me = (): Who => { const a = A(), c = a.q17_colours; return { look: trying ?? (LOOKS.includes(a.q12_vibe) ? a.q12_vibe : 'athleisure'), hair: (a.av_hair as Hair) ?? 'ponytail', skin: a.av_skin, tint: c?.[c.length - 1] }; };
const hero = () => (ally() ? HIM : me());
const crew = () => ((A().m1_women ?? []) as string[]).map((v) => WOMEN[v]).filter(Boolean);

// ---------------- chapters: a colour and a name, for finding your way only ----------------
const CHAPTER: Record<string, { tone: Tone; name: L }> = {
  you: { tone: 'sun', name: ['You', 'Tum'] }, move: { tone: 'move', name: ['Move', 'Move'] }, wear: { tone: 'wear', name: ['Wear', 'Style'] },
  spend: { tone: 'calm', name: ['Spend', 'Kharcha'] }, crew: { tone: 'crew', name: ['Crew', 'Squad'] },
  gift: { tone: 'wear', name: ['Gifting', 'Gifting'] }, home: { tone: 'calm', name: ['At home', 'Ghar pe'] }, bonus: { tone: 'crew', name: ['Bonus round', 'Bonus round'] },
};
const AT: Record<string, string> = {
  S01: 'you', S01b: 'you', S02: 'you', S03: 'you', S03b: 'you', S05: 'move', S07A: 'move', S08A: 'move', S06B: 'move', S07B: 'move',
  S09: 'wear', S10: 'wear', S10b: 'wear', S11: 'wear', S12: 'wear', S12b: 'wear', S12c: 'wear', S13: 'wear', S13RH: 'wear',
  S14: 'spend', S16: 'spend', S17a: 'spend', S17: 'spend', S17b: 'spend', S17c: 'spend', S18: 'crew', S20: 'bonus', S21: 'bonus',
  M1: 'you', M2: 'gift', M3: 'spend', M4: 'gift', M5: 'home', M6: 'spend', M7: 'crew',
};
const ORDER = ['you', 'move', 'wear', 'spend', 'crew'];

// ---------------- missions: each part of the shop is one, and every question is a stop on it ----------------
/**
 * A mission groups the screens of one part of the shop under a goal. The order of the screens is still the survey file's:
 * a mission never moves a question, hides one or hints at an answer. There is no score, level or clock.
 */
interface Mission { key: string; name: L; brief: L; at: string[] }
const QUESTS: Mission[] = [
  { key: 'twin', name: ['Build your twin', 'Apni twin banao'], brief: ['Before she can shop, she has to be you. *Mission one: make her yours.*', 'Shopping se pehle use tum jaisa banna hai. *Mission one: use apna banao.*'], at: ['S02', 'S03', 'S03b'] },
  { key: 'move', name: ['Find her move', 'Uska move dhoondo'], brief: ['Next, the training floor. *Show her how you really move.*', 'Ab training floor. *Use dikhao tum asal mein kaise move karti ho.*'], at: ['S05', 'S07A', 'S08A', 'S06B', 'S07B'] },
  { key: 'wear', name: ['Style the fit', 'Fit style karo'], brief: ['Into the fitting rooms. *Dress her the way you dress.*', 'Chalo fitting room. *Use waise taiyaar karo jaise tum hoti ho.*'], at: ['S09', 'S10', 'S10b', 'S11', 'S12', 'S12b', 'S12c', 'S13', 'S13RH'] },
  { key: 'spend', name: ['Price check', 'Price check'], brief: ['On to the till. *Tell her how you shop and what you pay.*', 'Ab billing counter. *Batao tum kaise shop karti ho aur kitna deti ho.*'], at: ['S14', 'S16', 'S17a', 'S17', 'S17b', 'S17c'] },
  { key: 'crew', name: ['Find your crew', 'Apna crew dhoondo'], brief: ['Last stop, the meet-up corner. *Someone is waiting for you.*', 'Last stop, meet-up corner. *Koi tumhara wait kar raha hai.*'], at: ['S18'] },
];
const ALLY_QUESTS: Mission[] = [
  { key: 'people', name: ['Pick your people', 'Apne log chuno'], brief: ['Today you shop for her. *Mission one: tell me who she is.*', 'Aaj tum uske liye shopping kar rahe ho. *Mission one: batao woh kaun hai.*'], at: ['M1'] },
  { key: 'gift', name: ['The gift run', 'Gift run'], brief: ['Down the gifting aisle. *What gets a gift into the trolley?*', 'Gifting aisle mein chalo. *Trolley mein gift kab aata hai?*'], at: ['M2', 'M3', 'M4'] },
  { key: 'home', name: ['Back home', 'Ghar ki baat'], brief: ['One stop at home. *What gets in her way?*', 'Ek stop ghar pe. *Unke raaste mein kya aata hai?*'], at: ['M5'] },
  { key: 'brands', name: ['Brand check', 'Brand check'], brief: ['Last aisle, the brand wall. *Whose name do you trust?*', 'Last aisle, brand wall. *Kis naam pe trust hai?*'], at: ['M6', 'M7'] },
];
const BONUS: Mission = { key: 'bonus', name: ['Bonus mission', 'Bonus mission'], brief: ['One more lap, only if you like. *The bonus mission.*', 'Ek aur round, mann ho toh. *Bonus mission.*'], at: ['S20', 'S21'] };
/** The goal of each stop, one per page of its screen. It names the task and never an answer. */
const STOP: Record<string, L[]> = {
  S02: [['Match her skin tone', 'Uska skin tone match karo'], ['Give her your hair', 'Use apne jaise baal do']], S03: [['Set her age', 'Uski age set karo'], ['Set her home town', 'Uska sheher set karo']], S03b: [['Describe her town', 'Uski jagah kaisi hai, batao']],
  S05: [['Log how often she moves', 'Kitni baar move karti hai, likho']], S07A: [['Pack her routine', 'Uska routine pack karo']], S08A: [['Choose her training spot', 'Uski workout ki jagah chuno']], S06B: [['Name what gets in the way', 'Raaste mein kya aata hai, batao']], S07B: [['Find her starting spark', 'Uska starting spark dhoondo']],
  S09: [['Choose her outfit', 'Uska outfit chuno']], S10: [['Set her coverage', 'Uska coverage set karo']], S10b: [['Say what decides it', 'Yeh kis se decide hota hai, batao']], S11: [['Paint her colours', 'Uske colours bharo']], S12: [['Smash three pet peeves', 'Teen pet peeves tod do']],
  S12b: [['A private stop', 'Ek private stop']], S12c: [['A private stop', 'Ek private stop']], S13: [['Plant two green flags', 'Do green flags lagao'], ['Plant one red flag', 'Ek red flag lagao']], S13RH: [['Fix the glitch', 'Glitch theek karo']],
  S14: [['Take her outside', 'Use bahar le chalo'], ['Check her size', 'Uska size check karo']], S16: [['Write the first tag', 'Pehla tag likho'], ['Tag the sports bra', 'Sports bra ka tag likho'], ['Tag the leggings', 'Leggings ka tag likho'], ['Tag the matching set', 'Matching set ka tag likho']],
  S17a: [['Say who pays', 'Kaun pay karta hai, batao']], S17: [['Mark where she shops', 'Kahan shop karti hai, mark karo'], ['Say what earns trust', 'Trust kaise banta hai, batao']], S17b: [['Open her cupboard', 'Uski almari kholo']], S17c: [['Write her wish list', 'Uski wishlist likho']],
  S18: [['Answer the invite', 'Invite ka jawab do']], S20: [['Stop the scroll', 'Scroll roko'], ['Name a favourite', 'Ek favourite batao']], S21: [['Say the honest thing', 'Dil ki baat bolo'], ['Tell us how you got here', 'Yahan kaise pahunche, batao'], ['Claim early access', 'Early access lo']],
  M1: [['Choose who she is', 'Woh kaun hai, chuno'], ['Set your age', 'Apni age set karo'], ['Set your home town', 'Apna sheher set karo']], M2: [['Say what stops a gift', 'Gift kyun rukta hai, batao']], M3: [['Write the gift budget', 'Gift ka budget likho']],
  M4: [['Say what makes it a gift', 'Gift kab banta hai, batao']], M5: [['Name what holds them back', 'Unhe kya rokta hai, batao']], M6: [['Mark the brands you trust', 'Trusted brands mark karo']], M7: [['Vote on a men’s line', 'Men’s line pe vote karo']],
};
const quests = () => (ally() ? ALLY_QUESTS : QUESTS);
const questOf = (id: string): Mission | null => (BONUS.at.includes(id) ? BONUS : quests().find((m) => m.at.includes(id)) ?? null);
const briefed = new Set<string>(), cleared = new Set<string>();
/** The stops of a mission on this player's own route, in the survey's order. */
function stopsOf(m: Mission): string[] {
  const out: string[] = []; let id: string | null = m.at.find((x) => store.s.history.includes(x)) ?? m.at[0];
  while (id && m.at.includes(id) && !out.includes(id)) { out.push(id); const sc = screen(id); let n: string | null = nextId(sc, A()) ?? (sc.next && typeof sc.next !== 'string' ? sc.next[sc.next.length - 1].to : null); if (young()) while (n && SKIP_YOUNG.includes(n)) n = 'S13'; id = n; }
  return out;
}
const legs = (m: Mission): Leg[] => (m === BONUS ? [{ name: l(m.name), state: 'now' as const }] : quests().map((x, i, all) => ({ name: l(x.name), state: x === m ? 'now' as const : i < all.indexOf(m) || cleared.has(x.key) ? 'done' as const : 'next' as const })));
const tag = (m: Mission): L => { const all = quests(), i = all.indexOf(m); return i < 0 ? ['Bonus', 'Bonus'] : [`Mission ${i + 1}/${all.length}`, `Mission ${i + 1}/${all.length}`]; };
/** The tracker over the scene: which mission, and the goal of the stop she is at. */
function track() {
  const id = store.current, m = questOf(id); if (!m || !STOP[id]) { mission(null); return; }
  const all = stopsOf(m), at = Math.max(0, all.indexOf(id));
  mission({ label: l(tag(m)), name: l(m.name), goal: l(STOP[id][Math.min(beat, STOP[id].length - 1)]), stop: at, stops: all.length, legs: legs(m) });
}
/** The mission card: where she is headed and why. It moves on by itself; its time is not counted as time on a question. */
async function brief(id: number, m: Mission) {
  store.recordDwell();
  try {
    hideAnswers(); sfx('flag'); mission(null); const n = stopsOf(m).length;
    turnTo(m.brief, { eyebrow: [`${l(tag(m))} · ${l(m.name)}`, `${l(tag(m))} · ${l(m.name)}`], sub: [`${n} ${n === 1 ? 'stop' : 'stops'} · no score, no clock`, `${n} ${n === 1 ? 'stop' : 'stops'} · na score, na timer`], who: [hero()] }); mission(null);
    await sheet<void>(id, 'bare brief', (done) => { const go = h('button', { type: 'button', class: 'ok auto', onclick: () => { sfx('start'); haptic(10); done(); } }, l(['Start mission', 'Mission shuru'])); setTimeout(done, 3000); return [strip(legs(m)), go]; });
  } finally { store.resumeClock(); }
}
/** The mission is done: its stamp, before the next card. */
async function clear(id: number, m: Mission) {
  store.recordDwell();
  try { hideAnswers(); aim(false); stamp(l(['Mission complete', 'Mission complete!']), l(m.name)); await wait(id, 1350); } finally { store.resumeClock(); }
}
interface Turn { sub?: L; tone?: Tone; lock?: boolean; eyebrow?: L; who?: Actor[] }
/** Turn the page: her on the stage, the chapter's colour, the words. */
function turnTo(says: L, o: Turn = {}) {
  const ch = CHAPTER[AT[store.current] ?? 'you'];
  cast(o.who ?? [hero()], l(['Your twin', 'Tumhari twin']));
  page({ tone: o.tone ?? ch.tone, eyebrow: l(o.eyebrow ?? ch.name), says, sub: o.sub, lock: o.lock, word: o.tone === 'win' ? 'SHE ROX' : l(ch.name) });
  morph(() => keepBrand(null));
  pace(!['S02', 'S09', 'S11'].includes(store.current));   // choosing her looks: she stops and turns to you
  const picks = inCart(); setCart(o.who && o.who.length > 1 ? null : picks.length, inCart);
  aim(false); if (o.tone === 'win' || o.tone === 'fact') mission(null); else track();
}
/** Everything she has picked so far, as the things in her trolley. Body-comfort answers stay private even here. */
const HUSH = ['q12b_body'];
function inCart(): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [], a = A(), seen = new Set<string>();
  for (const id of store.s.history) {
    const s = screen(id); if (seen.has(id)) continue; seen.add(id);
    for (const f of fieldsFor(s, a)) {
      const v = a[f.key]; if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
      const name = l(CHAPTER[AT[id] ?? 'you'].name), secret = HUSH.includes(f.key) || id === 'S12c';
      const say = (x: string) => { const o = f.options?.find((k) => k.value === x); return o ? t(o.short ?? o.label) : x; };
      for (const x of Array.isArray(v) ? v : [String(v)]) out.push({ name, value: secret ? l(['Private', 'Private']) : say(x) });
    }
  }
  return out;
}

// ---------------- asking ----------------
const F = (key: string): Field => { for (const s of SURVEY.screens) for (const f of s.fields ?? []) if (f.key === key && (s.id === store.current || s.id !== 'M1' || ally())) return f; throw new Error(key); };
const have = (key: string): string[] => { const v = A()[key]; return Array.isArray(v) ? v : v ? [v] : []; };
const ALL: L = ['Pick all that apply', 'Jo jo sahi hai, sab select karo'];
interface Q extends Turn { style: string; stay?: boolean; live?: (v: string, on: boolean, b: HTMLElement, all: string[]) => void; opts?: Option[]; field?: Field; pic?: (o: Option) => Node | null }
/** Ask it, take the answer, save it exactly as the survey file spells it. */
async function q(id: number, key: string, says: L, o: Q): Promise<string[]> {
  const f = o.field ?? F(key);
  hideAnswers(); turnTo(says, { ...o, sub: o.sub ?? (f.max ? t('pick up to {n}').replace('{n}', String(f.max)) : f.multi ? ALL : f.required ? '' : t('Optional')) });
  aim(!!questOf(store.current) && o.style !== 'tags' && !o.lock);   // price and private pages stay plain: no marker to chase
  const v = await ask(id, { opts: o.opts ?? f.options!, style: o.style, now: have(key), multi: f.multi, max: f.max, optional: !f.required, stay: o.stay, live: o.live, pic: o.pic });
  if (v.length || A()[key] !== undefined) store.set(key, f.multi ? v : v[0] ?? null);
  const other = f.options?.find((x) => x.other && v.includes(x.value));
  if (other?.other) { hideAnswers(); turnTo(['Tell me more? *What is it?*', 'Achha? *Batao na, kya?*'], { ...o, sub: t('optional') }); store.set(other.other, await writeText(id, { value: A()[other.other], max: 120, hint: t('Tell us (optional)') })); }
  hideAnswers(); const last = v[v.length - 1] ?? '', line = o.lock ? undefined : QUIPS[key]?.[last], feel = o.lock ? undefined : FEEL[key]?.[last];
  if (!praise(!!line) && line) setTimeout(() => quip([line[0], line[1]], line[2], feel), 260);
  else if (feel) setTimeout(() => { if (feel[0]) act(feel[0]); emote(feel[1]); }, 260);   // a milestone outranks her one-liner
  return v;
}
let answered = 0, reached = 0, milestone: L = '';
/** A word of praise or a milestone, the same whatever was answered. True if something was said. */
function praise(spoken = false): boolean {
  if (QUIET.includes(store.current) || store.current === 'S13RH') return false;
  const big = !!milestone, says = milestone || (answered % 3 === 2 ? PRAISE[Math.floor(answered / 3) % PRAISE.length] : ''); answered++; if (spoken && !big) return false; milestone = ''; if (!says) return false;
  shout(says, big); hop(); if (big) sfx('flag'); return true;
}
const told = new Set<string>();
/** "Did you know?" or a little reminder, on a page of its own. Its time is not counted as time spent on a question. */
async function story(id: number, after: string) {
  const f = FACTS[after]; if (!f || told.has(after)) return; told.add(after); store.recordDwell();
  try {
    hideAnswers(); sfx('flag');
    turnTo(f.says, { tone: 'fact', eyebrow: f.pep ? ['Little reminder', 'Ek baat yaad rakhna'] : ['Did you know?', 'Pata hai tumhe?'], who: [{ ...hero(), pose: 'cheer' }] });
    await sheet<void>(id, 'bare', (done) => [h('button', { type: 'button', class: 'ok', onclick: () => { sfx('tap'); haptic(8); done(); } }, l(f.ok))]);
  } finally { store.resumeClock(); }
}
/** She puts something on as you tap. */
const dress = () => { cast([me()], l(['Your twin', 'Tumhari twin'])); hop(); };

// ---------------- the pages ----------------
type Step = (id: number) => Promise<void>;
const duo = (): Actor[] => [{ ...GIRL, hair: (A().av_hair as Hair) ?? 'ponytail', skin: A().av_skin ?? 's3', pose: 'wave' }, FRIEND];
const CITY: L[] = [['And where is home? *Which city or town do you live in?*', 'Aur tum rehti kahan ho? *City ya town ka naam batao!*'], ['*Which city do you live in?*', '*Tum kaunsi city mein rehte ho?*']];
const city: Step = async (id) => {
  turnTo(CITY[ally() ? 1 : 0]); const town = await writeCity(id, A().q3_city ?? ''); store.set('q3_city', town); hideAnswers();
  store.recordDwell(); try { await wait(id, postcard(town)); } finally { store.resumeClock(); }   // her city's postcard: not time spent on a question
};
const HONEST: L = ['Honest prices', 'Sach wala price'];
const price = (key: string, says: L): Step => async (id) => { await q(id, key, says, { style: 'tags', eyebrow: HONEST }); };
const PRIVATE: L = ['Pick all that apply. Private, never on your card.', 'Jo jo sahi hai, sab select karo. Private hai, card pe nahi aayega.'];

const STEPS: Record<string, Step[]> = {
  S00: [title],
  S01b: [async (id) => { await q(id, 'q0_length', ['Your call. *Quick or detailed?*', 'Tum batao. *Quick ya detailed?*'], { style: 'pair', sub: ['Same twin either way. Detailed tells us more about what to make.', 'Twin dono mein milegi. Detailed se humein zyada pata chalta hai ki kya banana hai.'], eyebrow: ['Your time', 'Tumhara time'] }); }],
  S01: [async (id) => {
    const v = await q(id, 'q1_mode', ['Hey, you made it! *Choose your player.*', 'Heyy, aa gaye tum! *Apna player chuno.*'], { style: 'pair', who: [duo()[0], HIM] });
    cast([v[0] === 'ally' ? HIM : { ...duo()[0], pose: 'idle' }]); hop(); await wait(id, 260);
  }],
  S02: [
    async (id) => { await q(id, 'av_skin', ['First, make me look like you. *Which skin tone is yours?*', 'Sabse pehle, mujhe apne jaisa banao! *Tumhara skin tone kaunsa hai?*'], { style: 'sw', stay: true, sub: t('She changes as you tap.'), eyebrow: ['Make your twin', 'Apni twin banao'], live: (v) => { store.set('av_skin', v); dress(); } }); },
    async (id) => {
      await q(id, 'av_hair', ['Better already. *How do you wear your hair?*', 'Haan, ab lag rahi hoon tumhari twin! *Baal kaise rakhti ho?*'], { style: 'grid', stay: true, eyebrow: ['Make your twin', 'Apni twin banao'], live: (v) => { store.set('av_hair', v); dress(); } });
      cast([{ ...me(), pose: 'wave' }]); shout(['That’s us!', 'Same to same!'], true); await wait(id, 520);
    },
  ],
  S03: [
    async (id) => { await q(id, 'q2_age', ['Now the boring bit, fast. *Your age?*', 'Ek boring sawaal, jaldi se. *Age kya hai tumhari?*'], { style: 'grid' }); },
    city,
  ],
  S03b: [async (id) => { await q(id, 'q3b_tier', ['Zoom out a little. *How would you describe the city or town you live in?*', 'Thoda zoom out karo. *Jahan tum rehti ho, woh jagah kaisi hai?*'], { style: 'list' }); }],
  S05: [async (id) => { await q(id, 'q5_freq', ['No fibbing to your own twin. *How often do you work out, walk for fitness or play a sport?*', 'Apni twin se jhooth nahi, haan? *Workout, walk ya koi sport, kitni baar ho jata hai?*'], { style: 'list' }); }],
  S07A: [async (id) => { await q(id, 'q7_activities', ['Roll call! *What’s on your routine?*', 'Attendance lagao! *Tum kya kya karti ho?*'], { style: 'grid icons', live: (v, isOn) => { if (isOn && ACT[v]) { act(ACT[v]); emote(FEEL.q7_activities[v]?.[1] ?? ''); } else if (isOn) hop(); } }); }],
  S08A: [async (id) => { await q(id, 'q8_venue', ['Pick your arena. *Where do you work out most often?*', 'Apna maidaan chuno. *Zyadatar workout kahan karti ho?*'], { style: 'list' }); }],
  S06B: [async (id) => { await q(id, 'q9_barrier', ['*No judgement — what mostly keeps you from working out?*', 'No judgement, pakka! *Workout kyun nahi ho pata, sabse bada reason kya hai?*'], { style: 'list' }); }],
  S07B: [async (id) => { await q(id, 'q10_spark', ['Okay. *What would actually help you start?*', 'Samajh gayi. *Toh start karne mein kya cheez sach mein help karegi?*'], { style: 'list' }); }],
  S09: [async (id) => {
    const v = await q(id, 'q12_vibe', ['What are we wearing? *Tap the outfit closest to real-life you.*', 'Aaj kya pehnein? *Jo outfit sabse zyada tumhare jaisa hai, us pe tap karo.*'], { style: 'rail', sub: '', who: [], eyebrow: ['Mirror moment', 'Mirror moment'], pic: (o) => shot({ ...me(), look: o.value as Look }) });
    if (v[0]) { cast([{ ...me(), pose: 'wave' }]); hop(); await wait(id, 380); }
  }],
  S10: [async (id) => { await q(id, 'q13_coverage', ['And when you work out? *What’s your preferred workout coverage?*', 'Aur workout karte time? *Kitna coverage pasand hai tumhe?*'], { style: 'list' }); }],
  S10b: [async (id) => { await q(id, 'q10b_influence', ['*When choosing how covered-up or fitted your workout clothes should be, what influences you most?*', '*Workout ke kapde kitne covered ya fitted hon, yeh sabse zyada kis baat se decide hota hai?*'], { style: 'list', tone: 'calm' }); }],
  S11: [async (id) => {
    await q(id, 'q17_colours', ['Now paint me! *Which colours do you actually wear?*', 'Ab mujhe colour karo! *Tum sach mein kaunse colours pehenti ho?*'], { style: 'sw three', live: (_v, _o, _b, all) => { store.set('q17_colours', all); dress(); } });
    cast([{ ...me(), pose: 'wave' }]); await wait(id, 320);
  }],
  S12: [peeves],
  S12b: [async (id) => { await q(id, 'q12b_body', ['Just us now. Real bodies change week to week. *Do any of these affect what feels comfortable to wear?*', 'Yeh bas tumhare aur mere beech. Body har week thodi change hoti hai. *Inme se kuch hai jo tumhare comfort ko affect karta hai?*'], { style: 'list', tone: 'calm', lock: true, sub: t('Private — never shown on your card.') }); }],
  S12c: [async (id) => { const f = fieldsFor(screen('S12c'), A())[0]; if (!f) return; await q(id, f.key, ['*What would help most on those days?*', '*Un dino sabse zyada help kis cheez se milegi?*'], { style: 'list', field: f, tone: 'calm', lock: true, sub: PRIVATE }); }],
  S13: [flagsGreen, flagRed],
  S13RH: [async (id) => {
    sfx('nope'); const f = F('attn_check'), opts = [...f.options!].map((o) => [Math.random(), o] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    await q(id, 'attn_check', ['*Whoa, a quick game glitch!* To keep me moving, ignore the other buttons and *tap Mango.*', '*Arre yaar, game atak gaya!* Mujhe chalu rakhna hai toh baaki sab chhodo aur *Mango pe tap karo.*'], { style: 'grid', opts, tone: 'glitch', eyebrow: ['Glitch', 'Glitch'] });
  }],
  S14: [
    async (id) => { await q(id, 'q11_outside', ['Out and about. *How often do you wear activewear outside a workout?*', 'Chalo, bahar ghoomte hain. *Workout ke alawa activewear kitni baar pehenti ho?*'], { style: 'list' }); },
    async (id) => { await q(id, 'q18_size', ['The eternal question. *Do you usually find your size in activewear brands?*', 'Sadiyon purana sawaal. *Activewear brands mein tumhara size mil jata hai?*'], { style: 'list' }); },
  ],
  S16: [
    price('q20_spend', ['Blank tags. You write the price. *What do you usually spend on ONE activewear piece?*', 'Tag khaali hai, price tum batao. *EK activewear piece pe normally kitna kharch karti ho?*']),
    price('q21_bra', ['*What’s a fair price for a supportive, wire-free sports bra?*', '*Achhi support wali, wire-free sports bra ka sahi price kya lagta hai?*']),
    price('q22_leggings', ['*What’s a fair price for comfortable, squat-proof leggings?*', '*Aur comfy, squat-proof leggings ka?*']),
    price('q23_coord', ['Last tag. *A fair price for a matching activewear set (top + bottom)?*', 'Last tag! *Matching set (top + bottom) ka sahi price kya hoga?*']),
  ],
  S17a: [async (id) => { await q(id, 'q17a_payer', ['*Who usually pays when you buy activewear or workout clothes?*', '*Jab activewear lete ho, toh paise usually kaun deta hai?*'], { style: 'list' }); }],
  S17: [
    async (id) => { await q(id, 'q24_channels', ['Confession time. *Where do you shop for activewear?*', 'Sach batao. *Activewear kahan se leti ho?*'], { style: 'list two' }); },
    async (id) => { await q(id, 'q26_trust', ['Somebody new opens a shop. *What makes you trust a new brand?*', 'Market mein naya brand aaya hai. *Kya dekh ke us pe trust karogi?*'], { style: 'list two' }); },
  ],
  S17b: [async (id) => { await q(id, 'q27a_wear', ['Open the cupboard. *Which brands do you currently wear or buy?*', 'Zara almari kholo! *Abhi kaunse brands pehenti ya khareedti ho?*'], { style: 'tiles' }); }],
  S17c: [async (id) => { await q(id, 'q27b_aspire', ['Now the wish list. *Which brands do you like or aspire to wear?*', 'Ab wishlist time! *Kaunse brands pasand hain, ya pehenne ka mann hai?*'], { style: 'tiles' }); }],
  S18: [async (id) => { await q(id, 'q30_meetups', ['Look who came! *Would you join free women-only fitness meet-ups in your city?*', 'Dekho kaun aaya! *Tumhari city mein free women-only fitness meet-ups hon, toh aaogi?*'], { style: 'list', who: [{ ...FRIENDS[0], pose: 'wave' }, me(), FRIENDS[1]] }); }],
  S19: [reveal],
  S20: [
    async (id) => { await q(id, 'q29_adhook', ['Scrolling, scrolling… *Which post would make you stop?*', 'Scroll, scroll, scroll… *Kaunsi post dekh ke ruk jaogi?*'], { style: 'posts', sub: t('Optional') }); },
    async (id) => { turnTo(['*Your favourite activewear brand — and why?*', '*Tumhara favourite activewear brand kaunsa hai, aur kyun?*'], { sub: t('Optional') }); await writes(id, 'q28_love', 200); },
  ],
  S21: [
    async (id) => { turnTo(['Be brutally honest. *What’s the ONE thing no activewear brand gets right for you?*', 'Ab dil ki baat bolo. *Woh EK cheez kya hai jo koi bhi activewear brand theek se nahi karta?*'], { sub: t('Optional') }); await writes(id, 'q32_honest', 400); },
    async (id) => { if (store.s.attributed) return; await q(id, 'q33_source', ['*How did you find this game?*', '*Yeh game tumhe kahan se mila?*'], { style: 'list two', sub: t('Optional') }); },
    async (id) => { if (young()) return; await lead(id); },
  ],
  M1: [
    async (id) => { await q(id, 'm1_women', ['Today I’m you. *Who would you shop for or encourage to stay active?*', 'Aaj main tum hoon! *Kiske liye shopping karoge, ya kise active rehne ko bologe?*'], { style: 'list two' }); },
    async (id) => { const w = crew(), mid = Math.floor(w.length / 2); await q(id, 'q2_age', [w.length ? 'Good company. *Your age?*' : '*Your age?*', w.length ? 'Waah, mast gang hai! *Tumhari age?*' : '*Tumhari age?*'], { style: 'grid', who: [...w.slice(0, mid), HIM, ...w.slice(mid).map((p) => ({ ...p, pose: 'wave' as const }))] }); },
    city,
  ],
  M2: [async (id) => { await q(id, 'm2_gift_friction', ['Be honest, gift-giver. *Ever gifted activewear? If not, what stops you?*', 'Sach bolna, gift-giver. *Kabhi kisi ko activewear gift kiya hai? Nahi kiya, toh kyun?*'], { style: 'list two' }); }],
  M3: [async (id) => { await q(id, 'm3_budget', ['Blank tag, real budget. *Right gifting budget for a quality activewear set?*', 'Tag khaali hai, budget real batana. *Achhe activewear set ke liye kitna theek hai?*'], { style: 'tags', eyebrow: HONEST }); }],
  M4: [async (id) => { await q(id, 'm4_features', ['*What would make you gift activewear?*', '*Kya ho toh tum activewear gift karoge?*'], { style: 'list' }); }],
  M5: [async (id) => { await q(id, 'm5_household', ['One about home. *What holds the women in your family back from fitness?*', 'Ek baat ghar ki. *Tumhari family ki women workout kyun nahi kar paati?*'], { style: 'list' }); }],
  M6: [async (id) => { await q(id, 'm6_trust', ['*Which activewear brands do you trust?*', '*Tum kaunse activewear brands pe trust karte ho?*'], { style: 'tiles', eyebrow: ['Brands', 'Brands'] }); }],
  M7: [async (id) => { await q(id, 'm7_mens_line', ['We’re launching women-first. *Interested if we ever dropped a men’s line later?*', 'Pehle hum women ke liye launch kar rahe hain. *Baad mein men’s line aayi, toh loge?*'], { style: 'list' }); }],
  MPASS: [pass],
  END: [end],
};
async function writes(id: number, key: string, max: number) { const v = await writeText(id, { value: A()[key], max, rows: 3, hint: t('Optional') }); if (v || A()[key]) store.set(key, v); hideAnswers(); }

// ---------------- her top three pet peeves: stamped out ----------------
async function peeves(id: number) {
  const v = await q(id, 'q15_peeves', ['Stamp them out! *Smash your top 3 activewear pet peeves.*', 'Chalo, hisaab barabar! *Activewear ki 3 sabse irritating cheezein tod do!*'], {
    style: 'stamp', sub: ['Tap up to 3 · tap again to undo', 'Max 3 tap karo · galti ho gayi? Phir se tap karo'], eyebrow: ['Pet peeves', 'Pet peeves'],
    live: (val, isOn, _b, all) => { if (val === 'none') return; if (isOn) { sfx('smash'); haptic(25); hop(); } announce(`${t(isOn ? 'Smashed' : 'Undone')}: ${t(optionLabel('q15_peeves', val))}. ${all.length}/3`); },
  });
  cityToast(v);
}
/** "12 women in Pune smashed this too": only real counts, never made up. */
function cityToast(v: string[]) {
  const town = String(A().q3_city ?? '').trim(), p = v.find((x) => x !== 'none'); if (!town || !p) return;
  const short = t(optionLabel('q15_peeves', p, true)), asked = performance.now();
  api.liveCity(town, p).then((r) => { if (performance.now() - asked < 2500 && r.city) toast((r.count > 0 ? t('{n} women in {city} smashed “{p}” too!').replace('{n}', String(r.count)) : t('You’re one of the first in {city} to smash “{p}”!')).replace('{city}', r.city).replace('{p}', short), 2600); }).catch(() => {});
}

// ---------------- flags: two must-haves, then maybe one she cares about least ----------------
const flagged = (): { green: string[]; red: string | null } => ({ green: [], red: null, ...(A().q16_flags ?? {}) });
const RADAR: L = ['Fabric radar', 'Fabric radar'];
async function flagsGreen(id: number) {
  const f = F('q16_flags'); hideAnswers();
  turnTo(['Two green flags. *Pick your top 2 non-negotiables.*', 'Mere paas 2 green flags hain. *Woh 2 cheezein chuno jinke bina nahi chalega.*'], { sub: ['Must-haves in anything you wear', 'Jo har outfit mein chahiye hi chahiye'], eyebrow: RADAR });
  const green = await ask(id, { opts: f.items!, style: 'list flags green', multi: true, min: 2, max: 2, now: flagged().green, live: (_v, isOn) => { if (isOn) { hop(); sfx('flag'); } } });
  const { red } = flagged(); store.set('q16_flags', { green, red: red && !green.includes(red) ? red : null }); hideAnswers();
}
async function flagRed(id: number) {
  const f = F('q16_flags'), { green, red } = flagged(); hideAnswers();
  turnTo(['And one red flag, only if you like. *Which one do you care about least?*', 'Aur ek red flag, agar mann ho. *Kaunsi cheez se tumhe sabse kam farak padta hai?*'], { sub: t('Optional'), eyebrow: RADAR });
  const v = await ask(id, { opts: f.items!.filter((o) => !green.includes(o.value)), style: 'list flags red', optional: true, stay: true, now: red ? [red] : [] });
  store.set('q16_flags', { green, red: v[0] ?? null }); hideAnswers(); praise();
}

// ---------------- the finish ----------------
const persona = () => SURVEY.personas.find((p) => p.id === store.s.persona) ?? assignPersona(A());
const url = () => `${location.origin}${import.meta.env.BASE_URL}${store.s.shareCode ? `?ref=${store.s.shareCode}` : ''}`;
const wa = (text: string, label: string) => h('a', { class: 'btn wa', 'data-hue': 'wa', href: `https://wa.me/?text=${encodeURIComponent(text.replace('{url}', url()))}`, target: '_blank', rel: 'noopener' }, icon('chat', 18), label);
const number = () => (!store.s.passNo ? t('Your pass number is on its way…') : `${t(ally() ? 'Founding Ally Pass' : 'Founding Co-Creator Pass')} #${ally() ? 'ALLY-' : ''}${String(store.s.passNo).padStart(4, '0')}`);
let made = '', job: Promise<HTMLCanvasElement> | null = null;
/** Always drawn in the outfit she answered with, even while she is trying on others. */
function cardNow() {
  const tried = trying; trying = null; const w = me(); trying = tried; const key = JSON.stringify([store.s.runId, store.s.passNo, lang(), w]);
  if (key !== made || !job) { made = key; job = ally() ? allyCard(HIM, crew(), A(), store.s.passNo) : twinCard(persona(), w, A(), store.s.passNo); }
  return job;
}
function thumb(alt: string) {
  const b = h('button', { type: 'button', class: 'thumb', 'aria-label': l(['See your card', 'Apna card dekho']) }, h('span', { class: 'ghost' }));
  const draw = () => cardNow().then((c) => { const src = c.toDataURL('image/jpeg', 0.86); b.replaceChildren(h('img', { src, alt })); b.onclick = () => { const d = $('card') as HTMLDialogElement, shut = h('button', { type: 'button', class: 'ok', onclick: () => d.close() }, l(['Close', 'Close'])); d.replaceChildren(h('img', { src, alt }), shut); d.showModal(); }; }).catch(() => b.remove());
  void draw(); return { b, draw };
}
function saver(label: string, text: string) {
  const b = h('button', { type: 'button', class: 'btn' }, icon('download', 18), label);
  b.onclick = async () => {
    if (b.disabled) return; b.disabled = true;
    try {
      const blob = await toBlob(await cardNow()), name = ally() ? 'founding-ally-pass.png' : 'my-movement-twin.png', file = new File([blob], name, { type: 'image/png' });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: text.replace('{url}', url()) }); return; } catch (e) { if ((e as DOMException)?.name === 'AbortError') return; } }
      const href = URL.createObjectURL(blob), a = document.body.appendChild(h('a', { href, download: name })); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 5000); toast(t('Story card saved'));
    } catch { toast(t('Couldn’t make the card — please try again.')); } finally { b.disabled = false; }
  };
  return b;
}
let passed = () => {};                 // the pass number comes back from the server a moment later
store.on((_s, external) => { if (external) { if (store.current !== on$) void play(); } else passed(); });
let on$ = '';
/** The reveal wears the twin's own colours, the same ones as her card. */
function winColours(key: string) { const [field, shape, ink] = FIELD[key] ?? FIELD.athleisure_pro, s = document.body.style; s.setProperty('--win', field); s.setProperty('--win-blob', shape); s.setProperty('--win-ink', ink); }

async function reveal(id: number) {
  trying = null; const p = persona(); winColours(p.id); sfx('reveal'); hideAnswers();
  turnTo([`Your Movement Twin is… *${p.name}!*`, `Aur tumhari Movement Twin hai… *${t(p.name)}!*`], { tone: 'win', sub: t(p.tagline), eyebrow: ['Your Movement Twin', 'Tumhari Movement Twin'], who: [{ ...me(), pose: 'cheer' }] }); confetti(true);
  const text = t('I just built my Movement Twin and got “{name}” ✨ Build yours in 3 mins and help design activewear made for Indian fits & weather: {url}').replace('{name}', t(p.name));
  const to = await sheet<'S20' | 'S21'>(id, 'prize', (done) => {
    const pic = thumb(`${t(p.name)} — ${t('story card')}`), no = h('div', { class: 'pass' }, number()), rack = h('div', { class: 'rack', hidden: true });
    passed = () => { if (no.textContent !== number()) { no.textContent = number(); void pic.draw(); } };
    const outfits = F('q12_vibe').options!.map((o) => h('button', { type: 'button', class: 'btn small', 'aria-pressed': String(o.value === me().look), onclick: () => { trying = o.value as Look; sfx('tap'); outfits.forEach((b, i) => b.setAttribute('aria-pressed', String(F('q12_vibe').options![i] === o))); cast([{ ...me(), pose: 'cheer' }]); hop(); } }, t(o.label)));
    rack.append(...outfits);
    return [
      h('div', { class: 'win' }, pic.b, h('div', null, h('p', null, h('b', null, `${t('Superpower')}: `), t(p.superpower)), no)),
      h('div', { class: 'row' }, wa(text, 'WhatsApp'), saver(t('Story card'), text)),
      h('button', { type: 'button', class: 'btn', 'aria-expanded': 'false', onclick: (e: Event) => { rack.hidden = !rack.hidden; (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(!rack.hidden)); sfx('tap'); } }, icon('shirt', 18), t('Try other outfits')), rack,
      h('button', { type: 'button', class: 'ok', onclick: () => done('S20') }, t('Bonus round · 30 sec')), h('button', { type: 'button', class: 'link', onclick: () => done('S21') }, t('Skip to finish')),
    ];
  });
  passed = () => {}; trying = null; confetti(false); jumpTo = to;
}
let jumpTo = '';

async function pass(id: number) {
  const n = crew(), mid = Math.floor(n.length / 2); winColours('ally'); sfx('reveal'); hideAnswers();
  turnTo(['Side quest complete! *You get the Founding Ally Pass.*', 'Side quest complete! *Founding Ally Pass ab tumhara!*'], { tone: 'win', eyebrow: ['Ally quest', 'Ally quest'], sub: t('Thanks, ally! You’re helping build activewear the women in your life will actually love.'), who: [...n.slice(0, mid), { ...HIM, pose: 'cheer' as const }, ...n.slice(mid)] }); confetti(true);
  const text = t('Hey! I just played this fun 3-min activewear game — build your Movement Twin here so I secretly know your exact vibe for future gifts: {url}');
  await sheet<void>(id, 'prize', (done) => {
    const pic = thumb(t('Founding Ally Pass card')), no = h('div', { class: 'pass' }, number()); passed = () => { if (no.textContent !== number()) { no.textContent = number(); void pic.draw(); } };
    return [h('div', { class: 'win' }, pic.b, h('div', null, no, h('p', null, l(['Send her the game. Her twin tells you what to gift.', 'Use yeh game bhejo. Uski twin khud bata degi kya gift karna hai.'])))), h('div', { class: 'row' }, wa(text, t('Forward')), saver(t('Pass card'), text)), h('button', { type: 'button', class: 'ok', onclick: () => done() }, t('Next'))];
  });
  passed = () => {}; confetti(false); if (!young()) { hideAnswers(); cast([HIM]); await lead(id); }
}

// ---------------- the launch code: optional, and kept apart from the answers ----------------
const contact = { type: 'whatsapp' as 'whatsapp' | 'email', value: '', news: false, sent: false };
const PHONE = /^(\+?91)?[6-9]\d{9}$/, EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
async function lead(id: number) {
  if (contact.sent) return;
  turnTo(['Last thing. *Want your early-access launch code?*', 'Bas last cheez! *Early-access code chahiye?*'], { sub: t('Optional'), tone: 'crew', eyebrow: ['Early access', 'Early access'] });
  await sheet<void>(id, 'write', (done) => {
    const err = h('p', { class: 'err', role: 'alert' }), box = h('input', { maxlength: 160, 'aria-label': l(['Your number or email', 'Tumhara number ya email']) }), ok = h('button', { type: 'button', class: 'ok' });
    const label = () => { ok.textContent = box.value.trim() ? t('Finish') : t('Skip'); };
    const kinds = (['whatsapp', 'email'] as const).map((k) => h('button', { type: 'button', class: 'btn', 'data-hue': k === 'email' ? 'mail' : 'wa', onclick: () => { contact.type = k; contact.value = ''; sfx('tap'); show(); box.focus(); } }, icon(k === 'email' ? 'mail' : 'chat', 16), k === 'email' ? t('Email') : 'WhatsApp'));
    const show = () => { const mail = contact.type === 'email'; box.type = mail ? 'email' : 'tel'; box.autocomplete = mail ? 'email' : 'tel'; box.placeholder = mail ? 'you@example.com' : '98765 43210'; box.value = contact.value; err.textContent = ''; kinds.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === mail))); label(); morph(() => keepBrand(mail ? 'mail' : 'wa')); };
    const news = h('input', { type: 'checkbox', checked: contact.news, onchange: () => { contact.news = news.checked; } }), bad = (m: string) => { err.textContent = m; nopeOk(); box.focus(); }, nopeOk = () => { ok.classList.remove('nope'); void ok.offsetWidth; ok.classList.add('nope'); sfx('nope'); };
    box.oninput = () => { contact.value = box.value; err.textContent = ''; label(); }; box.onkeydown = (e) => { if (e.key === 'Enter') ok.click(); }; show();
    ok.onclick = async () => {
      const v = box.value.trim(); if (!v) { done(); return; }
      if (contact.type === 'whatsapp' && !PHONE.test(v.replace(/[\s\-()]/g, ''))) return bad(t('Please enter a valid 10-digit Indian mobile number — or clear it to skip.'));
      if (contact.type === 'email' && !EMAIL.test(v)) return bad(t('Please enter a valid email, like name@gmail.com — or clear it to skip.'));
      ok.disabled = true; ok.textContent = t('Saving…');
      try {
        await store.ensureSession(); if (!store.s.sessionId) throw new Error('offline');
        await api.lead({ contact_type: contact.type, contact_value: v, consent_marketing: contact.news, session_id: store.s.sessionId });
        contact.sent = true; contact.value = ''; done();
      } catch (e) {
        ok.disabled = false; label(); const d = e instanceof ApiError ? (e.detail as any)?.detail : null;
        bad(typeof d === 'string' ? t(d) : e instanceof ApiError && e.status === 429 ? t('Too many tries — please wait a minute.') : t('We couldn’t connect. Check your internet and try again — or clear it to skip.'));
      }
    };
    return [h('div', { class: 'row', role: 'group', 'aria-label': t('Send it on') }, kinds), box, err, h('label', { class: 'check' }, news, t('Also send me launch news. Unsubscribe anytime.')), h('small', { class: 'fine' }, t('Kept separately from your answers. Only used for your code.')), ok];
  });
  hideAnswers();
}
async function end(id: number) {
  turnTo(['*Game complete — thank you!*', 'Ho gaya! *Thank you yaar, maza aa gaya!*'], { tone: 'fact', eyebrow: ['The end', 'The end'], who: [{ ...hero(), pose: 'wave' }], sub: contact.sent ? t('You’re on the list — we’ll send your early-access code.') : t('Your answers are in. Every tap helps design activewear that actually works for you.') });
  const text = t('Build your Movement Twin — a 3-min game shaping activewear made for Indian women: {url}');
  await sheet<void>(id, 'prize', (done) => [wa(text, t('Invite a friend on WhatsApp')), h('button', { type: 'button', class: 'btn', onclick: () => done() }, icon('again', 18), t('Play again (just for fun)'))]);
  hideAnswers(); store.restart(); Object.assign(contact, { value: '', sent: false, news: false }); told.clear(); briefed.clear(); cleared.clear(); answered = reached = 0; milestone = '';
}

// ---------------- title page ----------------
let live: LiveOut | null = null;
const pill = () => (!live ? t('LIVE · FOUNDING 100 OPEN') : live.phase === 'live' ? t('LIVE · {n} TWINS BUILT').replace('{n}', live.count.toLocaleString('en-IN')) : t('LIVE · FOUNDING 100 OPEN ({n} SPOTS LEFT)').replace('{n}', String(live.spots_left)));
function news(): string[] {
  const o = REF ? [t('Your friend just built her Movement Twin — ready to build yours?')] : [];
  for (const e of live?.events ?? []) o.push(`${t('{city} just smashed {p}!').replace('{city}', e.city).replace('{p}', t(e.peeve))} · ${e.minutes_ago < 1 ? t('just now') : e.minutes_ago < 60 ? `${e.minutes_ago}${t('m ago')}` : `${Math.floor(e.minutes_ago / 60)}${t('h ago')}`}`);
  return o.length ? o : [live && live.peeves_smashed > 0 ? t('{n} pet peeves smashed so far').replace('{n}', live.peeves_smashed.toLocaleString('en-IN')) : t('Be one of the first 100 founding co-creators')];
}
async function title(id: number) {
  setCart(null); mission(null);
  const land = $('land'), s = screen('S00'); let n = 0, begin = () => {};
  hideAnswers(); document.body.dataset.tone = 'sun'; $('say').replaceChildren(); cast(duo());
  const draw = () => {
    const tongue = (['en', 'hi'] as const).map((c) => h('button', { type: 'button', lang: c === 'hi' ? 'hi-Latn' : 'en', 'aria-pressed': String(lang() === c), onclick: () => { store.setPrefs({ lang: c }); document.documentElement.lang = c === 'hi' ? 'hi-Latn' : 'en'; draw(); } }, c === 'hi' ? 'Hinglish' : 'English'));
    land.replaceChildren(
      h('div', { class: 'tools' }, h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' }, tongue), soundButton()),
      h('div', { class: 'head' }, h('div', { class: 'live' }, h('i'), h('span', { id: 'live-text' }, pill())), h('h1', null, t(s.title)),
        h('p', { class: 'pitch' }, l(['A quick game: 1 minute or 3, you choose. Your answers shape a new women-first activewear label.', 'Chhota sa game: 1 minute ya 3, tum chuno. Tumhare answers se banega ek naya women-first activewear label.']))),
      h('div', { class: 'go' }, h('div', { id: 'ticker' }, news()[n % news().length]), h('button', { type: 'button', class: 'start', onclick: () => begin() }, t(s.cta!)),
        h('div', { class: 'note' }, store.hasPlayedBefore ? t('You’ve built your twin before — this round is just for fun.') : t('Anonymous · No login needed'), ' ', h('button', { type: 'button', onclick: about }, t('About')))));
  };
  const tell = () => { const p = document.getElementById('live-text'), k = document.getElementById('ticker'); if (p) p.textContent = pill(); if (k) k.textContent = news()[n % news().length]; };
  const poll = () => { if (document.visibilityState === 'visible') api.live().then((r) => { live = r; tell(); }).catch(() => {}); };
  draw(); document.body.classList.add('landing'); poll(); setTimeout(() => { void cinema(); }, 1200); const a = setInterval(poll, 25_000), b = setInterval(() => { n++; tell(); }, 4000);
  try { await guard(id, new Promise<void>((r) => { begin = r; })); } finally { clearInterval(a); clearInterval(b); document.body.classList.remove('landing'); land.replaceChildren(); }
  sfx('start'); haptic(12); void store.ensureSession();
  await intro(id, duo()[0]);
}
export function soundButton() {
  const b = h('button', { type: 'button', class: 'round', 'aria-label': t('Sound effects') }), show = () => { b.setAttribute('aria-pressed', String(store.prefs.sound)); b.replaceChildren(icon(store.prefs.sound ? 'sound' : 'mute', 20)); };
  b.onclick = () => { store.setPrefs({ sound: !store.prefs.sound }); show(); sfx('tap'); }; show(); return b;
}
function about() {
  const d = $('about') as HTMLDialogElement;
  d.replaceChildren(h('h2', null, t('About this game')), h('p', null, t('We’re a new women-first activewear label, designing for Indian fits and weather. How you play shapes what we make.')),
    h('ul', null, ['No name, login or phone needed. Your answers are anonymous.', 'Contact details are optional and stored separately from your answers.', 'Body-comfort answers are never shown on your share card.', 'Stop anytime — your progress is saved on this device.'].map((x) => h('li', null, t(x)))),
    h('p', { class: 'credit' }, l(['People and movement: Microsoft Rocketbox. Paving, bench, shutters and daylight: Poly Haven.', 'People: Microsoft Rocketbox. Textures and light: Poly Haven.'])),
    h('button', { type: 'button', class: 'ok', onclick: () => d.close() }, t('Got it')));
  d.showModal();
}

// ---------------- turning the pages ----------------
let beat = 0;
const SKIP_YOUNG = ['S12b', 'S12c'];    // body questions are not asked of anyone under 18
/** The strip at the top: one piece per chapter. It shows where you are, never a score. */
function bar() {
  const s = screen(store.current), intro = s.id === 'S00', done = s.stage === 2 || ['payoff', 'allyPass', 'end'].includes(s.kind), p = progress(store.s.history, A());
  $('top').hidden = intro; $('back').style.visibility = store.canGoBack() || beat > 0 ? 'visible' : 'hidden';
  const f = done ? 1 : Math.max(0.02, (p.done - 1 + beat / (STEPS[s.id]?.length || 1)) / p.total), bits = [...$('bar').children] as HTMLElement[];
  bits.forEach((b, i) => b.style.setProperty('--f', String(Math.max(0, Math.min(1, f * bits.length - i)).toFixed(3))));
  $('bar').setAttribute('aria-valuenow', String(Math.round(f * 100)));
  const ch = ORDER.indexOf(AT[s.id] ?? ''); $('bar').setAttribute('aria-valuetext', ch >= 0 && !ally() ? `${l(CHAPTER[ORDER[ch]].name)}, ${Math.round(f * 100)}%` : `${Math.round(f * 100)}%`);
  for (const [at, says] of MILESTONES) if (!done && f >= at && reached < at) { if (reached || at === 0.25) milestone = says; reached = at; }
}
export async function play(from = 0) {
  const id = newTurn(); hideAnswers(); confetti(false); passed = () => {}; trying = null; beat = from; document.body.classList.remove('landing'); $('land').replaceChildren();
  try {
    for (;;) {
      const s = screen(store.current), steps = STEPS[s.id]; on$ = s.id; if (s.id !== 'S00') arm();
      if (s.completesStage === 1) store.complete(1);   // the reveal never waits for the network
      const m = questOf(s.id);
      if (m && beat === 0 && !briefed.has(m.key) && !cleared.has(m.key)) { briefed.add(m.key); bar(); await brief(id, m); } else if (m) briefed.add(m.key);
      for (; beat < steps.length; beat++) { bar(); await steps[beat](id); }
      await story(id, s.id);
      beat = 0; if (s.kind === 'end') { await wait(id, 0); continue; }
      let n = jumpTo || nextId(s, A())!; jumpTo = '';
      if (young()) while (SKIP_YOUNG.includes(n)) n = 'S13';
      if (m && questOf(n) !== m && !cleared.has(m.key)) { cleared.add(m.key); await clear(id, m); }
      if (s.completesStage === 2) store.complete(2);
      store.go(n);
    }
  } catch (e) { if (!(e instanceof Left)) { console.error('[movement-twin]', e); throw e; } }
}
export function back() {
  if (beat > 0) { sfx('tap'); void play(beat - 1); return; }
  if (!store.back()) return;
  sfx('tap'); const s = screen(store.current); let b = STEPS[s.id].length - 1;
  if (s.id === 'S21' && b === 2 && young()) b = 1;
  if (s.id === 'S21' && b === 1 && store.s.attributed) b = 0;
  void play(b);
}
/** The phone's own back button goes back one question instead of leaving the game. */
let armed = false;
function arm() { if (!armed) { armed = true; history.pushState({ mt: 1 }, ''); } }
addEventListener('popstate', () => {
  armed = false; const d = document.querySelector<HTMLDialogElement>('dialog[open]');
  if (d) { d.close(); arm(); } else if (store.current !== 'S00') { back(); arm(); }
});
