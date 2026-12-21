// DEV ONLY. Sample answers for looking at the dashboard without a backend (`VITE_OFFLINE=1 npx vite`).
// Loaded by a dynamic import that only exists in dev builds (see api() in main.ts), so none of this ships:
// the project rule is "no dummy data in production".
//
// It invents a fixed set of plays from the real survey file, then answers the dashboard's API calls with the same
// arithmetic as backend/app/routers/admin.py, so filters, denominators and the compare tool behave like the real thing.
import surveyJson from '@survey/survey.v1.json';

const S: any = surveyJson;
const DAY = 864e5;
const IST = 5.5 * 3600e3;
const istDay = (t: number) => new Date(t + IST).toISOString().slice(0, 10);

// ---------- seeded randomness (same people on every reload) ----------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash01 = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return ((x >>> 0) % 10007) / 10007; };

// ---------- the survey, indexed like sv.field_index() ----------
function fieldIndex(): Record<string, any> {
  const out: Record<string, any> = {};
  for (const s of S.screens) for (const f of s.fields ?? []) {
    if (f.key === '$variant') for (const v of Object.values<any>(s.variants)) out[v.key] = { ...f, key: v.key, options: v.options, screen: s.id, title: s.title, segment: s.segment ?? 'women_core' };
    else if (out[f.key]) out[f.key].segment = 'all';
    else out[f.key] = { ...f, screen: s.id, title: f.label || s.title, segment: s.segment ?? (['S00', 'S01'].includes(s.id) ? 'all' : 'women_core') };
  }
  return out;
}
const FIELDS = fieldIndex();
const PERSONAS: Record<string, string> = Object.fromEntries(S.personas.map((p: any) => [p.id, p.name]));
const CHANNELS: Record<string, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', referral: 'Friend referral', creator: 'Creators', qr: 'Gym / studio QR', other: 'Other campaign', direct: 'Direct' };
const TIERS: Record<string, string> = { 1: 'Tier 1', 2: 'Tier 2', 3: 'Tier 3' };
const ORDERED = new Set(['q2_age', 'q3b_tier', 'q5_freq', 'q11_outside', 'q18_size', 'q20_spend', 'q21_bra', 'q22_leggings', 'q23_coord', 'm3_budget', 'm7_mens_line', 'city_tier', 'av_skin']);
const BODY: Record<string, string> = { q12c_periods: 'period days', q12c_pregnancy: 'pregnancy or nursing', q12c_heat: 'hot flashes', q12c_joints: 'joint pain', q12c_skin: 'sensitive skin' };
const THEMES: { id: string; label: string; words: string[] }[] = [
  { id: 'fit', label: 'Sizing & fit', words: ['size', 'sizing', 'fit', 'plus', 'xl', 'petite', 'tall', 'short', 'length', 'curvy', 'hips', 'thigh', 'waist'] },
  { id: 'heat', label: 'Heat, sweat & fabric', words: ['heat', 'hot', 'sweat', 'humid', 'breathable', 'summer', 'monsoon', 'fabric', 'cotton', 'dry', 'cool'] },
  { id: 'sheer', label: 'Sheer / squat-proof', words: ['see-through', 'see through', 'sheer', 'transparent', 'squat', 'opaque'] },
  { id: 'coverage', label: 'Coverage & modesty', words: ['modest', 'coverage', 'cover', 'hijab', 'dupatta', 'long top', 'sleeves', 'loose'] },
  { id: 'support', label: 'Support & comfort', words: ['support', 'bra', 'wire', 'strap', 'comfort', 'waistband', 'roll', 'chafing', 'itchy', 'soft'] },
  { id: 'price', label: 'Price & value', words: ['price', 'cheap', 'afford', 'expensive', 'cost', 'budget', 'value', 'discount', 'sale', '₹'] },
  { id: 'proof', label: 'Proof before buying', words: ['review', 'return', 'exchange', 'trial', 'try', 'cod', 'photos', 'real women', 'quality'] },
  { id: 'style', label: 'Colours & style', words: ['colour', 'color', 'print', 'style', 'design', 'cute', 'pretty', 'trendy', 'pastel'] },
  { id: 'pockets', label: 'Pockets & practical', words: ['pocket', 'phone', 'keys', 'practical', 'zip'] },
  { id: 'life', label: 'Life gets in the way', words: ['time', 'busy', 'kids', 'family', 'work', 'office', 'period', 'pregnan', 'tired', 'energy', 'safe'] },
  { id: 'community', label: 'Community & confidence', words: ['community', 'group', 'friend', 'trainer', 'coach', 'beginner', 'confiden', 'women-only', 'motivation', 'class'] },
];
const themesOf = (t: string) => { const low = t.toLowerCase(); return THEMES.filter((th) => th.words.some((w) => new RegExp(`(?<![a-z])${w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}`).test(low))).map((th) => th.id); };
const STOP = new Set('a about after all also am an and any are as at be because been but by can could did do does dont for from get had has have her here how i if in into is it its just like make me more most much my need no not now of on one only or other our out over own really so some than that the their them then there these they this those to too up us very want was we were what when where which while who why will with would you your every never always still without actually enough keep stay feel feels even wear thing things please wish'.split(' '));
const wordsOf = (texts: string[]) => {
  const c = new Map<string, number>();
  for (const t of texts) for (const w of new Set(t.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? [])) if (!STOP.has(w)) c.set(w, (c.get(w) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 45) as [string, number][];
};

const HONEST = [
  'Leggings go see-through the moment I squat. Please fix the fabric first.', 'Sizes stop at L. Curvy hips and a small waist never fit together.', 'I sweat a lot in Chennai heat, nothing stays dry.',
  'Too expensive for what it is. ₹2,500 for leggings is not in my budget.', 'I want longer tops that cover my hips, without looking like a tent.', 'Sports bra straps dig in, and the band rolls up.',
  'Why are there no pockets for my phone and keys?', 'Returns are painful. I want easy exchange and COD.', 'Show real women in the photos, not only models.', 'Waistband rolls down on every run. So annoying.',
  'Colours are either black or neon. Give me pretty pastels.', 'I never have time between office and kids, so the clothes must work all day.', 'Fabric feels itchy after one wash and loses shape.',
  'Honestly I feel self-conscious in tight clothes at a mixed gym.', 'Good support without a wire, in bigger cup sizes, is impossible to find.', 'Prices are fine if the quality lasts more than a season.',
  'Petite length please. Everything bunches at my ankles.', 'Monsoon humidity makes cotton heavy. Need something breathable.', 'I would pay more for squat-proof and a high waist that stays.', 'Modest options that still look stylish are rare.',
  'Period days need a soft waistband and dark colours.', 'Tall girls exist too. Inseam is always short.', 'I do not trust Instagram brands until I read reviews.', 'Make a women-only beginner class and I will show up.',
];
const LOVE = [
  'A set that goes from yoga class to coffee with friends.', 'Breathable fabric that survives Indian summer.', 'Pockets. Deep ones. With a zip.', 'A size chart that is honest, with real women of every size.',
  'Soft, wire-free support I can wear all day.', 'Longer kurta-style tops for coverage, in cute prints.', 'A community run group for beginners in my city.', 'Fair price, maybe a first-order discount.',
  'Leggings that keep their shape and stay opaque.', 'Trial at home, then pay. Easy returns.', 'Pastel colours and one bold design.', 'Something my trainer would also recommend for comfort.',
  'Quick-dry tees that do not smell after a hot day.', 'Maternity-friendly waist that grows with me.',
];
const CITIES: [string, string, 'listed' | 'fixed' | 'unknown', number, number][] = [
  ['Mumbai', 'Mumbai', 'listed', 1, 12], ['Bengaluru', 'Bengaluru', 'listed', 1, 11], ['Bangalore', 'Bengaluru', 'fixed', 1, 6], ['Delhi', 'Delhi', 'listed', 1, 9], ['new delhi', 'Delhi', 'fixed', 1, 3],
  ['Hyderabad', 'Hyderabad', 'listed', 1, 7], ['Chennai', 'Chennai', 'listed', 1, 6], ['Pune', 'Pune', 'listed', 1, 6], ['Kolkata', 'Kolkata', 'listed', 1, 4], ['Gurgaon', 'Gurugram', 'fixed', 1, 3],
  ['Jaipur', 'Jaipur', 'listed', 2, 5], ['Lucknow', 'Lucknow', 'listed', 2, 4], ['Indore', 'Indore', 'listed', 2, 4], ['Kochi', 'Kochi', 'listed', 2, 3], ['cochin', 'Kochi', 'fixed', 2, 2],
  ['Chandigarh', 'Chandigarh', 'listed', 2, 3], ['Nagpur', 'Nagpur', 'listed', 2, 3], ['Coimbatore', 'Coimbatore', 'listed', 2, 3], ['Vizag', 'Visakhapatnam', 'fixed', 2, 2], ['Surat', 'Surat', 'listed', 2, 3],
  ['Mysuru', 'Mysuru', 'listed', 3, 2], ['Udaipur', 'Udaipur', 'listed', 3, 2], ['Siliguri', 'Siliguri', 'listed', 3, 2], ['Hubli', 'Hubballi', 'fixed', 3, 1.5], ['Karnal', 'Karnal', 'listed', 3, 1.5],
  ['Near Whitefield', 'Near Whitefield', 'unknown', 3, 1], ['kotdwar', 'Kotdwar', 'unknown', 3, 0.8], ['Sec 62', 'Sec 62', 'unknown', 3, 0.6], ['Tirupur', 'Tiruppur', 'fixed', 3, 1],
];

// ---------- one play ----------
interface Play {
  id: string; segment: 'women_core' | 'male_side_quest' | null; started: number; updated: number; done1: number | null; done2: number | null; step: number; screen: string;
  utm: string | null; ref: string | null; share: string; city: string | null; clean: string | null; cstat: string; tier: number | null; persona: string | null; age: string | null;
  seconds: number | null; pass: number | null; attention: boolean | null; speeder: boolean; straight: boolean; contra: string[]; dup: boolean; quick: boolean; a: Record<string, any>;
}
const WOMEN_STEPS = ['S01', 'S03', 'S09', 'S12b', 'S13RH', 'S17a']; // furthest funnel marker reached, by step number
const MEN_STEPS = ['M1', 'M2', 'M5'];
/** Hand-set shapes for answers that have an order; everything else gets a stable pseudo-random weight. */
const SHAPE: Record<string, number[]> = {
  q2_age: [0.03, 0.3, 0.27, 0.18, 0.12, 0.07, 0.03], q5_freq: [0.24, 0.36, 0.18, 0.22], q20_spend: [0.1, 0.3, 0.27, 0.14, 0.07, 0.03, 0.09], q21_bra: [0.09, 0.33, 0.3, 0.16, 0.06, 0.02, 0.04],
  q22_leggings: [0.05, 0.22, 0.32, 0.23, 0.11, 0.04, 0.03], q23_coord: [0.08, 0.2, 0.3, 0.24, 0.1, 0.04, 0.04], q11_outside: [0.52, 0.33, 0.15], q18_size: [0.28, 0.49, 0.23],
  q12_vibe: [0.27, 0.34, 0.22, 0.17], q13_coverage: [0.31, 0.2, 0.33, 0.16], m3_budget: [0.12, 0.31, 0.33, 0.17, 0.07], m7_mens_line: [0.44, 0.37, 0.19], attn_check: [0.02, 0.94, 0.02, 0.02],
  q12b_body: [0.5, 0.07, 0.3, 0.16, 0.24, 0.2], q3b_tier: [0.42, 0.3, 0.17, 0.11],
};

function build(): { plays: Play[]; opens: Map<string, number>; replays: number } {
  const R = rng(20261217);
  const now = Date.now();
  const plays: Play[] = [];
  const opens = new Map<string, number>();
  const uid = () => Array.from({ length: 32 }, () => Math.floor(R() * 16).toString(16)).join('').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  const code = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(R() * 32)]).join('');
  const weight = (key: string, i: number, v: string, ctx: string[]) => {
    let w = SHAPE[key]?.[i] ?? 0.12 + hash01(`${key}:${v}`) ** 1.7;
    for (const c of ctx) w *= 0.55 + 0.9 * hash01(`${key}:${v}:${c}`);
    return w;
  };
  const pick = (key: string, ctx: string[], opts: any[] = FIELDS[key].options) => {
    const ws = opts.map((o, i) => weight(key, i, o.value, ctx));
    let x = R() * ws.reduce((s, w) => s + w, 0);
    for (let i = 0; i < opts.length; i++) if ((x -= ws[i]) <= 0) return opts[i].value as string;
    return opts[opts.length - 1].value as string;
  };
  const many = (key: string, ctx: string[], min: number, max: number, alone: string[] = ['none', 'not_my_thing', 'never_thought']) => {
    const want = min + Math.floor(R() * (max - min + 1)), got: string[] = [];
    let pool = FIELDS[key].options.slice();
    while (got.length < want && pool.length) {
      const v = pick(key, ctx, pool);
      if (alone.includes(v)) { if (!got.length) return [v]; } else got.push(v);
      pool = pool.filter((o: any) => o.value !== v);
    }
    return got;
  };
  const shareCodes: string[] = [];
  const campaign = ['RIYA10', 'FITWITHANU', 'GYMQR-KOR'];
  let pass = 0;

  // newer days are busier: the game has been spreading
  for (let d = 59; d >= 0; d--) {
    const dayStart = Math.floor((now + IST) / DAY) * DAY - IST - d * DAY;
    const vol = Math.round((9 + (59 - d) * 0.75) * (0.7 + R() * 0.6) * ([0, 6].includes(new Date(dayStart + IST).getUTCDay()) ? 1.35 : 1));
    opens.set(istDay(dayStart), Math.round(vol * (1.5 + R() * 0.5)));
    for (let k = 0; k < vol; k++) {
      const started = Math.min(now - 6e4, dayStart + (0.25 + R() * 0.72) * DAY);
      const segRoll = R();
      const segment: Play['segment'] = segRoll < 0.035 ? null : segRoll < 0.2 ? 'male_side_quest' : 'women_core';
      const cityRow = (() => { let x = R() * CITIES.reduce((s, c) => s + c[4], 0); for (const c of CITIES) if ((x -= c[4]) <= 0) return c; return CITIES[0]; })();
      const ch = R();
      const utm = ch < 0.3 ? 'whatsapp' : ch < 0.56 ? 'instagram' : ch < 0.64 ? 'creator' : ch < 0.7 ? 'qr' : ch < 0.74 ? 'newsletter' : null;
      const ref = (utm === null && R() < 0.5) || (utm === 'whatsapp' && R() < 0.25) ? (R() < 0.82 && shareCodes.length ? shareCodes[Math.floor(R() ** 2.2 * Math.min(shareCodes.length, 40))] : campaign[Math.floor(R() * 3)]) : null;
      const p: Play = { id: uid(), segment, started, updated: started, done1: null, done2: null, step: 0, screen: 'S01', utm, ref, share: code(), city: null, clean: null, cstat: 'empty', tier: null,
        persona: null, age: null, seconds: null, pass: null, attention: null, speeder: false, straight: false, contra: [], dup: R() < 0.03, quick: false, a: {} };
      plays.push(p);
      if (!segment) continue;
      const women = segment === 'women_core';
      const steps = women ? WOMEN_STEPS : MEN_STEPS;
      const stay = women ? [1, 0.93, 0.9, 0.93, 0.95, 0.94, 0.96] : [1, 0.9, 0.92, 0.95];
      let step = 0, finished = true;
      for (let i = 1; i <= steps.length; i++) { if (R() > stay[i]) { finished = false; break; } step = i; }
      p.step = Math.min(step, steps.length - 1);
      p.screen = steps[p.step];
      if (step >= 1) { p.age = pick('q2_age', []); p.a.q2_age = p.age; p.city = cityRow[0]; p.clean = cityRow[1]; p.cstat = cityRow[2]; p.tier = cityRow[3]; p.a.q3_city = p.city; }
      const tier = `t${p.tier}`;
      if (women && step >= 1) {
        p.a.q1_mode = 'self'; p.a.av_skin = pick('av_skin', []); p.a.av_hair = pick('av_hair', []); p.a.q3b_tier = FIELDS.q3b_tier.options[Math.min(3, (p.tier ?? 1) - 1 + (R() < 0.2 ? 1 : 0))].value;
        p.a.q5_freq = pick('q5_freq', [p.age!]);
        if (p.a.q5_freq === 'rarely') { p.a.q9_barrier = pick('q9_barrier', [tier]); p.a.q10_spark = pick('q10_spark', []); } else { p.a.q7_activities = many('q7_activities', [p.age!], 1, 3); p.a.q8_venue = pick('q8_venue', [p.a.q7_activities[0]]); }
      }
      if (women && step >= 2) {
        const vibe = (p.a.q12_vibe = pick('q12_vibe', [p.age!, tier]));
        p.persona = p.a.q5_freq === 'rarely' ? 'day_one_spark' : ({ covered: 'covered_chic', studio: 'studio_cafe', athleisure: 'athleisure_pro', classic: 'no_fuss_classic' } as Record<string, string>)[vibe];
        p.a.q13_coverage = pick('q13_coverage', [vibe, vibe]); p.a.q10b_influence = many('q10b_influence', [vibe], 1, 3); p.a.q17_colours = many('q17_colours', [vibe], 1, 3); p.a.q15_peeves = many('q15_peeves', [tier], 2, 3);
      }
      if (women && step >= 3 && p.age !== 'u18' && R() < 0.86) {
        const body = (p.a.q12b_body = many('q12b_body', [p.age!], 1, 2));
        const v = (S.screens.find((s: any) => s.id === 'S12c').variantFrom.priority as string[]).find((x) => body.includes(x));
        if (v) p.a[`q12c_${v}`] = many(`q12c_${v}`, [], 1, 2, ['skip']);
      }
      if (women && step >= 3) {
        const items = FIELDS.q16_flags.items as any[];
        const green: string[] = [];
        while (green.length < 2) { const v = pick('q16_flags', [p.persona!], items.filter((i) => !green.includes(i.value))); green.push(v); }
        p.a.q16_flags = { green, ...(R() < 0.62 ? { red: pick('q16_flags:red', [], items.filter((i) => !green.includes(i.value))) } : {}) };
        p.quick = R() < 0.05;
      }
      if (women && step >= 4) { p.a.attn_check = pick('attn_check', []); p.a.q11_outside = pick('q11_outside', [p.persona!]); p.a.q18_size = pick('q18_size', [tier]); }
      if (women && step >= 5) {
        const cheap = (k: string) => { const o = FIELDS[k].options, v = pick(k, [p.a.q5_freq]); const i = o.findIndex((x: any) => x.value === v); return i < o.length - 1 && i > 0 && R() < ((p.tier ?? 1) - 1) * 0.22 ? o[i - 1].value : v; };
        for (const k of ['q20_spend', 'q21_bra', 'q22_leggings', 'q23_coord']) p.a[k] = cheap(k);
      }
      if (women && finished) {
        p.a.q17a_payer = pick('q17a_payer', [p.age!, p.age!]); p.a.q24_channels = many('q24_channels', [tier], 1, 3); p.a.q26_trust = many('q26_trust', [], 1, 3);
        p.a.q27a_wear = many('q27a_wear', [tier], 1, 4); p.a.q27b_aspire = many('q27b_aspire', ['wish'], 1, 4); p.a.q30_meetups = many('q30_meetups', [p.persona!], 1, 2);
      }
      if (!women && step >= 1) {
        p.a.q1_mode = 'ally'; p.a.m1_women = many('m1_women', [], 1, 2);
        if (step >= 2) { p.a.m2_gift_friction = many('m2_gift_friction', [], 1, 2); p.a.m3_budget = pick('m3_budget', [tier]); p.a.m4_features = many('m4_features', [p.a.m1_women[0]], 1, 2); }
        if (finished) { p.a.m5_household = many('m5_household', [], 1, 2); p.a.m6_trust = many('m6_trust', [], 1, 3); p.a.m7_mens_line = pick('m7_mens_line', []); }
      }
      p.updated = started + (30 + R() * 200) * 1000;
      if (!finished) continue;
      p.speeder = R() < 0.04;
      p.seconds = women ? (p.speeder ? 18 + Math.floor(R() * 21) : 105 + Math.floor(R() ** 1.4 * 240)) : p.speeder ? 6 + Math.floor(R() * 8) : 38 + Math.floor(R() * 85);
      p.done1 = started + p.seconds * 1000; p.updated = p.done1; p.screen = women ? 'S19' : 'MPASS'; p.pass = ++pass;
      p.attention = women ? p.a.attn_check === 'mango' : null;
      p.straight = R() < 0.02;
      if (women && p.a.q20_spend === 'none_yet' && !p.a.q27a_wear.includes('none')) p.contra = ['buyer_contradiction'];
      shareCodes.push(p.share);
      if (women && R() < 0.46) {
        p.done2 = p.done1 + (40 + R() * 90) * 1000; p.updated = p.done2; p.screen = 'END';
        p.a.q29_adhook = pick('q29_adhook', [p.persona!, p.persona!]);
        if (R() < 0.55) p.a.q28_love = LOVE[Math.floor(R() * LOVE.length)];
        if (R() < 0.7) p.a.q32_honest = HONEST[Math.floor(R() ** 1.3 * HONEST.length)];
        if (!utm && !ref) p.a.q33_source = pick('q33_source', []);
      }
    }
  }
  return { plays, opens, replays: 37 };
}
const DB = build();
const LEADS = (() => {
  const R = rng(77), names = ['pr', 'an', 'sn', 'me', 'ka', 'di', 'ri', 'ta', 'ay', 'ro'];
  return Array.from({ length: 46 }, (_, i) => {
    const email = R() < 0.6, male = R() < 0.18;
    return { id: 46 - i, type: email ? 'email' : 'whatsapp', contact: email ? `${names[Math.floor(R() * 10)]}${'•'.repeat(4 + Math.floor(R() * 6))}@${R() < 0.8 ? 'gmail.com' : 'outlook.com'}` : `+9198${'•'.repeat(6)}${10 + Math.floor(R() * 89)}`,
      consent: R() < 0.7, segment: male ? 'male_side_quest' : 'women_core', persona: male ? null : Object.keys(PERSONAS)[Math.floor(R() * 5)], mens_line: male && R() < 0.8, at: new Date(Date.now() - i * 0.9 * DAY - R() * DAY).toISOString() };
  });
})();

