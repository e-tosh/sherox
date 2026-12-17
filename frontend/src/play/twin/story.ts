/**
 * The game from title screen to story card. Every screen of backend/survey/survey.v1.json is a short scene here:
 * where the camera is, what she says, and how you answer. Option values and their order always come from that file.
 */
import { api, ApiError, type LiveOut } from '../api';
import { lang, t } from '../i18n';
import { sfx } from '../sfx';
import { REF, store } from '../state';
import { assignPersona, fieldsFor, nextId, optionLabel, progress, screen, SURVEY } from '../survey/engine';
import type { Field, Option } from '../survey/types';
import { h, haptic } from '../ui/dom';
import { icon } from '../ui/icons';
import { FACTS, MILESTONES, PRAISE, QUIET, RUN } from './cheer';
import { allyCard, toBlob, twinCard } from './card';
import type { Hair, LookId } from './girl';
import type { PlaceId } from './places';
import { need, type Clip, type Who } from './sprites';
import { burst, cam, close, hearts, hop, jump, on, open, out, prepare, ready, smash, snap, soon, still, toWorld, wide, type Actor } from './stage';
import { announce, ans, ask, bubble, guard, hideAnswers, hurry, hush, l, Left, newTurn, sheet, speak, toast, wait, writeCity, writeText, type L } from './talk';

const $ = (id: string) => document.getElementById(id)!;
const A = () => store.s.answers;
const ally = () => A().q1_mode === 'ally', young = () => A().q2_age === 'u18';

// ---------------- the people ----------------
const LOOK: Record<string, LookId> = { covered: 'chic', athleisure: 'casual', classic: 'classic', studio: 'set' };
const HAIR: Record<string, Hair> = { ponytail: 'pony', bun: 'bun', braid: 'braid', open: 'open', bob: 'bob', hijab: 'hijab' };
const HIM: Who = { look: 'man', hair: 'short' };
const GIRL: Who = { look: 'set', hair: 'pony' };
const WOMEN: Record<string, Who> = { partner: GIRL, sister: { look: 'chic', hair: 'braid' }, mother: { look: 'mother', hair: 'low' }, friend: { look: 'casual', hair: 'bun' } };
const FRIENDS: Who[] = [{ look: 'casual', hair: 'bun', skin: 's2' }, { look: 'chic', hair: 'hijab', skin: 's4' }];
let trying: LookId | null = null;      // Free Wardrobe: only for fun, never an answer
const me = (): Who => { const a = A(), c = a.q17_colours; return { look: trying ?? LOOK[a.q12_vibe] ?? 'set', hair: HAIR[a.av_hair] ?? 'pony', skin: a.av_skin, tint: c?.[c.length - 1] }; };
const hero = () => (ally() ? HIM : me());
const crew = () => ((A().m1_women ?? []) as string[]).map((v) => WOMEN[v]).filter(Boolean);
let X = 0;                              // where she is standing in this place
const stand = (w: Who, x = X, clip: Actor['clip'] = 'idle', more: Partial<Actor> = {}): Actor => ({ ...w, x, clip, ...more });

// ---------------- the camera moves ----------------
type Scene = Partial<typeof cam> & { at: PlaceId; actors: Actor[] };
const BLANK = { shot: 'front' as const, near: 0, shift: 0, run: 0, speaker: 0, blocks: false, thing: null, glitch: false, confetti: false, gate: -1 };
let first = true;
/** The loading bar on the outline shown before the first picture. It moves as the code, the place and the people arrive. */
const loaded = (pct: number) => $('boot').style.setProperty('--p', `${pct}%`);
/** A new place or angle is a round cut; in the same place the camera simply walks in or out. */
async function go(id: number, make: () => Scene, title = '', force = false) {
  let s = make(); const moves0: Clip[] = s.shot === 'chase' ? ['back', 'backIdle'] : s.shot === 'side' ? ['run', 'jump'] : [];
  let done = 0; const step = () => { if (first) loaded(45 + (++done / s.actors.length) * 50); };
  await guard(id, Promise.all(s.actors.map((a) => need(a, 'idle', a.clip, ...moves0, ...((s.speaker ?? 0) >= 0 && s.actors[s.speaker ?? 0] === a && !moves0.length ? ['talk' as const] : [])).then(step))));
  const moves = (s.shot ?? 'front') !== cam.shot || s.at !== cam.at;
  if (first) { first = false; loaded(100); ready(s.at, s.shot === 'chase'); Object.assign(cam, BLANK, s); snap(); open(); $('boot').classList.add('gone'); return; }
  if (moves || force) {
    hush(); close(); if (title) { $('where').textContent = title; $('where').className = 'on'; }
    await wait(id, still ? 60 : 260); if (moves) X = 0; s = make(); ready(s.at, s.shot === 'chase'); if (title) await wait(id, still ? 500 : 480);
    Object.assign(cam, BLANK, s, { clear: 0 }); snap(); open(); $('where').className = ''; await wait(id, still ? 0 : 160);
  } else { const far = Math.abs((s.near ?? 0) - cam.near) > 0.1; Object.assign(cam, BLANK, s); await wait(id, still ? 0 : far ? 280 : 60); }
}
const near = (at: PlaceId, more: Partial<typeof cam> = {}) => () => ({ at, near: 1, shift: X, actors: [stand(hero())], ...more });
/** A few steps along the street between questions, so the picture behind her keeps changing. */
async function stroll(id: number, at: PlaceId, by: number) {
  const a = cam.actors[0]; if (cam.at !== at || cam.shot !== 'front' || still || !a || cam.actors.length > 1) return;
  hush(); cam.thing = null; X += by; a.clip = 'idle'; a.flag = undefined; cam.near = Math.min(cam.near, 0.6); a.tx = X; cam.shift = X; await wait(id, Math.abs(by) * 2.65 + 80); a.flip = false;
}
/** Behind her, down the path, until it stops at a signpost. */
async function path(id: number, run = 850) {
  const w = hero();
  if (cam.shot === 'chase' && cam.at === 'park') { cam.run = 150; await wait(id, still ? 0 : 600); } else { await go(id, () => ({ shot: 'chase', at: 'park', actors: [stand(w, 0)] })); cam.run = 150; await wait(id, still ? 0 : run); }
  cam.run = 0; await wait(id, still ? 0 : 180);
}
let runs = 0;
/** A break with no question in it: she runs, you jump. Always skippable. */
async function runBreak(id: number, at: PlaceId, blocks: boolean, title = '') {
  if (still) return;
  const w = hero(); hush();
  await go(id, () => ({ shot: 'side', at, blocks, speaker: -1, actors: [stand(w, 0)] }), title, true);
  cam.run = 124; setTimeout(() => { if (cam.shot === 'side') shout(RUN[runs++ % RUN.length], true); }, 500); $('tap').textContent = blocks ? l(['Tap to jump', 'Tap karo, jump hoga']) : l(['Tap to jump', 'Tap karo, jump hoga']); $('skip').textContent = t('Skip'); $('hint').hidden = false;
  await guard(id, new Promise<void>((res) => { const end = () => { clearInterval(i); res(); }, i = setInterval(() => { if (out.travelled > (blocks ? 520 : 260) || $('hint').hidden) end(); }, 60); $('skip').onclick = end; }));
  $('hint').hidden = true; cam.run = 0;
}

