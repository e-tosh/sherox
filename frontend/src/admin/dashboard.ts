// The research report: one page, sections in the order of the design
// (Reach → Who she is → Movement → Style and fit → Real bodies → Price → Shopping → Community → Text → Compare).
import { h, icon } from './dom';
import {
  area, boneRows, butterfly, curveOf, denom, Dist, distTable, dotplot, empty, fmtN, fmtP, funnel, heatmap, hbars, Opt, panel, priceCurve, rupees,
  stack100, stackTable, StackRow, table, V, vcols, XT, xtTable,
} from './charts';

export interface Report {
  segment: 'women_core' | 'male_side_quest'; base: number;
  kpis: { opens: number; built: number; built_all: number; completion: number | null; bonus: number; bonus_rate: number | null;
    median_seconds: number | null; referral_rate: number | null; leads: number };
  quality: Record<string, number>;
  funnel: { label: string; n: number }[];
  daily: { day: string; n: number }[];
  cities: { typed: string; clean: string; status: 'listed' | 'fixed' | 'unknown'; tier: number; n: number }[];
  dist: Record<string, Dist>;
  xt: Record<string, XT>;
  referrals: { friends: number; codes: number; player_codes: number; top: { code: string; friends: number; kind: 'player' | 'campaign'; pass_no: number | null; persona: string | null }[] };
  text: { answers: { k: string; t: string; th: string[] }[]; words: Record<string, [string, number][]>; word_theme: Record<string, string | null>;
    themes: { id: string; label: string }[] };
}