// ---------- the same sums as admin.py ----------
const channelOf = (p: Play) => (p.utm ? ({ whatsapp: 'whatsapp', instagram: 'instagram', creator: 'creator', qr: 'qr' } as Record<string, string>)[p.utm] ?? 'other' : p.ref ? 'referral' : 'direct');
const flags = (p: Play, kind: 'green' | 'red'): string[] => { const x = p.a.q16_flags?.[kind]; return x ? (Array.isArray(x) ? x : [x]) : []; };
const flagItems = (): [string, string][] => FIELDS.q16_flags.items.map((i: any) => [i.value, i.short || i.label]);
const PSEUDO: Record<string, { title: string; get: (p: Play) => string[]; answered?: (p: Play) => boolean; options: () => [string, string][] }> = {
  persona: { title: 'Persona', get: (p) => (p.persona ? [p.persona] : []), options: () => Object.entries(PERSONAS) },
  city_tier: { title: 'City tier', get: (p) => (p.tier ? [String(p.tier)] : []), options: () => Object.entries(TIERS) },
  channel: { title: 'Where they came from', get: (p) => [channelOf(p)], options: () => Object.entries(CHANNELS) },
  flags_green: { title: 'Non-negotiables (green flags)', get: (p) => flags(p, 'green'), options: flagItems },
  flags_red: { title: 'Cares least about (red flag)', get: (p) => flags(p, 'red'), answered: (p) => flags(p, 'green').length > 0, options: flagItems },
};
const optionsOf = (k: string): [string, string][] => (PSEUDO[k] ? PSEUDO[k].options() : (FIELDS[k].options ?? []).map((o: any) => [o.value, o.label]));
const titleOf = (k: string) => (PSEUDO[k] ? PSEUDO[k].title : FIELDS[k].title + (BODY[k] ? ` (${BODY[k]})` : ''));
function getter(k: string): [(p: Play) => string[], (p: Play) => boolean] {
  if (PSEUDO[k]) return [PSEUDO[k].get, PSEUDO[k].answered ?? ((p) => PSEUDO[k].get(p).length > 0)];
  const get = (p: Play): string[] => { const v = p.a[k]; return Array.isArray(v) ? v : v !== undefined && v !== null && v !== '' && typeof v !== 'object' ? [v] : []; };
  return [get, (p) => get(p).length > 0];
}
function dist(k: string, rows: Play[]) {
  const [get, answered] = getter(k);
  const c = new Map<string, number>();
  let n = 0;
  for (const r of rows) if (answered(r)) { n++; for (const v of new Set(get(r))) c.set(v, (c.get(v) ?? 0) + 1); }
  const f = FIELDS[k];
  return { key: k, title: titleOf(k), base: rows.length, ordered: ORDERED.has(k), ...(PSEUDO[k] ? {} : { type: f.type, multi: !!f.multi, screen: f.screen }), n,
    options: optionsOf(k).map(([value, label]) => ({ value, label, count: c.get(value) ?? 0 })) };
}
function crosstab(rows: Play[], row: string, col: string) {
  const [rget] = getter(row), [cget, canswered] = getter(col);
  const n = new Map<string, number>(), cells = new Map<string, Record<string, number>>();
  let total = 0;
  for (const r of rows) {
    if (!canswered(r)) continue;
    const mine = new Set(rget(r)), picks = new Set(cget(r));
    if (mine.size) total++;
    for (const a of mine) { n.set(a, (n.get(a) ?? 0) + 1); const cell = cells.get(a) ?? {}; for (const p of picks) cell[p] = (cell[p] ?? 0) + 1; cells.set(a, cell); }
  }
  return { row, col, row_title: titleOf(row), col_title: titleOf(col), cols: optionsOf(col).map(([value, label]) => ({ value, label })),
    rows: optionsOf(row).filter(([v]) => n.get(v)).map(([value, label]) => ({ value, label, n: n.get(value)!, cells: cells.get(value) ?? {} })), n: total };
}