// ---------------- asking ----------------
const F = (key: string): Field => { for (const s of SURVEY.screens) for (const f of s.fields ?? []) if (f.key === key && (s.id === store.current || s.id !== 'M1' || ally())) return f; throw new Error(key); };
const have = (key: string): string[] => { const v = A()[key]; return Array.isArray(v) ? v : v ? [v] : []; };
const ALL: L = ['Pick all that apply', 'Jo jo sahi hai, sab select karo'];
interface Q { style: string; sub?: L; stay?: boolean; live?: (v: string, on: boolean, b: HTMLElement, all: string[]) => void; opts?: Option[]; field?: Field }
/** Say it, take the answer, save it exactly as the survey file spells it. */
async function q(id: number, key: string, says: L, o: Q): Promise<string[]> {
  const f = o.field ?? F(key), him = ally();
  hideAnswers(); await speak(id, says, o.sub ?? (f.max ? t('pick up to {n}').replace('{n}', String(f.max)) : f.multi ? ALL : ''), him);
  const v = await ask(id, { opts: o.opts ?? f.options!, style: o.style, now: have(key), multi: f.multi, max: f.max, optional: !f.required, stay: o.stay, live: o.live });
  if (v.length || A()[key] !== undefined) store.set(key, f.multi ? v : v[0] ?? null);
  const other = f.options?.find((x) => x.other && v.includes(x.value));
  if (other?.other) { hideAnswers(); await speak(id, ['Tell me more? *What is it?*', 'Achha? *Batao na, kya?*'], t('optional'), him); store.set(other.other, await writeText(id, { value: A()[other.other], max: 120, hint: t('Tell us (optional)') })); }
  hideAnswers(); praise(); return v;
}
let answered = 0, reached = 0, milestone: L = '';
/** Words float up from her and fade. They never hold the game up. */
function shout(says: L, big: boolean) {
  document.querySelector('.yay')?.remove(); const el = document.body.appendChild(h('div', { class: `yay${big ? ' big' : ''}`, 'aria-hidden': 'true' }, l(says))); setTimeout(() => el.remove(), big ? 1700 : 1000);
}
const unshout = () => document.querySelector('.yay')?.remove();
function praise() {
  if (QUIET.includes(store.current) || cam.glitch) return;
  const big = !!milestone, says = milestone || (answered % 3 === 2 ? PRAISE[Math.floor(answered / 3) % PRAISE.length] : ''); answered++; milestone = ''; if (!says) return;
  shout(says, big); if (cam.shot === 'front' && cam.actors[0]) { hearts(cam.actors[0].x, 96, big ? 14 : 6); if (big) sfx('flag'); }
}
const told = new Set<string>();
/** "Did you know?" or a little reminder: she cheers and tells it. Its time is not counted as time spent on a question. */
async function story(id: number, after: string) {
  const f = FACTS[after]; if (!f || told.has(after)) return; told.add(after); store.recordDwell();
  try {
    hush(); unshout(); const w = hero(), at = cam.at;
    await go(id, () => ({ at, near: 0.55, shift: X, actors: [stand(w, X, 'cheer')] })); sfx('flag'); hearts(X, 104, 12);
    const said = speak(id, f.says, '', ally()); $('who').textContent = l(f.pep ? ['Little reminder', 'Ek baat yaad rakhna'] : ['Did you know?', 'Pata hai tumhe?']); bubble.classList.add('fact'); await said;
    await sheet<void>(id, 'bare', (done) => [h('button', { type: 'button', class: 'ok', onclick: () => { sfx('tap'); haptic(8); done(); } }, l(f.ok))]); bubble.className = '';
  } finally { store.resumeClock(); }
}
/** Paint the next places and her next moves while she is talking, so a cut never waits for them. */
let placed = false, warmed = '';
function warm() {
  if (!placed) { placed = true; soon(() => prepare('park', true), () => prepare('trial'), () => prepare('gym'), () => prepare('street'), () => prepare('track'), () => prepare('track', true)); }
  const w = hero(), key = JSON.stringify(w); if (key === warmed || (!ally() && !A().av_hair)) return; warmed = key;
  soon(...(['talk', 'back', 'backIdle', 'cheer', 'run', 'jump', 'wave'] as const).map((c) => () => need(w, c)));
  if (!ally()) soon(...(A().q12_vibe ? [() => need(w, 'smash')] : F('q12_vibe').options!.map((o) => () => need({ ...w, look: LOOK[o.value] }, 'idle'))));
}
/** She puts something on: draw her first, then swap, so she never blinks. */
let dressing = 0;
async function dress(id: number) { const n = ++dressing, w = me(); await guard(id, need(w, 'idle', 'talk')); const a = cam.actors[0]; if (n !== dressing || !a) return; Object.assign(a, { tint: undefined, skin: undefined }, w); hop(0, 8); burst(a.x, 100, 12); }
const flash = (x: number, y: number) => { const p = document.body.appendChild(h('div', { class: 'pow', style: `left:${x}px;top:${y}px` }, 'POW!')); setTimeout(() => p.remove(), 700); };