const qno = (key: string) => (/^q(\d+[a-z]?)_/.exec(key)?.[1] ? `Q${/^q(\d+[a-z]?)_/.exec(key)![1]}` : /^m(\d)_/.exec(key) ? `M${/^m(\d)_/.exec(key)![1]}` : '');
/** One section of the page. The shell builds the section navigation from these (`data-nav` is the short name shown there). */
const sect = (title: string, nav: string, ...kids: (Node | null)[]) => h('section', { class: 'sect', id: `s-${nav.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, 'data-nav': nav },
  h('h2', { class: 'sec' }, title), ...kids);
const sec = (title: string, ...kids: (Node | null)[]) => sect(title, title, h('div', { class: 'grid' }, ...kids));
const top = (d: Dist | undefined) => (d?.options ?? []).reduce<Opt | null>((m, x) => (!m || x.count > m.count ? x : m), null);
const shareOf = (d: Dist | undefined, o: Opt | null) => (d && o && denom(d) ? o.count / denom(d) : null);

/** Bar panel for one question. */
function bars(r: Report, key: string, title: string, o: { span?: 1 | 2 | 3; sub?: string } = {}) {
  const d = r.dist[key];
  if (!d) return null;
  return panel({ title, sub: o.sub ?? `${qno(key)}${d.multi ? ' · pick several, so shares add to more than 100%' : ''}`, n: d.n, span: o.span,
    body: hbars(d), table: () => distTable(d) });
}
function cols(r: Report, key: string, title: string, span?: 1 | 2 | 3) {
  const d = r.dist[key];
  return d ? panel({ title, sub: qno(key), n: d.n, span, body: vcols(d), table: () => distTable(d) }) : null;
}
function heat(r: Report, name: string, title: string, sub: string, rowHead: string, colHead: string) {
  const x = r.xt[name];
  return x ? panel({ title, sub, n: x.n, span: 3, body: heatmap(x, { rowHead, colHead }), table: () => xtTable(x) }) : null;
}

// ---------- key findings ----------
function findings(r: Report): HTMLElement {
  const d = r.dist;
  const lines: [string, Node[]][] = [];
  const B = (s: string) => h('b', null, s);
  const small = (n: number) => (n < 30 ? h('span', { class: 'muted' }, ` (small sample: ${n})`) : null);
  if (r.segment === 'women_core') {
    const peeve = top(d.q15_peeves);
    if (peeve) lines.push(['Pet peeve', [h('span', null, 'Top pet peeve: '), B(peeve.label), h('span', null, ` — ${fmtP(shareOf(d.q15_peeves, peeve))} of women who answered picked it.`), small(d.q15_peeves.n) as Node]]);
    const must = top(d.flags_green);
    if (must && d.flags_green.n) lines.push(['Must-have', [h('span', null, 'The non-negotiable: '), B(must.label), h('span', null, ` — a top-two must-have for ${fmtP(shareOf(d.flags_green, must))}.`)]]);
    // the highest price at least half of everyone still calls fair
    const half = ([['q22_leggings', 'squat-proof leggings'], ['q21_bra', 'a wire-free sports bra'], ['q23_coord', 'a matching set']] as const)
      .map(([k, what]) => ({ what, n: d[k]?.n ?? 0, p: d[k] ? curveOf(d[k], what).points.filter((x) => x.share >= 0.5).pop() : undefined })).filter((x) => x.p);
    if (half.length) lines.push(['Price', [h('span', null, 'At least half call these prices fair: '), ...half.flatMap((x, i) => [h('span', null, i ? ', ' : ''), B(rupees(x.p!.price)), h('span', null, ` for ${x.what}`)]), h('span', null, '.'), small(half[0].n) as Node]]);
    const wear = d.q27a_wear, want = d.q27b_aspire;
    if (wear?.n && want?.n) {
      const gap = want.options!.filter((o) => !['none', 'other', 'local'].includes(o.value)).map((o) => ({ o, g: o.count / want.n - (wear.options!.find((x) => x.value === o.value)?.count ?? 0) / wear.n })).sort((p, q) => q.g - p.g)[0];
      if (gap?.g > 0) lines.push(['Wish list', [h('span', null, 'Wanted far more than worn: '), B(gap.o.label), h('span', null, ` (wanted by ${fmtP(gap.o.count / want.n)}, worn by ${fmtP(gap.o.count / want.n - gap.g)}).`)]]);
    }
    const vibe = top(d.q12_vibe);
    if (vibe) lines.push(['Outfit', [h('span', null, 'Most-picked vibe: '), B(vibe.label), h('span', null, ` (${fmtP(shareOf(d.q12_vibe, vibe))}).`)]]);
    const bar = top(d.q9_barrier);
    if (bar && d.q9_barrier.n) lines.push(['Barrier', [h('span', null, 'For women not moving now, the biggest barrier is '), h('b', null, '“', bar.label, '”'), h('span', null, ` (${fmtP(shareOf(d.q9_barrier, bar))}).`), small(d.q9_barrier.n) as Node]]);
    const meet = d.q30_meetups;
    if (meet?.n) {
      const no = meet.options!.find((o) => o.value === 'not_my_thing')?.count ?? 0;
      lines.push(['Community', [B(fmtP((meet.n - no) / meet.n)), h('span', null, ' would join at least one free women-first meet-up — a ready community.')]]);
    }
    const pers = top(d.persona);
    if (pers) lines.push(['Persona', [h('span', null, 'Biggest persona: '), B(pers.label), h('span', null, ` (${fmtP(shareOf(d.persona, pers))}).`)]]);
  } else {
    const fr = top(d.m2_gift_friction);
    if (fr) lines.push(['What stops him', [h('span', null, 'What stops men gifting activewear most: '), B(fr.label), h('span', null, ` (${fmtP(shareOf(d.m2_gift_friction, fr))}).`), small(d.m2_gift_friction.n) as Node]]);
    const bud = top(d.m3_budget);
    if (bud) lines.push(['Price', [h('span', null, 'Most common gifting budget: '), B(bud.label), h('span', null, ` (${fmtP(shareOf(d.m3_budget, bud))}).`)]]);
    const feat = top(d.m4_features);
    if (feat) lines.push(['Gift feature', [h('span', null, 'The feature that would make them buy: '), B(feat.label), h('span', null, ` (${fmtP(shareOf(d.m4_features, feat))}).`)]]);
    const ml = d.m7_mens_line;
    if (ml?.n) {
      const c = (v: string) => ml.options!.find((o) => o.value === v)?.count ?? 0;
      lines.push(['Men’s line', [B(fmtP((c('yes') + c('maybe')) / ml.n)), h('span', null, ' are interested (yes or maybe) in a men’s line later.')]]);
    }
  }
  const themes = themeCounts(r, 'all');
  if (themes[0]?.n) lines.push(['Own words', [h('span', null, 'In their own words, the biggest theme is '), B(themes[0].label.toLowerCase()), h('span', null, ` (${fmtN(themes[0].n)} answers).`)]]);
  return h('div', { class: 'findings' },
    lines.length ? h('ol', null, lines.map(([e, kids]) => h('li', null, h('span', { class: 'tag' }, e), h('p', null, ...kids.filter(Boolean))))) : empty('Findings appear once people have played.'),
    h('p', { class: 'note' }, 'Findings rewrite themselves as data and filters change. Shares follow the “% of those who answered” view.'));
}

// ---------- compare any two ----------
export function compare(r: Report, fields: Record<string, any>, load: (row: string, col: string) => Promise<XT>) {
  const pseudo: [string, string][] = [['persona', 'Persona'], ['city_tier', 'City tier'], ['channel', 'Where they came from'], ['flags_green', 'Must-haves (green flags)'], ['flags_red', 'Cares least about (red flag)']];
  const keys = Object.keys(r.dist).filter((k) => !k.startsWith('av_') && k !== 'attn_check')
    .filter((k) => !(k === 'persona' && r.segment !== 'women_core'));
  const label = (k: string) => pseudo.find(([p]) => p === k)?.[1] ?? `${qno(k)} · ${fields[k]?.label ?? fields[k]?.title ?? k}`;
  const sel = (v: string) => h('select', { class: 'sel' }, keys.map((k) => h('option', { value: k, selected: k === v }, label(k)))) as HTMLSelectElement;
  const def = r.segment === 'women_core' ? ['q12_vibe', 'q20_spend'] : ['m1_women', 'm3_budget'];
  const a = sel(sessionStorage.getItem(`cmp-a-${r.segment}`) ?? def[0]);
  const b = sel(sessionStorage.getItem(`cmp-b-${r.segment}`) ?? def[1]);
  const out = h('div', { class: 'cmp-out' }, boneRows(6));
  const nline = h('p', { class: 'nline' });
  const foot = h('footer', { class: 'box-f' }, nline);
  const run = async () => {
    sessionStorage.setItem(`cmp-a-${r.segment}`, a.value);
    sessionStorage.setItem(`cmp-b-${r.segment}`, b.value);
    if (a.value === b.value) { out.replaceChildren(empty('Pick two different questions.')); return; }
    try {
      const x = await load(a.value, b.value);
      const d = h('details', { class: 'vt' }, h('summary', null, icon('table', 14), 'View as table'), h('div', { class: 'vt-b' }, xtTable(x)));
      out.replaceChildren(heatmap(x, { rowHead: qno(a.value) || label(a.value), colHead: qno(b.value) || label(b.value) }));
      foot.replaceChildren(nline, d);
      nline.replaceChildren(...(x.n > 0 && x.n < 30 ? [icon('warn', 13)] : []), `n = ${fmtN(x.n)}${x.n > 0 && x.n < 30 ? ' · small sample, read with care' : ''}`);
      nline.classList.toggle('small', x.n > 0 && x.n < 30);
    } catch (e: any) { out.replaceChildren(empty(e.message)); }
  };
  a.onchange = run; b.onchange = run;
  void run();
  return h('section', { class: 'box s3 cmp' },
    h('header', { class: 'box-h' }, h('h3', null, 'Pick two questions to see them in one chart'),
      h('p', { class: 'sub' }, 'Rows = first question. Each cell = share of that row who picked the column answer.')),
    h('div', { class: 'cmp-sel' }, h('label', null, h('span', null, 'Rows'), a), h('span', { class: 'cmp-x', 'aria-hidden': 'true' }, '×'), h('label', null, h('span', null, 'Columns'), b)),
    h('div', { class: 'box-b' }, out), foot);
}

// ---------- text ----------
function themeCounts(r: Report, scope: string) {
  const ans = r.text.answers.filter((a) => scope === 'all' || a.k === scope);
  return r.text.themes.map((t) => {
    const hits = ans.filter((a) => a.th.includes(t.id));
    return { ...t, n: hits.length, share: ans.length ? hits.length / ans.length : 0, quotes: [...new Set(hits.map((a) => a.t).reverse())].slice(0, 2) };
  }).sort((a, b) => b.n - a.n);
}

function textSection(r: Report) {
  let scope = 'all';
  const host = h('div', { class: 'grid' });
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Which typed answers' });
  const draw = () => {
    tabs.replaceChildren(...([['all', 'All text'], ['q32_honest', 'Q32 · brutally honest'], ['q28_love', 'Q28 · what she’d love']] as const)
      .map(([v, l]) => h('button', { class: scope === v ? 'on' : '', 'aria-pressed': String(scope === v), onclick: () => { scope = v; draw(); } }, l)));
    const ans = r.text.answers.filter((a) => scope === 'all' || a.k === scope);
    const words = r.text.words[scope] ?? [];
    const th = themeCounts(r, scope);
    const max = Math.max(...words.map(([, n]) => n), 1);
    const cloud = words.length
      ? h('div', { class: 'cloud' }, words.slice().sort((x, y) => x[0].localeCompare(y[0])).map(([w, n]) =>
        h('span', { class: n / max > 0.5 ? 'hot' : '', style: `font-size:${12 + (n / max) * 24}px`, 'data-tip': `“${w}” — in ${n} of ${fmtN(ans.length)} answers` }, w)))
      : empty('No typed answers yet.');
    host.replaceChildren(
      panel({ title: 'Word cloud', sub: 'Bigger and darker = said more often', n: ans.length, span: 3, body: cloud }),
      panel({ title: 'Themes', sub: 'Similar answers grouped by keywords. One answer can sit in several themes.', n: ans.length, span: 3,
        body: th.some((t) => t.n) ? h('div', { class: 'themes' }, th.filter((t) => t.n).map((t) => h('div', { class: 'theme' },
          h('div', { class: 'theme-h' }, h('b', null, t.label), h('span', null, V.mode === 'count' ? fmtN(t.n) : fmtP(t.share))),
          h('span', { class: 'theme-t', 'data-tip': `${t.label}: ${fmtN(t.n)} of ${fmtN(ans.length)} answers (${fmtP(t.share)})` }, h('i', { style: `width:${t.share * 100}%` })),
          t.quotes.map((q) => h('q', null, q))))) : empty('No typed answers yet.'),
        table: () => table(['Theme', 'Answers', 'Share'], th.map((t) => [t.label, fmtN(t.n), fmtP(t.share)])) }),
      panel({ title: 'Latest answers', sub: 'Newest first, exactly as typed', n: ans.length, span: 3,
        body: ans.length ? h('ol', { class: 'quotes' }, ans.slice(-40).reverse().map((a) => h('li', null, h('small', null, a.k === 'q32_honest' ? 'Q32' : 'Q28'), a.t))) : empty('No typed answers yet.') }),
    );
  };
  draw();
  return sect('In her words', 'In her words', h('div', { class: 'text-tabs' }, tabs), host);
}

// ---------- the page ----------
export function dashboard(r: Report, fields: Record<string, any>, loadXT: (row: string, col: string) => Promise<XT>): Node[] {
  const d = r.dist;
  const k = r.kpis;
  const women = r.segment === 'women_core';
  const kpi = (label: string, value: string, sub: string, tip?: string) => h('div', { class: 'kpi', 'data-tip': tip }, h('dt', null, label), h('dd', null, h('b', null, value), h('small', null, sub)));

  const tierD = d.city_tier;
  const cityTable = r.cities.length ? h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl cities' },
    h('thead', null, h('tr', null, h('th', null, 'Typed by her'), h('th', null, 'After city-fix'), h('th', null, 'Tier'), h('th', { class: 'r' }, 'n'))),
    h('tbody', null, r.cities.slice(0, 10).map((c) => h('tr', null, h('td', null, c.typed),
      h('td', { class: `cf ${c.status}`, 'data-tip': { listed: 'On our city list', fixed: 'Fixed by the city-fix script', unknown: 'Not on any list — counted as Tier 3. Worth a check.' }[c.status] },
        c.status === 'unknown' ? icon('warn', 13) : c.status === 'fixed' ? icon('check', 13) : null, c.clean),
      h('td', null, `Tier ${c.tier}`), h('td', { class: 'r' }, fmtN(c.n))))))) : empty('No cities yet.');

  const vc = r.xt.vibe_cov;
  const covKeys = (d.q13_coverage?.options ?? []).map((o) => ({ key: o.value, label: o.label }));
  const vcRows: StackRow[] = vc ? vc.rows.map((row) => ({ label: row.label, total: row.n, segs: covKeys.map((c) => ({ key: c.key, count: row.cells[c.key] ?? 0 })) })) : [];

  // Two questions with the same answers, drawn as two dots per answer.
  const twoDots = (a: string, la: string, b: string, lb: string, title: string, sub: string, note: string) => {
    if (!d[a]?.options || !d[b]?.options) return null;
    const x: XT = { row: a, col: a, row_title: '', col_title: '', n: Math.max(d[a].n, d[b].n), cols: d[a].options!.map((o) => ({ value: o.value, label: o.label })),
      rows: ([[a, la], [b, lb]] as const).map(([k, l]) => ({ value: k, label: l, n: d[k].n, cells: Object.fromEntries(d[k].options!.map((o) => [o.value, o.count])) })) };
    return panel({ title, sub, n: x.n, span: 3, body: x.n ? dotplot(x, x.rows, x.cols, note) : empty(),
      table: () => table(['Answer', la, lb], x.cols.map((c) => [c.label, ...x.rows.map((g) => (V.mode === 'count' ? fmtN(g.cells[c.value]) : fmtP(g.n ? g.cells[c.value] / g.n : null)))])) });
  };
  const curves = ([['q21_bra', 'Sports bra', 0], ['q22_leggings', 'Leggings', 1], ['q23_coord', 'Matching set', 2]] as const).filter(([k]) => d[k]).map(([k, l, slot]) => curveOf(d[k], l, slot));

  // Body questions: which follow-up each player saw depends on Q12b.
  const bodyLabel: Record<string, string> = { q12c_periods: 'period days', q12c_pregnancy: 'pregnancy or nursing', q12c_heat: 'hot flashes', q12c_joints: 'stiff joints', q12c_skin: 'sensitive skin' };
  const body = Object.keys(bodyLabel).filter((x) => d[x]?.n);

  const avatar = d.av_skin ? panel({ title: 'Twin she built', sub: 'Skin tone and hair picked on the first screen', n: d.av_skin.n,
    body: [hbars(d.av_skin), h('p', { class: 'note' }, 'Hair'), d.av_hair ? hbars(d.av_hair) : empty()],
    table: () => distTable(d.av_hair ?? d.av_skin) }) : null;

  const quality = r.quality;
  const qualityPanel = panel({ title: 'Data quality', sub: 'Across everyone who finished in this date range. “Clean” leaves out failed attention checks and speeders.', span: 2,
    body: h('dl', { class: 'qgrid' }, ([['attention_failed', 'Failed the attention check', 'Left out of Clean'], ['speeders', 'Too fast to have read it', 'Left out of Clean'], ['quick_tap', 'Rushed the flag vote', 'Flagged, kept'],
      ['contradictions', 'Contradicting answers', 'Flagged, kept'], ['possible_duplicates', 'Possible duplicate device', 'Flagged, kept'], ['replays_excluded', 'Replays kept out of the data', 'Never in the data']] as const)
      .map(([key, label, what]) => { const n = quality[key] ?? 0, warn = n > 0 && key !== 'replays_excluded';
        return h('div', { class: `q${warn ? ' warn' : ''}` }, h('dt', null, label), h('dd', null, h('b', null, warn ? icon('warn', 16) : null, fmtN(n)), h('small', null, what))); })) });

  const reach = sec('Reach',
    panel({ title: 'Where players drop off', sub: women ? 'From link open to the Bonus Stage · date filter only' : 'From link open to the Founding Ally Pass · date filter only', span: 3,
      body: funnel(r.funnel), table: () => table(['Step', 'Players', 'Of link opens', 'From previous step'], r.funnel.map((s, i) => [s.label, fmtN(s.n), fmtP(r.funnel[0].n ? s.n / r.funnel[0].n : null), i ? fmtP(r.funnel[i - 1].n ? s.n / r.funnel[i - 1].n : null) : '–'])) }),
    panel({ title: women ? 'Twins built per day' : 'Passes earned per day', sub: 'Last 21 days', n: r.daily.reduce((s, x) => s + x.n, 0), span: 2, body: area(r.daily),
      table: () => table(['Day', 'Built'], r.daily.slice().reverse().map((x) => [x.day, fmtN(x.n)])) }),
    d.channel ? panel({ title: 'Where players came from', sub: 'Tracked link (utm) or a friend’s ref code', n: d.channel.n, body: hbars(d.channel), table: () => distTable(d.channel) }) : null,
    tierD ? panel({ title: 'City tier', sub: 'After the city-fix script', n: tierD.n, body: hbars(tierD), table: () => distTable(tierD) }) : null,
    panel({ title: 'Who brings friends', sub: 'Every Player Card shares the game link with ?ref=<code>. Friends who finished, per code', n: r.referrals.friends, span: 2,
      body: r.referrals.top.length ? [h('p', { class: 'note' }, `${fmtN(r.referrals.friends)} finished players came through ${fmtN(r.referrals.codes)} codes (${fmtN(r.referrals.player_codes)} from players’ cards, the rest campaign codes such as a creator’s).`),
        table(['Code', 'Whose', 'Friends who finished'], r.referrals.top.map((x) => [h('code', null, x.code), x.kind === 'player' ? `Player${x.pass_no ? ` #${x.pass_no}` : ''}${x.persona ? ` · ${x.persona}` : ''}` : 'Campaign code', fmtN(x.friends)]), { num: [2] })]
        : empty('No referrals yet. They appear when someone opens a friend’s shared card link.') }),
  );

  const kpis = h('dl', { class: 'kpis' },
    kpi('Link opens', fmtN(k.opens), 'one per device per day', 'Counted when /play loads. Reloads on the same day count once.'),
    kpi(women ? 'Twins built' : 'Ally passes', fmtN(k.built), women ? 'reached the Player Card' : 'finished the side quest', 'After the filters and data-quality setting above.'),
    kpi('Completion', fmtP(k.completion), 'of link opens', `${fmtN(k.built_all)} finished of ${fmtN(k.opens)} link opens (all data).`),
    women ? kpi('Bonus Stage', fmtP(k.bonus_rate), 'of card holders', `${fmtN(k.bonus)} finished the Bonus Stage.`) : kpi('Waitlist', fmtN(k.leads), 'want the men’s line news'),
    kpi('Median time', k.median_seconds ? `${(k.median_seconds / 60).toFixed(1)} min` : '–', women ? 'to the card' : 'to the pass'),
    kpi('Via referral', fmtP(k.referral_rate), 'came from a friend’s link'));

  const out: Node[] = [sect('Headline numbers', 'KPIs', kpis), sect('Key findings', 'Key findings', findings(r)), reach];

  if (women) {
    out.push(sec('Who she is',
      d.persona ? panel({ title: 'Movement Twin personas', sub: 'Which twin each woman turned out to be', n: d.persona.n, span: 2, body: hbars(d.persona), table: () => distTable(d.persona) }) : null,
      cols(r, 'q2_age', 'Age'),
      bars(r, 'q3b_tier', 'How she describes her town'),
      avatar,
      bars(r, 'q5_freq', 'How often she moves'),
    ));
    out.push(sec('Movement',
      bars(r, 'q7_activities', 'What she does', { span: 2 }),
      bars(r, 'q8_venue', 'Where she works out'),
      heat(r, 'act_venue', 'What she does × where', 'Q7 × Q8 · of the women who do each activity, where they mostly work out', 'Activity', 'place'),
      d.q9_barrier ? panel({ title: 'What stops her, and what would help', sub: 'Q9 and Q10 · only women who rarely work out', n: Math.max(d.q9_barrier.n, d.q10_spark?.n ?? 0), span: 3,
        body: butterfly(d.q9_barrier, d.q10_spark, 'What gets in the way', 'What would help her start'),
        table: () => h('div', { class: 'two' }, distTable(d.q9_barrier), d.q10_spark ? distTable(d.q10_spark) : null) }) : null,
    ));
    out.push(sec('Style and fit',
      bars(r, 'q12_vibe', 'The outfit most like her'),
      bars(r, 'q13_coverage', 'Workout coverage'),
      bars(r, 'q17_colours', 'Colours she wears'),
      panel({ title: 'Outfit × coverage', sub: 'Q12 × Q13 · each row adds up to 100%', n: vc?.n, span: 3, body: stack100(vcRows, covKeys), table: () => stackTable(vcRows, covKeys) }),
      heat(r, 'age_vibe', 'Outfit by age', 'Q2 × Q12 · each row adds up to 100%', 'Age', 'outfit'),
      bars(r, 'q10b_influence', 'What decides how covered or fitted', { span: 2 }),
      bars(r, 'q18_size', 'Finds her size'),
      bars(r, 'q15_peeves', 'Pet peeves', { span: 2, sub: 'Q15 · up to three each' }),
      bars(r, 'q11_outside', 'Wears it outside workouts'),
      r.xt.peeve_tier ? panel({ title: 'Pet peeves by city tier', sub: 'Q15 × city tier', n: r.xt.peeve_tier.n, span: 3,
        body: dotplot(r.xt.peeve_tier, r.xt.peeve_tier.rows, r.xt.peeve_tier.cols, 'Dot position = share of women in that tier who picked it.'), table: () => xtTable(r.xt.peeve_tier) }) : null,
      twoDots('flags_green', 'Must-have (green flag)', 'flags_red', 'Cares least (red flag)', 'Must-haves vs don’t-cares', 'Q16 · two green flags each, and one optional red flag', 'Indigo disc far to the right: build this first. Teal diamond far to the right: safe to skip.'),
      heat(r, 'persona_flags', 'Must-haves by persona', 'Persona × Q16 green flags', 'Persona', 'must-have'),
    ));
    out.push(sec('Real bodies',
      bars(r, 'q12b_body', 'What affects her comfort', { span: 3, sub: 'Q12b · optional, adults only · pick several, so shares add to more than 100%' }),
      ...body.map((x) => bars(r, x, `What would help: ${bodyLabel[x]}`, { sub: 'Q12c · only women who picked it above' })),
    ));
    out.push(sec('Price',
      panel({ title: 'How high can the price go?', sub: 'Q21–Q23 · share of women who would call this price, or a higher one, fair', n: Math.max(0, ...curves.map((c) => c.n)), span: 3, body: priceCurve(curves),
        table: () => h('div', { class: 'three' }, curves.map((c) => h('div', null, h('h4', null, c.label), table(['Price', 'Women', 'Share'], c.points.map((p) => [rupees(p.price), fmtN(p.count), fmtP(p.share)]))))) }),
      cols(r, 'q20_spend', 'What she usually spends on one piece', 2),
      bars(r, 'q17a_payer', 'Who pays'),
      heat(r, 'payer_spend', 'Usual spend by who pays', 'Q17a × Q20 · each row adds up to 100%', 'Who pays', 'spend'),
    ));
    out.push(sec('Shopping and brands',
      bars(r, 'q24_channels', 'Where she shops', { span: 2 }),
      bars(r, 'q26_trust', 'What makes her trust a new brand'),
      twoDots('q27a_wear', 'Wears now', 'q27b_aspire', 'Would love to wear', 'Brands she wears vs wants', 'Q27 · a teal diamond far ahead of the indigo disc means she wants it but doesn’t own it', 'Dot position = share of the women who answered.'),
    ));
    out.push(sec('Community',
      bars(r, 'q30_meetups', 'Free women-only meet-ups'),
      bars(r, 'q29_adhook', 'The post that stops her scroll', { sub: 'Q29 · bonus round' }),
      bars(r, 'q33_source', 'How she found the game', { sub: 'Q33 · bonus round, only when the link wasn’t tracked' }),
      heat(r, 'persona_ad', 'Which post works for which persona', 'Persona × Q29', 'Persona', 'post'),
    ));
    out.push(textSection(r));
  } else {
    out.push(sec('Who he is',
      bars(r, 'm1_women', 'Women he’d shop for'),
      cols(r, 'q2_age', 'Age'),
      bars(r, 'm6_trust', 'Brands he trusts'),
    ));
    out.push(sec('Gifting',
      bars(r, 'm2_gift_friction', 'Ever gifted activewear? What stops him'),
      cols(r, 'm3_budget', 'Right gifting budget'),
      bars(r, 'm4_features', 'What would make him buy as a gift'),
      heat(r, 'budget_friction', 'Budget × what stops him', 'M3 × M2', 'Budget', 'friction'),
      heat(r, 'who_features', 'Who he shops for × what would help', 'M1 × M4', 'Shops for', 'feature'),
    ));
    out.push(sec('Home and the men’s line',
      bars(r, 'm5_household', 'What holds the women in his family back'),
      bars(r, 'm7_mens_line', 'Interested in a men’s line later'),
    ));
  }
  out.push(sect('Compare two questions', 'Compare two questions', h('div', { class: 'grid' }, compare(r, fields, loadXT))), sec('Data quality', qualityPanel,
    panel({ title: 'Typed cities, cleaned', sub: 'Q3 as typed → after the city-fix script', n: r.cities.reduce((s, c) => s + c.n, 0), span: 1, body: [cityTable, h('div', { class: 'legend' },
      h('span', null, h('i', { class: 'cf-key fixed' }, icon('check', 11)), 'fixed by script'), h('span', null, h('i', { class: 'cf-key unknown' }, icon('warn', 11)), 'not on our list: check'))] })));
  return out;
}