interface Flt { segment: 'women_core' | 'male_side_quest'; from: string | null; age: string[]; tier: string[]; persona: string[]; quality: string }
const parse = (q: URLSearchParams): Flt => ({ segment: (q.get('segment') as Flt['segment']) ?? 'women_core', from: q.get('from'), age: q.getAll('age'), tier: q.getAll('tier'), persona: q.getAll('persona'), quality: q.get('quality') ?? 'clean' });
const inDates = (f: Flt, t: number) => !f.from || istDay(t) >= f.from;
function base(f: Flt, completedOnly = true): Play[] {
  return DB.plays.filter((p) => inDates(f, p.started)
    && (!completedOnly || (p.done1 !== null && p.segment === f.segment))
    && (!f.age.length || (p.age !== null && f.age.includes(p.age))) && (!f.tier.length || (p.tier !== null && f.tier.includes(String(p.tier))))
    && (!f.persona.length || f.segment !== 'women_core' || (p.persona !== null && f.persona.includes(p.persona)))
    && (!completedOnly || f.quality === 'all' || (f.quality === 'clean' ? p.attention !== false && !p.speeder : p.attention === false || p.speeder)));
}
const median = (xs: number[]) => { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function report(f: Flt) {
  const rows = base(f);
  const allDone = base({ ...f, age: [], tier: [], persona: [], quality: 'all' });
  const opens = [...DB.opens].filter(([d]) => !f.from || d >= f.from).reduce((s, [, n]) => s + n, 0);
  const secs = rows.map((r) => r.seconds!).filter(Boolean);
  const stage2 = rows.filter((r) => r.done2).length;
  const today = Math.floor((Date.now() + IST) / DAY) * DAY - IST;
  const perDay = new Map<string, number>();
  for (const r of rows) perDay.set(istDay(r.done1!), (perDay.get(istDay(r.done1!)) ?? 0) + 1);
  const cities = new Map<string, { typed: string; clean: string; status: string; tier: number; n: number }>();
  for (const r of rows) if (r.city) { const c = cities.get(r.city) ?? { typed: r.city, clean: r.clean!, status: r.cstat, tier: r.tier!, n: 0 }; c.n++; cities.set(r.city, c); }
  const keys = Object.keys(FIELDS).filter((k) => [f.segment, 'all'].includes(FIELDS[k].segment) && !['text', 'city', 'flags'].includes(FIELDS[k].type) && k !== 'q1_mode');
  const women = f.segment === 'women_core';
  const extra = ['persona', 'city_tier', 'channel', ...(women ? ['flags_green', 'flags_red'] : [])];
  const combos: [string, string, string][] = women
    ? [['vibe_cov', 'q12_vibe', 'q13_coverage'], ['act_venue', 'q7_activities', 'q8_venue'], ['age_vibe', 'q2_age', 'q12_vibe'], ['peeve_tier', 'city_tier', 'q15_peeves'], ['persona_flags', 'persona', 'flags_green'],
      ['payer_spend', 'q17a_payer', 'q20_spend'], ['persona_ad', 'persona', 'q29_adhook']]
    : [['budget_friction', 'm3_budget', 'm2_gift_friction'], ['who_features', 'm1_women', 'm4_features'], ['tier_budget', 'city_tier', 'm3_budget']];
  const texts = rows.flatMap((r) => ['q28_love', 'q32_honest'].filter((k) => typeof r.a[k] === 'string').map((k) => ({ k, t: r.a[k] as string, th: themesOf(r.a[k]) }))).slice(-3000);
  const words = Object.fromEntries(['all', 'q32_honest', 'q28_love'].map((s) => [s, wordsOf(texts.filter((x) => s === 'all' || x.k === s).map((x) => x.t))]));
  const refs = new Map<string, number>();
  for (const r of rows) if (r.ref) refs.set(r.ref, (refs.get(r.ref) ?? 0) + 1);
  const owners = new Map(DB.plays.filter((p) => refs.has(p.share)).map((p) => [p.share, p]));
  const top = [...refs].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([code, friends]) => ({ code, friends, kind: owners.has(code) ? 'player' : 'campaign', pass_no: owners.get(code)?.pass ?? null,
    persona: owners.get(code)?.persona ? PERSONAS[owners.get(code)!.persona!] : null }));
  const started = DB.plays.filter((p) => inDates(f, p.started)), seg = started.filter((p) => p.segment === f.segment);
  const reached = (step: number) => seg.filter((p) => p.done1 !== null || p.step >= step).length, done1 = seg.filter((p) => p.done1).length;
  const funnel: [string, number][] = [['Opened the link', opens], ['Started playing', started.length], ...(women
    ? [['S01 · chose her own quest', seg.length], ['S02 · twin made', reached(1)], ['S05 · movement done', reached(2)], ['S12 · pet peeves smashed', reached(3)], ['S13 · flags voted', reached(4)],
      ['S16 · prices done', reached(5)], ['S19 · Player Card', done1], ['S21 · Bonus round', seg.filter((p) => p.done2).length]]
    : [['S01 · chose the ally quest', seg.length], ['M1 · who he shops for', reached(1)], ['M4 · gifting done', reached(2)], ['Founding Ally Pass', done1]]) as [string, number][]];
  return {
    referrals: { friends: [...refs.values()].reduce((s, n) => s + n, 0), codes: refs.size, player_codes: [...refs.keys()].filter((c) => owners.has(c)).length, top },
    segment: f.segment, base: rows.length,
    kpis: { opens, built: rows.length, built_all: allDone.length, completion: opens ? allDone.length / opens : null, bonus: stage2, bonus_rate: rows.length ? stage2 / rows.length : null,
      median_seconds: secs.length ? median(secs) : null, referral_rate: rows.length ? rows.filter((r) => r.ref).length / rows.length : null, leads: LEADS.filter((l) => l.segment === f.segment).length },
    quality: { attention_failed: allDone.filter((r) => r.attention === false).length, speeders: allDone.filter((r) => r.speeder).length, straightliners: allDone.filter((r) => r.straight).length,
      contradictions: allDone.filter((r) => r.contra.length).length, quick_tap: allDone.filter((r) => r.quick).length, possible_duplicates: allDone.filter((r) => r.dup).length, replays_excluded: DB.replays },
    funnel: funnel.map(([label, n]) => ({ label, n })),
    daily: Array.from({ length: 21 }, (_, i) => { const day = istDay(today - (20 - i) * DAY); return { day, n: perDay.get(day) ?? 0 }; }),
    cities: [...cities.values()].sort((a, b) => b.n - a.n).slice(0, 60),
    dist: Object.fromEntries([...keys, ...extra].map((k) => [k, dist(k, rows)])),
    xt: Object.fromEntries(combos.map(([name, a, b]) => [name, crosstab(rows, a, b)])),
    text: { answers: texts, words, word_theme: Object.fromEntries(Object.values(words).flat().map(([w]) => [w, themesOf(w)[0] ?? null])), themes: THEMES.map(({ id, label }) => ({ id, label })) },
  };
}