// ---------------- the scenes ----------------
type Step = (id: number) => Promise<void>;
const duo = (): Scene => ({ at: 'park', actors: [stand({ ...GIRL, hair: HAIR[A().av_hair] ?? 'pony', skin: A().av_skin }, -31, 'wave'), stand(HIM, 31)] });
const CITY: L[] = [['And where is home? *Which city or town do you live in?*', 'Aur tum rehti kahan ho? *City ya town ka naam batao!*'], ['*Which city do you live in?*', '*Tum kaunsi city mein rehte ho?*']];
const city: Step = async (id) => { await speak(id, CITY[ally() ? 1 : 0], '', ally()); store.set('q3_city', await writeCity(id, A().q3_city ?? '')); hideAnswers(); hop(0, 8); };
const price = (key: string, thing: 'tag' | 'bra' | 'leggings' | 'coord', says: L): Step => async (id) => { await go(id, near('street', { near: 0.42, thing }), key === 'q20_spend' ? t('Honest Reality Mode') : ''); await q(id, key, says, { style: 'tags' }); };

const STEPS: Record<string, Step[]> = {
  S00: [async (id) => { await go(id, duo); await title(id); }],
  S01: [async (id) => {
    await go(id, duo);
    const v = await q(id, 'q1_mode', ['Hey, you made it! *Choose your player.*', 'Heyy, aa gaye tum! *Apna player chuno.*'], { style: 'pair' });
    const him = v[0] === 'ally', a = cam.actors[him ? 0 : 1], b = cam.actors[him ? 1 : 0]; X = him ? 31 : -31;
    bubble.className = ''; cam.speaker = him ? 1 : 0; cam.actors[0].clip = 'idle'; b.hop = 0; b.high = 12;
    if (!still && a) { a.tx = him ? -520 : 520; await wait(id, 420); }
  }],
  S02: [
    async (id) => { await go(id, near('park')); await q(id, 'av_skin', ['First, make me look like you. *Which skin tone is yours?*', 'Sabse pehle, mujhe apne jaisa banao! *Tumhara skin tone kaunsa hai?*'], { style: 'sw', stay: true, sub: t('She changes as you tap.'), live: (v) => { store.set('av_skin', v); void dress(id).catch(() => {}); } }); },
    async (id) => {
      await go(id, near('park')); await q(id, 'av_hair', ['Better already. *How do you wear your hair?*', 'Haan, ab lag rahi hoon tumhari twin! *Baal kaise rakhti ho?*'], { style: 'grid', stay: true, live: (v) => { store.set('av_hair', v); void dress(id).catch(() => {}); } });
      await dress(id); cam.actors[0].clip = 'wave'; await speak(id, ['There. That’s us.', 'Dekho, same to same!']); await wait(id, 350);
    },
  ],
  S03: [
    async (id) => { await go(id, near('park')); await q(id, 'q2_age', ['Now the boring bit, fast. *Your age?*', 'Ek boring sawaal, jaldi se. *Age kya hai tumhari?*'], { style: 'grid' }); },
    async (id) => { await go(id, near('park')); await city(id); },
  ],
  S03b: [async (id) => { hush(); await path(id); await q(id, 'q3b_tier', ['Walk with me. *How would you describe the city or town you live in?*', 'Chalo, walk karte hain. *Jahan tum rehti ho, woh jagah kaisi hai?*'], { style: 'signs' }); bubble.className = ''; cam.run = 150; await wait(id, still ? 0 : 320); }],
  S05: [async (id) => { await go(id, near('park')); await q(id, 'q5_freq', ['Tell me honestly. *How often do you work out, walk for fitness or play a sport?*', 'Sach sach batana, haan? *Workout, walk ya koi sport, kitni baar ho jata hai?*'], { style: 'stack' }); }],
  S07A: [async (id) => {
    await go(id, () => ({ at: 'park', actors: [stand(hero())], shift: X }));
    await q(id, 'q7_activities', ['Eight blocks, all yours to bump. *What’s on your routine?*', 'Yeh 8 blocks tumhare hain! *Tum kya kya karti ho?*'], { style: 'blocks', live: (_v, isOn, b) => { if (!isOn) return; const r = b.getBoundingClientRect(), x = toWorld(r.left + r.width / 2), a = cam.actors[0]; if (wide() || still) { hop(0, 16); return; } { a.tx = Math.max(-92, Math.min(92, x)) ; a.arrive = () => { a.flip = false; hop(0, 18); burst(a.x, 138, 10); }; } } });
    const a = cam.actors[0]; a.tx = undefined; a.flip = false; await runBreak(id, 'park', true);
  }],
  S08A: [async (id) => { hush(); await path(id); await q(id, 'q8_venue', ['Which way? *Where do you work out most often?*', 'Kis taraf chalein? *Zyadatar workout kahan karti ho?*'], { style: 'signs' }); bubble.className = ''; cam.run = 150; await wait(id, still ? 0 : 320); }],
  S06B: [async (id) => { hush(); await path(id); await q(id, 'q9_barrier', ['*No judgement — what mostly keeps you from working out?*', 'No judgement, pakka! *Workout kyun nahi ho pata, sabse bada reason kya hai?*'], { style: 'signs many' }); bubble.className = ''; }],
  S07B: [async (id) => { hush(); await path(id); await q(id, 'q10_spark', ['Okay. And this way: *what would actually help you start?*', 'Samajh gayi. *Toh start karne mein kya cheez sach mein help karegi?*'], { style: 'signs' }); bubble.className = ''; cam.run = 150; await wait(id, still ? 0 : 320); }],
  S09: [async (id) => {
    const f = F('q12_vibe'), four = f.options!.map((o, i) => stand({ ...me(), look: LOOK[o.value] }, (i - 1.5) * 52)); hush();
    await go(id, () => ({ at: 'trial', speaker: -1, actors: four }), t('Mirror Moment'), true);
    const v = await q(id, 'q12_vibe', ['What are we wearing? *Tap the outfit closest to real-life you.*', 'Aaj kya pehnein? *Jo outfit sabse zyada tumhare jaisa hai, us pe tap karo.*'], { style: 'line', sub: '' });
    const i = f.options!.findIndex((o) => o.value === v[0]); X = four[i].x; four.forEach((a, j) => { a.dim = j !== i; }); hop(i, 14); burst(X, 90, 24); bubble.className = '';
    await wait(id, still ? 200 : 600);
  }],
  S10: [async (id) => { await go(id, near('trial')); await q(id, 'q13_coverage', ['And when you work out? *What’s your preferred workout coverage?*', 'Aur workout karte time? *Kitna coverage pasand hai tumhe?*'], { style: 'stack' }); }],
  S10b: [async (id) => { await stroll(id, 'trial', -90); await go(id, near('trial')); await q(id, 'q10b_influence', ['*When choosing how covered-up or fitted your workout clothes should be, what influences you most?*', '*Workout ke kapde kitne covered ya fitted hon, yeh sabse zyada kis baat se decide hota hai?*'], { style: 'stack' }); }],
  S11: [async (id) => {
    await stroll(id, 'trial', 90);
    await go(id, near('trial')); await q(id, 'q17_colours', ['Now paint me! *Which colours do you actually wear?*', 'Ab mujhe colour karo! *Tum sach mein kaunse colours pehenti ho?*'], { style: 'sw three', live: (_v, _o, _b, all) => { store.set('q17_colours', all); void dress(id).catch(() => {}); } });
    if (!still) cam.actors[0].clip = 'wave'; await speak(id, ['Ooh. Keep these on.', 'Ooh, yeh toh mast lag raha hai!']); await wait(id, 500);
  }],
  S12: [crates],
  S12b: [async (id) => {
    await go(id, near('trial'), '');
    await q(id, 'q12b_body', ['Just us now. Real bodies change week to week. *Do any of these affect what feels comfortable to wear?*', 'Yeh bas tumhare aur mere beech. Body har week thodi change hoti hai. *Inme se kuch hai jo tumhare comfort ko affect karta hai?*'], { style: 'stack', sub: t('Private — never shown on your card.') });
  }],
  S12c: [async (id) => { const f = fieldsFor(screen('S12c'), A())[0]; if (!f) return; await go(id, near('trial')); await q(id, f.key, ['*What would help most on those days?*', '*Un dino sabse zyada help kis cheez se milegi?*'], { style: 'stack', field: f, sub: l(['Pick all that apply. Private, never on your card.', 'Jo jo sahi hai, sab select karo. Private hai, card pe nahi aayega.']) }); }],
  S13: [flagsGreen, flagRed],
  S13RH: [async (id) => {
    await go(id, near('street', { near: 0.8, glitch: true })); sfx('nope'); const f = F('attn_check'), opts = [...f.options!].map((o) => [Math.random(), o] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    await q(id, 'attn_check', ['*Whoa, a quick game glitch!* To keep me moving, ignore the other buttons and *tap Mango.*', '*Arre yaar, game atak gaya!* Mujhe chalu rakhna hai toh baaki sab chhodo aur *Mango pe tap karo.*'], { style: 'grid', opts }); cam.glitch = false;
  }],
  S14: [
    async (id) => { await go(id, near('street')); await q(id, 'q11_outside', ['Back on the street. *How often do you wear activewear outside a workout?*', 'Chalo, bahar ghoomte hain. *Workout ke alawa activewear kitni baar pehenti ho?*'], { style: 'stack' }); },
    async (id) => { await stroll(id, 'street', 150); await go(id, near('street')); await q(id, 'q18_size', ['*Do you usually find your size in activewear brands?*', '*Activewear brands mein tumhara size mil jata hai?*'], { style: 'stack' }); },
  ],
  S16: [
    price('q20_spend', 'tag', ['Blank tags. You write the price. *What do you usually spend on ONE activewear piece?*', 'Tag khaali hai, price tum batao. *EK activewear piece pe normally kitna kharch karti ho?*']),
    price('q21_bra', 'bra', ['*What’s a fair price for a supportive, wire-free sports bra?*', '*Achhi support wali, wire-free sports bra ka sahi price kya lagta hai?*']),
    price('q22_leggings', 'leggings', ['*What’s a fair price for comfortable, squat-proof leggings?*', '*Aur comfy, squat-proof leggings ka?*']),
    price('q23_coord', 'coord', ['Last tag. *A fair price for a matching activewear set (top + bottom)?*', 'Last tag! *Matching set (top + bottom) ka sahi price kya hoga?*']),
  ],
  S17a: [async (id) => { await stroll(id, 'street', 170); await go(id, near('street')); await q(id, 'q17a_payer', ['*Who usually pays when you buy activewear or workout clothes?*', '*Jab activewear lete ho, toh paise usually kaun deta hai?*'], { style: 'stack' }); }],
  S17: [
    async (id) => { hush(); await go(id, () => ({ shot: 'side', at: 'street', actors: [stand(me(), 0)] })); cam.run = still ? 0 : 54; await q(id, 'q24_channels', ['Let’s jog past the shops. *Where do you shop for activewear?*', 'Chalo, shops ke saamne se jog karte hain! *Activewear kahan se leti ho?*'], { style: 'wrap' }); },
    async (id) => { bubble.className = ''; await go(id, () => { X = 250; return near('street')(); }); await q(id, 'q26_trust', ['Somebody new opens a shop. *What makes you trust a new brand?*', 'Market mein naya brand aaya hai. *Kya dekh ke us pe trust karogi?*'], { style: 'wrap' }); },
  ],
  S17b: [async (id) => { await stroll(id, 'street', 190); await go(id, near('street')); await q(id, 'q27a_wear', ['Open the cupboard. *Which brands do you currently wear or buy?*', 'Zara almari kholo! *Abhi kaunse brands pehenti ya khareedti ho?*'], { style: 'tiles' }); }],
  S17c: [async (id) => { await stroll(id, 'street', -140); await go(id, near('street')); await q(id, 'q27b_aspire', ['Now the wish list. *Which brands do you like or aspire to wear?*', 'Ab wishlist time! *Kaunse brands pasand hain, ya pehenne ka mann hai?*'], { style: 'tiles' }); }],
  S18: [async (id) => {
    hush(); await go(id, () => ({ at: 'track', actors: [stand(me(), 0), stand(FRIENDS[0], -58, 'wave'), stand(FRIENDS[1], 58)] }), t('Sunset Track'));
    await q(id, 'q30_meetups', ['Look who came! *Would you join free women-only fitness meet-ups in your city?*', 'Dekho kaun aaya! *Tumhari city mein free women-only fitness meet-ups hon, toh aaogi?*'], { style: 'wrap' });
    await finishLine(id);
  }],
  S19: [reveal],
  S20: [
    async (id) => { await go(id, near('track')); await q(id, 'q29_adhook', ['Scrolling, scrolling… *Which post would make you stop?*', 'Scroll, scroll, scroll… *Kaunsi post dekh ke ruk jaogi?*'], { style: 'posts', sub: t('Optional') }); },
    async (id) => { await go(id, near('track')); await speak(id, ['*Your favourite activewear brand — and why?*', '*Tumhara favourite activewear brand kaunsa hai, aur kyun?*'], t('Optional')); await writes(id, 'q28_love', 200); },
  ],
  S21: [
    async (id) => { await go(id, near('track')); await speak(id, ['Be brutally honest. *What’s the ONE thing no activewear brand gets right for you?*', 'Ab dil ki baat bolo. *Woh EK cheez kya hai jo koi bhi activewear brand theek se nahi karta?*'], t('Optional')); await writes(id, 'q32_honest', 400); },
    async (id) => { if (store.s.attributed) return; await go(id, near('track')); await q(id, 'q33_source', ['*How did you find this game?*', '*Yeh game tumhe kahan se mila?*'], { style: 'stack', sub: t('Optional') }); },
    async (id) => { if (young()) return; await go(id, near('track')); await lead(id); },
  ],
  M1: [
    async (id) => { await go(id, near('park')); await q(id, 'm1_women', ['Today I’m you. *Who would you shop for or encourage to stay active?*', 'Aaj main tum hoon! *Kiske liye shopping karoge, ya kise active rehne ko bologe?*'], { style: 'wrap' }); },
    async (id) => { // whoever he picked walks in and stands beside him
      const w = crew(); if (w.length && cam.actors.length === 1) { bubble.className = ''; const all = w.length, put = w.map((p, i) => stand(p, X + (i % 2 ? -1 : 1) * (50 + Math.floor(i / 2) * 46), 'idle')); cam.near = 0; cam.shift = X + (all % 2 ? 24 : 0); cam.actors = [stand(HIM), ...put.map((p) => ({ ...p, x: p.x + (p.x > X ? 260 : -260), tx: p.x }))]; await wait(id, still ? 300 : 850); cam.actors.slice(1).forEach((p) => { p.clip = 'wave'; p.flip = false; }); await wait(id, 600); }
      await go(id, near('park')); await q(id, 'q2_age', ['Good company. *Your age?*', 'Waah, mast gang hai! *Tumhari age?*'], { style: 'grid' });
    },
    async (id) => { await go(id, near('park')); await city(id); },
  ],
  M2: [async (id) => { await go(id, near('park')); await q(id, 'm2_gift_friction', ['*Ever gifted activewear? If not, what stops you?*', '*Kabhi kisi ko activewear gift kiya hai? Nahi kiya, toh kyun?*'], { style: 'wrap' }); await runBreak(id, 'street', false); }],
  M3: [async (id) => { await go(id, near('street', { near: 0.42, thing: 'gift' })); await q(id, 'm3_budget', ['Blank tag, real budget. *Right gifting budget for a quality activewear set?*', 'Tag khaali hai, budget real batana. *Achhe activewear set ke liye kitna theek hai?*'], { style: 'tags' }); }],
  M4: [async (id) => { await stroll(id, 'street', 170); await go(id, near('street')); await q(id, 'm4_features', ['*What would make you gift activewear?*', '*Kya ho toh tum activewear gift karoge?*'], { style: 'stack' }); }],
  M5: [async (id) => { await stroll(id, 'street', 190); await go(id, near('street')); await q(id, 'm5_household', ['One about home. *What holds the women in your family back from fitness?*', 'Ek baat ghar ki. *Tumhari family ki women workout kyun nahi kar paati?*'], { style: 'stack' }); }],
  M6: [async (id) => { await go(id, near('track'), t('Sunset Track')); await q(id, 'm6_trust', ['*Which activewear brands do you trust?*', '*Tum kaunse activewear brands pe trust karte ho?*'], { style: 'tiles' }); }],
  M7: [async (id) => { await go(id, near('track')); await q(id, 'm7_mens_line', ['We’re launching women-first. *Interested if we ever dropped a men’s line later?*', 'Pehle hum women ke liye launch kar rahe hain. *Baad mein men’s line aayi, toh loge?*'], { style: 'stack' }); await finishLine(id); }],
  MPASS: [pass],
  END: [end],
};
async function writes(id: number, key: string, max: number) { const v = await writeText(id, { value: A()[key], max, rows: 3, hint: t('Optional') }); if (v || A()[key]) store.set(key, v); hideAnswers(); }

// ---------------- crates: her top three pet peeves ----------------
async function crates(id: number) {
  await go(id, () => ({ at: 'gym', actors: [stand(me(), 0)] }), t('Hammer Smash')); await guard(id, need(me(), 'run', 'smash'));
  for (const v of have('q15_peeves')) setTimeout(() => ans.querySelector(`[data-v="${v}"]`)?.classList.add('broken'), 0);
  let line = Promise.resolve(); const gone = new MutationObserver(() => { for (const v of have('q15_peeves')) ans.querySelector(`[data-v="${v}"][aria-pressed=true]:not(.soon)`)?.classList.add('broken'); }); gone.observe(ans, { childList: true });
  const swing = (b: HTMLElement) => { b.classList.add('soon'); line = line.then(async () => {
    const r = b.getBoundingClientRect(), x = toWorld(r.left + r.width / 2), up = (out.feet - r.top - r.height / 2) / out.px, from = wide() ? toWorld(ans.getBoundingClientRect().left) - 34 : x - 26, lim = innerWidth / 2 / out.px - 24;
    if (!still) await Promise.race([smash(wide() ? from : Math.max(-lim, Math.min(lim, from)), Math.max(8, Math.min(70, up - 108))), new Promise((z) => setTimeout(z, 1400))]);
    b.classList.remove('soon'); if (b.getAttribute('aria-pressed') !== 'true') return;
    b.classList.add('broken'); sfx('smash'); haptic(25); burst(x, up, 26, 'wood'); flash(r.left + r.width / 2, r.top + r.height / 2);
  }); };
  const v = await q(id, 'q15_peeves', ['Hammer time! *Smash your top 3 activewear pet peeves.*', 'Hammer time! *Activewear ki 3 sabse irritating cheezein tod do!*'], { style: 'crates', sub: t('Tap up to 3 crates · tap again to undo'), live: (val, isOn, b, all) => {
    if (val === 'none') { ans.querySelectorAll('.broken').forEach((x) => x.classList.remove('broken')); return; }
    if (isOn) swing(b); else b.classList.remove('broken'); announce(`${t(isOn ? 'Smashed' : 'Undone')}: ${t(optionLabel('q15_peeves', val))}. ${all.length}/3`);
  } }).finally(() => gone.disconnect());
  bubble.className = ''; cityToast(v); if (cam.actors[0]) Object.assign(cam.actors[0], { tx: undefined, arrive: undefined, flip: false });
}
/** "12 women in Pune smashed this too": only real counts, never made up. */
function cityToast(v: string[]) {
  const town = String(A().q3_city ?? '').trim(), p = v.find((x) => x !== 'none'); if (!town || !p) return;
  const short = t(optionLabel('q15_peeves', p, true)), asked = performance.now();
  api.liveCity(town, p).then((r) => { if (performance.now() - asked < 2500 && r.city) toast((r.count > 0 ? t('{n} women in {city} smashed “{p}” too!').replace('{n}', String(r.count)) : t('You’re one of the first in {city} to smash “{p}”!')).replace('{city}', r.city).replace('{p}', short), 2600); }).catch(() => {});
}

// ---------------- flags: two must-haves, then maybe one she cares about least ----------------
const flagged = (): { green: string[]; red: string | null } => ({ green: [], red: null, ...(A().q16_flags ?? {}) });
async function flagsGreen(id: number) {
  if (cam.at !== 'street') await runBreak(id, 'street', false, t('Street & Café'));
  const f = F('q16_flags'); await go(id, near('street', { near: 0.7, actors: [stand(me(), X, 'wave', { flag: 'green' })] }));
  await speak(id, ['Two green flags in my hand. *Pick your top 2 non-negotiables.*', 'Mere paas 2 green flags hain. *Woh 2 cheezein chuno jinke bina nahi chalega.*'], ['Must-haves in anything you wear', 'Jo har outfit mein chahiye hi chahiye']);
  const green = await ask(id, { opts: f.items!, style: 'grid flags', multi: true, min: 2, max: 2, now: flagged().green, live: (_v, isOn) => { if (isOn) { hop(0, 8); sfx('flag'); } } });
  const { red } = flagged(); store.set('q16_flags', { green, red: red && !green.includes(red) ? red : null }); hideAnswers();
}
async function flagRed(id: number) {
  const f = F('q16_flags'), { green, red } = flagged(); await go(id, near('street', { near: 0.7, actors: [stand(me(), X, 'wave', { flag: 'red' })] }));
  await speak(id, ['And one red flag, only if you like. *Which one do you care about least?*', 'Aur ek red flag, agar mann ho. *Kaunsi cheez se tumhe sabse kam farak padta hai?*'], t('Optional'));
  const v = await ask(id, { opts: f.items!.filter((o) => !green.includes(o.value)), style: 'grid flags', optional: true, stay: true, now: red ? [red] : [] });
  store.set('q16_flags', { green, red: v[0] ?? null }); hideAnswers();
}

// ---------------- the finish ----------------
async function finishLine(id: number) {
  hush(); if (still) return; const w = hero();
  await go(id, () => ({ shot: 'chase', at: 'track', speaker: -1, gate: 640, actors: [stand(w, 0)] })); cam.run = 172; setTimeout(() => { if (cam.shot === 'chase') shout(['You did it!', 'Kar dikhaya!'], true); }, 900);
  $('tap').textContent = l(['To the finish!', 'Finish line tak bhaago!']); $('skip').textContent = t('Skip'); $('hint').hidden = false;
  await guard(id, new Promise<void>((res) => { const e = () => { clearInterval(i); res(); }, i = setInterval(() => { if (out.travelled > 630 || $('hint').hidden) e(); }, 50); $('skip').onclick = e; })); $('hint').hidden = true;
}
const persona = () => SURVEY.personas.find((p) => p.id === store.s.persona) ?? assignPersona(A());
const url = () => `${location.origin}${import.meta.env.BASE_URL}${store.s.shareCode ? `?ref=${store.s.shareCode}` : ''}`;
const wa = (text: string, label: string) => h('a', { class: 'btn wa', href: `https://wa.me/?text=${encodeURIComponent(text.replace('{url}', url()))}`, target: '_blank', rel: 'noopener' }, icon('chat', 18), label);
const number = () => (!store.s.passNo ? t('Your pass number is on its way…') : `${t(ally() ? 'Founding Ally Pass' : 'Founding Co-Creator Pass')} #${ally() ? 'ALLY-' : ''}${String(store.s.passNo).padStart(4, '0')}`);
let made = '', job: Promise<HTMLCanvasElement> | null = null;
/** Always drawn in the outfit she answered with, even while she is trying on others. */
function cardNow() {
  const tried = trying; trying = null; const w = me(); trying = tried; const key = JSON.stringify([store.s.runId, store.s.passNo, lang(), w]);
  if (key !== made || !job) { made = key; job = ally() ? allyCard(HIM, crew(), A(), store.s.passNo) : twinCard(persona(), w, A(), store.s.passNo); }
  return job;
}
function thumb(alt: string) {
  const b = h('button', { type: 'button', 'aria-label': l(['See your card', 'Apna card dekho']) }, h('span', { class: 'ghost' }));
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

async function reveal(id: number) {
  trying = null; await go(id, () => ({ at: 'track', actors: [stand(me(), 0, 'cheer')] })); sfx('reveal'); cam.confetti = true; burst(0, 110, 34);
  const p = persona(); await speak(id, [`Your Movement Twin is… *${p.name}!*`, `Aur tumhari Movement Twin hai… *${t(p.name)}!*`], t(p.tagline)); await wait(id, 350);
  const text = t('I just built my Movement Twin and got “{name}” ✨ Build yours in 3 mins and help design activewear made for Indian fits & weather: {url}').replace('{name}', t(p.name));
  const to = await sheet<'S20' | 'S21'>(id, '', (done) => {
    const pic = thumb(`${t(p.name)} — ${t('story card')}`), no = h('div', { class: 'pass' }, number()), rack = h('div', { class: 'row', hidden: true });
    passed = () => { if (no.textContent !== number()) { no.textContent = number(); void pic.draw(); } };
    const outfits = F('q12_vibe').options!.map((o) => h('button', { type: 'button', class: 'btn', style: 'font-size:14px;padding:4px 6px', 'aria-pressed': String(LOOK[o.value] === me().look), onclick: () => { trying = LOOK[o.value]; sfx('tap'); outfits.forEach((b, i) => b.setAttribute('aria-pressed', String(F('q12_vibe').options![i] === o))); void guard(id, need(me(), 'idle', 'cheer')).then(() => { Object.assign(cam.actors[0], me()); hop(0, 12); burst(0, 100, 14); }).catch(() => {}); } }, t(o.label)));
    rack.append(...outfits);
    return [
      h('div', { class: 'win' }, pic.b, h('div', null, h('p', null, h('b', null, `${t('Superpower')}: `), t(p.superpower)), no)),
      h('div', { class: 'row' }, wa(text, 'WhatsApp'), saver(t('Story card'), text)),
      h('button', { type: 'button', class: 'btn', onclick: () => { rack.hidden = !rack.hidden; sfx('tap'); } }, icon('shuffle', 18), t('Try other outfits')), rack,
      h('button', { type: 'button', class: 'ok', onclick: () => done('S20') }, t('Bonus round · 30 sec')), h('button', { type: 'button', class: 'link', onclick: () => done('S21') }, t('Skip to finish')),
    ];
  });
  passed = () => {}; trying = null; cam.confetti = false; bubble.className = ''; jumpTo = to;
}
let jumpTo = '';

async function pass(id: number) {
  const n = crew(), him = Math.floor(n.length / 2), gap = n.length > 3 ? 44 : 50;
  await go(id, () => ({ at: 'track', speaker: him, actors: [...n.slice(0, him), HIM, ...n.slice(him)].map((w, i) => stand(w, Math.round((i - n.length / 2) * gap), 'cheer')), shift: 0 })); sfx('reveal'); cam.confetti = true;
  await speak(id, ['Side quest complete! *You get the Founding Ally Pass.*', 'Side quest complete! *Founding Ally Pass ab tumhara!*'], t('Thanks, ally! You’re helping build activewear the women in your life will actually love.'), true); await wait(id, 350);
  const text = t('Hey! I just played this fun 3-min activewear game — build your Movement Twin here so I secretly know your exact vibe for future gifts: {url}');
  await sheet<void>(id, '', (done) => {
    const pic = thumb(t('Founding Ally Pass card')), no = h('div', { class: 'pass' }, number()); passed = () => { if (no.textContent !== number()) { no.textContent = number(); void pic.draw(); } };
    return [h('div', { class: 'win' }, pic.b, h('div', null, no, h('p', null, l(['Send her the game. Her twin tells you what to gift.', 'Use yeh game bhejo. Uski twin khud bata degi kya gift karna hai.'])))), h('div', { class: 'row' }, wa(text, t('Forward')), saver(t('Pass card'), text)), h('button', { type: 'button', class: 'ok', onclick: () => done() }, t('Next'))];
  });
  passed = () => {}; if (!young()) { hideAnswers(); cam.confetti = false; await go(id, () => ({ at: 'track', near: 1, actors: [stand(HIM, 0)] })); await lead(id); }
}

// ---------------- the launch code: optional, and kept apart from the answers ----------------
const contact = { type: 'whatsapp' as 'whatsapp' | 'email', value: '', news: false, sent: false };
const PHONE = /^(\+?91)?[6-9]\d{9}$/, EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
async function lead(id: number) {
  if (contact.sent) return;
  await speak(id, ['Last thing. *Want your early-access launch code?*', 'Bas last cheez! *Early-access code chahiye?*'], t('Optional'), ally());
  await sheet<void>(id, 'write', (done) => {
    const err = h('p', { class: 'err', role: 'alert' }), box = h('input', { maxlength: 160, 'aria-label': l(['Your number or email', 'Tumhara number ya email']) }), ok = h('button', { type: 'button', class: 'ok' });
    const label = () => { ok.textContent = box.value.trim() ? t('Finish') : t('Skip'); };
    const kinds = (['whatsapp', 'email'] as const).map((k) => h('button', { type: 'button', class: 'btn', onclick: () => { contact.type = k; contact.value = ''; show(); box.focus(); } }, k === 'email' ? t('Email') : 'WhatsApp'));
    const show = () => { const mail = contact.type === 'email'; box.type = mail ? 'email' : 'tel'; box.autocomplete = mail ? 'email' : 'tel'; box.placeholder = mail ? 'you@example.com' : '98765 43210'; box.value = contact.value; err.textContent = ''; kinds.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === mail))); label(); };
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
  await go(id, () => ({ at: 'track', actors: [stand(hero(), 0, 'wave')] }));
  await speak(id, ['*Game complete — thank you!*', 'Ho gaya! *Thank you yaar, maza aa gaya!*'], contact.sent ? t('You’re on the list — we’ll send your early-access code.') : t('Your answers are in. Every tap helps design activewear that actually works for you.'), ally());
  const text = t('Build your Movement Twin — a 3-min game shaping activewear made for Indian women: {url}');
  await sheet<void>(id, '', (done) => [wa(text, t('Invite a friend on WhatsApp')), h('button', { type: 'button', class: 'btn', onclick: () => done() }, icon('again', 18), t('Play again (just for fun)'))]);
  hush(); store.restart(); Object.assign(contact, { value: '', sent: false, news: false }); X = 0; told.clear(); answered = reached = 0; milestone = ''; close(); await wait(id, still ? 0 : 260);
}

// ---------------- title screen ----------------
let live: LiveOut | null = null;
const pill = () => (!live ? t('LIVE · FOUNDING 100 OPEN') : live.phase === 'live' ? t('LIVE · {n} TWINS BUILT').replace('{n}', live.count.toLocaleString('en-IN')) : t('LIVE · FOUNDING 100 OPEN ({n} SPOTS LEFT)').replace('{n}', String(live.spots_left)));
function news(): string[] {
  const o = REF ? [t('Your friend just built her Movement Twin — ready to build yours?')] : [];
  for (const e of live?.events ?? []) o.push(`${t('{city} just smashed {p}!').replace('{city}', e.city).replace('{p}', t(e.peeve))} · ${e.minutes_ago < 1 ? t('just now') : e.minutes_ago < 60 ? `${e.minutes_ago}${t('m ago')}` : `${Math.floor(e.minutes_ago / 60)}${t('h ago')}`}`);
  return o.length ? o : [live && live.peeves_smashed > 0 ? t('{n} pet peeves smashed so far').replace('{n}', live.peeves_smashed.toLocaleString('en-IN')) : t('Be one of the first 100 founding co-creators')];
}
async function title(id: number) {
  const land = $('land'), s = screen('S00'); let n = 0, begin = () => {};
  const draw = () => {
    const tongue = (['en', 'hi'] as const).map((c) => h('button', { type: 'button', lang: c === 'hi' ? 'hi-Latn' : 'en', 'aria-pressed': String(lang() === c), onclick: () => { store.setPrefs({ lang: c }); document.documentElement.lang = c === 'hi' ? 'hi-Latn' : 'en'; draw(); } }, c === 'hi' ? 'Hinglish' : 'English'));
    land.replaceChildren(
      h('div', { class: 'tools' }, h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' }, tongue), soundButton()),
      h('div', { class: 'head' }, h('div', { class: 'live' }, h('i'), h('span', { id: 'live-text' }, pill())), h('h1', null, t(s.title))),
      h('div', { class: 'go' }, h('div', { id: 'ticker' }, news()[n % news().length]), h('button', { type: 'button', class: 'start', onclick: () => begin() }, t(s.cta!)),
        h('div', { class: 'note' }, store.hasPlayedBefore ? t('You’ve built your twin before — this round is just for fun.') : t('Anonymous · No login needed'), ' ', h('button', { type: 'button', onclick: about }, t('About')))));
  };
  const tell = () => { const p = document.getElementById('live-text'), k = document.getElementById('ticker'); if (p) p.textContent = pill(); if (k) k.textContent = news()[n % news().length]; };
  const poll = () => { if (document.visibilityState === 'visible') api.live().then((r) => { live = r; tell(); }).catch(() => {}); };
  draw(); land.className = 'on'; poll(); const a = setInterval(poll, 25_000), b = setInterval(() => { n++; tell(); }, 4000);
  try { await guard(id, new Promise<void>((r) => { begin = r; })); } finally { clearInterval(a); clearInterval(b); land.className = ''; land.replaceChildren(); }
  sfx('start'); haptic(12); void store.ensureSession();
}
export function soundButton() {
  const b = h('button', { type: 'button', class: 'round', 'aria-label': t('Sound effects') }), show = () => { b.setAttribute('aria-pressed', String(store.prefs.sound)); b.replaceChildren(icon(store.prefs.sound ? 'sound' : 'mute', 20)); };
  b.onclick = () => { store.setPrefs({ sound: !store.prefs.sound }); show(); sfx('tap'); }; show(); return b;
}
function about() {
  const d = $('about') as HTMLDialogElement;
  d.replaceChildren(h('h2', null, t('About this game')), h('p', null, t('We’re a new women-first activewear label, designing for Indian fits and weather. How you play shapes what we make.')),
    h('ul', null, ['No name, login or phone needed. Your answers are anonymous.', 'Contact details are optional and stored separately from your answers.', 'Body-comfort answers are never shown on your share card.', 'Stop anytime — your progress is saved on this device.'].map((x) => h('li', null, t(x)))),
    h('button', { type: 'button', class: 'ok', onclick: () => d.close() }, t('Got it')));
  d.showModal();
}

// ---------------- turning the pages ----------------
let beat = 0;
const SKIP_YOUNG = ['S12b', 'S12c'];    // body questions are not asked of anyone under 18
function bar() {
  const s = screen(store.current), intro = s.id === 'S00', done = s.stage === 2 || ['payoff', 'allyPass', 'end'].includes(s.kind), p = progress(store.s.history, A());
  $('top').hidden = intro; $('back').style.visibility = store.canGoBack() || beat > 0 ? 'visible' : 'hidden';
  const f = done ? 1 : Math.max(0.02, (p.done - 1 + beat / (STEPS[s.id]?.length || 1)) / p.total); $('bar').style.setProperty('--p', f.toFixed(3)); $('bar').setAttribute('aria-valuenow', String(Math.round(f * 100)));
  for (const [at, says] of MILESTONES) if (!done && f >= at && reached < at) { if (reached || at === 0.25) milestone = says; reached = at; }
}
export async function play(from = 0) {
  const id = newTurn(); hush(); $('hint').hidden = true; $('where').className = ''; $('land').className = ''; passed = () => {}; trying = null; cam.glitch = false; open(); beat = from;
  try {
    for (;;) {
      const s = screen(store.current), steps = STEPS[s.id]; on$ = s.id; if (s.id !== 'S00') arm();
      if (s.completesStage === 1) store.complete(1);   // the reveal never waits for the network
      for (; beat < steps.length; beat++) { bar(); warm(); await steps[beat](id); }
      await story(id, s.id);
      beat = 0; if (s.kind === 'end') { await wait(id, 0); continue; }
      let n = jumpTo || nextId(s, A())!; jumpTo = '';
      if (young()) while (SKIP_YOUNG.includes(n)) n = 'S13';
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

on.pop = () => { sfx('pop'); haptic(8); };
/** A tap on the picture: finish her sentence, or jump. */
export const tap = () => { if (!hurry() && jump()) sfx('jump'); };