function rowsView(q: URLSearchParams) {
  const f = parse(q), status = q.get('status') ?? 'completed', needle = (q.get('q') ?? '').trim().toLowerCase();
  let rows = base(f, status === 'completed');
  if (status === 'started') rows = rows.filter((p) => p.segment === f.segment || p.segment === null);
  if (needle) rows = rows.filter((p) => [p.id, p.city, p.persona, p.ref, JSON.stringify(p.a)].some((x) => x?.toLowerCase().includes(needle)));
  rows = rows.slice().sort((a, b) => b.started - a.started);
  const limit = Number(q.get('limit') ?? 50), offset = Number(q.get('offset') ?? 0), iso = (t: number | null) => (t ? new Date(t).toISOString() : null);
  return { total: rows.length, rows: rows.slice(offset, offset + limit).map((r) => ({
    response_id: r.id, created_at: iso(r.started), updated_at: iso(r.updated), completed_at: iso(r.done1), last_save_point: r.screen, segment: r.segment, utm_source: r.utm, channel: channelOf(r), ref_code: r.ref,
    city_raw: r.city, city_clean: r.clean, city_status: r.cstat, city_tier: r.tier, persona: r.persona, age: r.age, seconds: r.seconds, bonus: !!r.done2, pass_no: r.pass, attention_passed: r.attention, speeder: r.speeder,
    straightliner: r.straight, contradictions: r.contra, possible_duplicate: r.dup, quick_tap: r.quick, answers: r.a })) };
}

const ME = { email: 'you@sample.local', role: 'admin' };
/** Stands in for fetch() to /admin/api in sample mode. */
export async function sampleApi(path: string, _init?: RequestInit): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 140)); // long enough to see the loading states
  const [route, query = ''] = path.split('?');
  const q = new URLSearchParams(query);
  switch (route) {
    case '/auth/me': case '/auth/verify': return ME;
    case '/auth/request-code': case '/auth/logout': return { ok: true };
    case '/meta': return { version: S.version, personas: S.personas.map((p: any) => ({ id: p.id, name: p.name })), speeder_seconds: S.quality.speederStage1Seconds,
      screens: S.screens.map((x: any) => ({ id: x.id, title: x.title, segment: x.segment ?? 'women_core', stage: x.stage ?? 1 })), fields: FIELDS, channels: CHANNELS, me: ME };
    case '/access': return { people: [ME, { email: 'analyst@sample.local', role: 'viewer' }], dashboard_url: `${location.origin}${import.meta.env.BASE_URL}admin/` };
    case '/report': return report(parse(q));
    case '/crosstab': return crosstab(base(parse(q)), q.get('row')!, q.get('col')!);
    case '/rows': return rowsView(q);
    case '/leads': return LEADS;
    default: throw new Error(`Sample mode has no ${route}`);
  }
}
