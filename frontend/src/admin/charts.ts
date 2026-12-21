// Chart building blocks for the dashboard: plain HTML + SVG, so they print, scale and read like the design.
// Every panel ships a "View as table" and an n line.
//
// Colour does one job per chart (checked with the dataviz palette validator on a white panel):
//   BAR / TOP  one series of unordered answers: every bar indigo, the biggest answer rani pink (and bold).
//   SEQ        answers with an order (age, price, how often) and heatmap cells: one teal ramp, light = low, dark = high.
//   CAT        two to four groups in one chart, always in this order, each with its own mark shape as well.
//   WARN       data-quality warnings only (see admin.css); never used for a series.
import { h, icon } from './dom';

export const INK = '#1F1430';
export const BAR = '#3440C9';
export const TOP = '#D4206F';
const REST = '#8E869B'; // "not applicable" answers at the end of an ordered scale
export const CAT = ['#3440C9', '#00918B', '#E89A00', '#D4206F'];
export const SEQ = ['#66C1BD', '#3EAFAB', '#049895', '#007F7C', '#006461', '#004B49', '#003432'];
/** Heatmap steps: the same teal, starting lighter than SEQ because every cell prints its number. */
const HEAT = ['#DDF2F0', '#B9E4E0', '#8AD0CA', '#52B7B1', '#1E9A95', '#007672', '#004F4D'];
const HEAT0 = '#F1EEF4'; // an empty heatmap cell

/** Ordered answers whose first option is the "most" end (most days, always, Tier 1), so the ramp runs dark → light. */
const MOST_FIRST = new Set(['q5_freq', 'q11_outside', 'q18_size', 'm7_mens_line', 'city_tier', 'q3b_tier']);
/** Kept in survey order, but the order is not "more or less" of anything. */
const NO_RAMP = new Set(['av_skin']);
const OFF_SCALE = new Set(['wouldnt', 'none_yet']);

/** Global display mode, set by the filter bar. */
export const V = { mode: 'pct' as 'pct' | 'count', base: 'answered' as 'answered' | 'all' };

export interface Opt { value: string; label: string; count: number }
export interface Dist { key: string; title: string; n: number; base: number; type?: string; multi?: boolean; ordered?: boolean; screen?: string; options?: Opt[] }
export interface XT { row: string; col: string; row_title: string; col_title: string; n: number;
  cols: { value: string; label: string }[]; rows: { value: string; label: string; n: number; cells: Record<string, number> }[] }

export const fmtN = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n.toLocaleString('en-IN'));
export const fmtP = (r: number | null | undefined) => {
  if (r === null || r === undefined || !isFinite(r)) return '–';
  const p = r * 100;
  return `${p >= 10 || p === 0 ? Math.round(p) : p.toFixed(1)}%`;
};
/** Denominator for a distribution under the current base toggle. */
export const denom = (d: { n: number; base: number }) => (V.base === 'answered' ? d.n : d.base);
/** What a count shows as, under the current % / Count toggle. */
export const show = (c: number, d: number) => (V.mode === 'count' ? fmtN(c) : fmtP(d ? c / d : null));

// ---------- colour helpers ----------
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** The text colour (white or ink) that reads best on a fill. */
export const inkOn = (fill: string) => (ratio(fill, '#FFFFFF') >= ratio(fill, INK) ? '#FFFFFF' : INK);
/** n steps of the ramp, spread across its whole length. */
const seqPick = (n: number) => (n <= 1 ? [SEQ[3]] : Array.from({ length: n }, (_, i) => SEQ[Math.round((i * (SEQ.length - 1)) / (n - 1))]));

/** One colour per answer, plus which one is the top answer. */
function fills(d: Dist, opts: Opt[]): { color: string; top: boolean }[] {
  if (d.ordered && !NO_RAMP.has(d.key)) {
    const on = opts.filter((o) => !OFF_SCALE.has(o.value));
    const ramp = seqPick(Math.min(on.length, SEQ.length));
    if (MOST_FIRST.has(d.key)) ramp.reverse();
    return opts.map((o) => ({ color: OFF_SCALE.has(o.value) ? REST : ramp[Math.min(on.indexOf(o), ramp.length - 1)], top: false }));
  }
  const max = Math.max(...opts.map((o) => o.count), 0);
  const first = d.ordered || !max ? -1 : opts.findIndex((o) => o.count === max);
  return opts.map((_, i) => ({ color: i === first ? TOP : BAR, top: i === first }));
}

// ---------- tooltip (one, shared) ----------
const tip = h('div', { class: 'tip', role: 'tooltip' });
document.body.append(tip);
document.addEventListener('pointerover', (e) => {
  const t = (e.target as HTMLElement).closest?.<HTMLElement>('[data-tip]');
  if (!t) { tip.classList.remove('on'); return; }
  tip.textContent = t.dataset.tip!;
  tip.classList.add('on');
});
document.addEventListener('pointermove', (e) => {
  if (!tip.classList.contains('on')) return;
  const x = Math.max(8, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8));
  const y = e.clientY + 16 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16;
  tip.style.transform = `translate(${x}px, ${y}px)`;
});
addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });

// ---------- panel ----------
export function panel(o: { title: string; sub?: string; n?: number | string; body: Node | Node[]; table?: () => HTMLElement; span?: 1 | 2 | 3; cls?: string }) {
  const kids: Node[] = Array.isArray(o.body) ? o.body : [o.body];
  const small = typeof o.n === 'number' && o.n > 0 && o.n < 30;
  const foot = o.table || o.n !== undefined ? h('footer', { class: 'box-f' },
    o.n !== undefined ? h('p', { class: `nline${small ? ' small' : ''}` }, small ? icon('warn', 13) : null,
      typeof o.n === 'number' ? `n = ${fmtN(o.n)}${small ? ' · small sample, read with care' : ''}` : o.n) : null,
    o.table ? h('details', { class: 'vt' }, h('summary', null, icon('table', 14), 'View as table'), h('div', { class: 'vt-b' }, o.table())) : null) : null;
  return h('section', { class: `box s${o.span ?? 1} ${o.cls ?? ''}` },
    h('header', { class: 'box-h' }, h('h3', null, o.title), o.sub ? h('p', { class: 'sub' }, o.sub) : null),
    h('div', { class: 'box-b' }, ...kids), foot);
}

/** Soft shapes in the place of what is coming, so the page does not jump when it arrives. */
export const bone = (w: string, ht: number) => h('i', { class: 'bone', style: `width:${w};height:${ht}px` });
export const boneRows = (n: number) => h('div', { class: 'bones', role: 'status', 'aria-label': 'Loading' }, Array.from({ length: n }, (_, i) => bone(`${[92, 74, 83, 60, 88, 68, 79, 52][i % 8]}%`, 16)));
export const boneBox = (span: number, rows: number) => h('section', { class: `box s${span}` }, bone('45%', 18), boneRows(rows));

export function empty(msg = 'No answers yet for this view.') {
  return h('p', { class: 'empty' }, msg);
}

export function table(head: string[], rows: (string | number | Node)[][], opts: { num?: number[] } = {}) {
  const num = new Set(opts.num ?? head.map((_, i) => i).slice(1));
  return h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, head.map((x, i) => h('th', { class: num.has(i) ? 'r' : '', scope: 'col' }, x)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c, i) => h('td', { class: num.has(i) ? 'r' : '' }, c)))))));
}

/** Count + share table for a single distribution. */
export function distTable(d: Dist, opts: Opt[] = d.options ?? []) {
  const den = denom(d);
  return table(['Answer', 'Count', 'Share'], opts.map((o) => [o.label, fmtN(o.count), fmtP(den ? o.count / den : null)]));
}

/** A key for a chart with several groups. `mark` 0 = disc, 1 = diamond, 2 = ring; without it, a plain swatch. */
export function legend(items: { label: string; color: string; mark?: number }[]) {
  return h('div', { class: 'legend' }, items.map((i) => h('span', null, h('i', { class: i.mark === undefined ? 'sw' : `mk mk${i.mark}`, style: `--c:${i.color}` }), i.label)));
}

// ---------- horizontal bars ----------
export function hbars(d: Dist) {
  const opts = (d.options ?? []).slice();
  if (!d.ordered) opts.sort((a, b) => b.count - a.count);
  const den = denom(d);
  if (!d.n) return empty();
  const max = Math.max(...opts.map((x) => x.count), 1);
  const f = fills(d, opts);
  return h('div', { class: 'hb' }, opts.map((x, i) => h('div', { class: `hb-row${f[i].top ? ' is-top' : ''}`, 'data-tip': `${x.label}: ${fmtN(x.count)} of ${fmtN(den)} (${fmtP(den ? x.count / den : null)})${f[i].top ? ' · top answer' : ''}` },
    h('span', { class: 'hb-l' }, x.label, f[i].top ? h('span', { class: 'sr' }, ' (top answer)') : null),
    h('span', { class: 'hb-t' }, h('i', { style: `width:calc((100% - 56px) * ${x.count / max});background:${f[i].color}` }),
      h('b', null, show(x.count, den))))));
}

// ---------- vertical columns ----------
export function vcols(d: Dist, o: { short?: (l: string) => string } = {}) {
  const opts = d.options ?? [];
  const den = denom(d);
  if (!d.n) return empty();
  const max = Math.max(...opts.map((x) => x.count), 1);
  const f = fills(d, opts);
  return h('div', { class: 'vc', style: `--cols:${opts.length}` }, opts.map((x, i) => h('div', { class: 'vc-c', 'data-tip': `${x.label}: ${fmtN(x.count)} of ${fmtN(den)} (${fmtP(den ? x.count / den : null)})` },
    h('b', null, show(x.count, den)),
    h('span', { class: 'vc-t' }, h('i', { style: `height:${Math.max((x.count / max) * 100, x.count ? 2 : 0)}%;background:${f[i].color}` })),
    h('small', null, o.short ? o.short(x.label) : x.label))));
}

// ---------- heatmap (cross-tab) ----------
/** Seven steps rather than a smooth blend: every step keeps its number readable (AA) in white or ink. */
const heatStep = (t: number) => (t <= 0 ? -1 : Math.min(HEAT.length - 1, Math.max(0, Math.ceil(t * HEAT.length) - 1)));

export function heatmap(xt: XT, o: { rowHead?: string; colHead?: string; cols?: XT['cols'] } = {}) {
  const cols = o.cols ?? xt.cols;
  if (!xt.rows.length) return empty();
  const vals = xt.rows.flatMap((r) => cols.map((c) => (r.n ? (r.cells[c.value] ?? 0) / r.n : 0)));
  const max = Math.max(...vals, 0.0001);
  const grid = h('div', { class: 'hm', style: `--cols:${cols.length}` },
    h('span', { class: 'hm-h hm-corner' }, `${o.rowHead ?? 'Rows'} ↓ / ${o.colHead ?? 'columns'} →`),
    cols.map((c) => h('span', { class: 'hm-h' }, c.label)),
    xt.rows.map((r) => [
      h('span', { class: 'hm-r' }, r.label, h('small', null, `n ${fmtN(r.n)}`)),
      cols.map((c) => {
        const cnt = r.cells[c.value] ?? 0;
        const share = r.n ? cnt / r.n : 0;
        const s = heatStep(share / max), bg = s < 0 ? HEAT0 : HEAT[s];
        return h('span', { class: 'hm-c', style: `background:${bg};color:${s < 0 ? '#5E5470' : inkOn(bg)}`,
          'data-tip': `${r.label} → ${c.label}: ${fmtN(cnt)} of ${fmtN(r.n)} (${fmtP(share)})` }, V.mode === 'count' ? fmtN(cnt) : fmtP(share));
      }),
    ]));
  return h('div', null, h('div', { class: 'hm-wrap' }, grid),
    h('div', { class: 'hmk' }, h('span', null, 'Share of the row: 0%'), h('span', { class: 'hmk-s' }, h('i', { style: `background:${HEAT0}` }), HEAT.map((c) => h('i', { style: `background:${c}` }))), h('span', null, `${fmtP(max)} (highest cell)`)));
}

export function xtTable(xt: XT, cols = xt.cols) {
  return table(['', ...cols.map((c) => c.label), 'n'], xt.rows.map((r) => [r.label, ...cols.map((c) => (V.mode === 'count' ? fmtN(r.cells[c.value] ?? 0) : fmtP(r.n ? (r.cells[c.value] ?? 0) / r.n : null))), fmtN(r.n)]));
}

// ---------- 100% stacked rows ----------
export interface StackRow { label: string; total: number; segs: { key: string; count: number }[] }
/** Each row is one whole split into the same parts; parts take the group colours in order. */
export function stack100(rows: StackRow[], keys: { key: string; label: string }[]) {
  if (!rows.some((r) => r.total)) return empty();
  const col = (i: number) => CAT[i % CAT.length];
  return h('div', null, legend(keys.map((k, i) => ({ label: k.label, color: col(i) }))),
    h('div', { class: 'st' }, rows.map((r) => h('div', { class: 'st-row' },
      h('span', { class: 'st-l' }, r.label),
      h('span', { class: 'st-b' }, keys.map((k, i) => {
        const c = r.segs.find((s) => s.key === k.key)?.count ?? 0;
        const share = r.total ? c / r.total : 0;
        if (!share) return null;
        return h('i', { style: `flex:${share} 1 0;background:${col(i)};color:${inkOn(col(i))}`, 'data-tip': `${r.label} · ${k.label}: ${fmtN(c)} of ${fmtN(r.total)} (${fmtP(share)})` },
          share >= 0.08 ? (V.mode === 'count' ? fmtN(c) : fmtP(share)) : '');
      }))))));
}
export function stackTable(rows: StackRow[], keys: { key: string; label: string }[]) {
  return table(['', ...keys.map((k) => k.label), 'n'], rows.map((r) => [r.label, ...keys.map((k) => {
    const c = r.segs.find((s) => s.key === k.key)?.count ?? 0;
    return V.mode === 'count' ? fmtN(c) : fmtP(r.total ? c / r.total : null);
  }), fmtN(r.total)]));
}

// ---------- butterfly (two lists face to face) ----------
export function butterfly(left: Dist, right: Dist, lt: string, rt: string) {
  const side = (d: Dist, color: string, dir: 'l' | 'r') => {
    const opts = (d.options ?? []).slice().sort((a, b) => b.count - a.count);
    const den = denom(d);
    const max = Math.max(...opts.map((x) => x.count), 1);
    return h('div', { class: `bf-side bf-${dir}` }, h('h4', null, h('i', { class: 'sw', style: `--c:${color}` }), dir === 'l' ? lt : rt), opts.map((x) => h('div', { class: 'bf-row', 'data-tip': `${x.label}: ${fmtN(x.count)} of ${fmtN(den)} (${fmtP(den ? x.count / den : null)})` },
      h('span', { class: 'bf-l' }, x.label),
      h('span', { class: 'bf-t' }, h('b', null, show(x.count, den)), h('i', { style: `width:calc((100% - 52px) * ${x.count / max});background:${color}` })))));
  };
  if (!left.n && !right.n) return empty();
  return h('div', { class: 'bf' }, side(left, CAT[0], 'l'), side(right, CAT[1], 'r'));
}

// ---------- dot plot (one row per answer, one mark per group) ----------
export function dotplot(xt: XT, groups: { value: string; label: string }[], opts: { value: string; label: string }[], note: string) {
  if (!xt.rows.length) return empty();
  const row = (g: string) => xt.rows.find((x) => x.value === g);
  const share = (g: string, o: string) => { const r = row(g); return r && r.n ? (r.cells[o] ?? 0) / r.n : null; };
  const sorted = opts.slice().sort((a, b) => Math.max(...groups.map((g) => share(g.value, b.value) ?? 0)) - Math.max(...groups.map((g) => share(g.value, a.value) ?? 0)));
  const max = Math.max(...sorted.flatMap((o) => groups.map((g) => share(g.value, o.value) ?? 0)), 0.01);
  const link = (a: number, b: number) => h('u', { style: `left:${(Math.min(a, b) / max) * 100}%;width:${(Math.abs(a - b) / max) * 100}%` });
  return h('div', null, legend(groups.map((g, i) => ({ label: g.label, color: CAT[i % 3], mark: i % 3 }))),
    h('div', { class: 'dp' }, sorted.map((o) => h('div', { class: 'dp-row' },
      h('span', { class: 'dp-l' }, o.label),
      h('span', { class: 'dp-t' }, groups.length === 2 ? link(share(groups[0].value, o.value) ?? 0, share(groups[1].value, o.value) ?? 0) : null, groups.map((g, i) => {
        const s = share(g.value, o.value), r = row(g.value);
        return s === null ? null : h('i', { class: `mk mk${i % 3}`, style: `left:${(s / max) * 100}%;--c:${CAT[i % 3]}`, 'data-tip': `${o.label} · ${g.label}: ${fmtN(r?.cells[o.value] ?? 0)} of ${fmtN(r?.n ?? 0)} (${fmtP(s)})` });
      }))))),
    h('div', { class: 'dp-ax' }, h('span'), h('span', null, h('span', null, '0%'), h('span', null, fmtP(max)))),
    h('p', { class: 'note' }, note));
}

// ---------- SVG that is drawn at its real width, so its text stays readable on a phone ----------
const NS = 'http://www.w3.org/2000/svg';
function fitted(cls: string, build: (w: number) => SVGSVGElement) {
  const wrap = h('div', { class: cls });
  let last = 0;
  const ro = new ResizeObserver(() => {
    const w = Math.round(wrap.clientWidth);
    if (!w || Math.abs(w - last) < 8) return;
    last = w;
    wrap.replaceChildren(build(w));
  });
  ro.observe(wrap);
  return wrap;
}
const svgEl = (w: number, ht: number, label: string) => {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of [['viewBox', `0 0 ${w} ${ht}`], ['class', 'plot'], ['role', 'img'], ['aria-label', label]]) svg.setAttribute(k, v);
  return svg;
};

// ---------- area over time ----------
export function area(daily: { day: string; n: number }[]) {
  const fmtD = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return fitted('area', (W) => {
    const H = Math.round(Math.max(170, Math.min(230, W * 0.3))), P = { l: 30, r: 8, t: 10, b: 22 };
    const max = Math.max(...daily.map((d) => d.n), 1);
    const nice = Math.ceil(max / 2) * 2 || 2;
    const x = (i: number) => P.l + (i / Math.max(daily.length - 1, 1)) * (W - P.l - P.r);
    const y = (v: number) => P.t + (1 - v / nice) * (H - P.t - P.b);
    const pts = daily.map((d, i) => `${x(i)},${y(d.n)}`).join(' ');
    const svg = svgEl(W, H, 'Built per day, last 21 days');
    svg.innerHTML = [0, nice / 2, nice].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')
      + `<polygon points="${P.l},${y(0)} ${pts} ${x(daily.length - 1)},${y(0)}" class="ar"/><polyline points="${pts}" class="ln"/>`
      + (daily.length ? `<circle cx="${x(daily.length - 1)}" cy="${y(daily[daily.length - 1].n)}" r="4" class="dt"/>` : '')
      + [0, 7, 14, daily.length - 1].filter((i) => i < daily.length).map((i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'}">${fmtD(daily[i].day)}</text>`).join('');
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '5'); dot.setAttribute('class', 'dt'); dot.style.display = 'none';
    const rule = document.createElementNS(NS, 'line');
    rule.setAttribute('class', 'rule'); rule.style.display = 'none';
    svg.append(rule, dot);
    svg.addEventListener('pointermove', (e) => {
      const b = svg.getBoundingClientRect();
      const px = ((e.clientX - b.left) / b.width) * W;
      const i = Math.max(0, Math.min(daily.length - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (daily.length - 1))));
      dot.setAttribute('cx', String(x(i))); dot.setAttribute('cy', String(y(daily[i].n))); dot.style.display = '';
      rule.setAttribute('x1', String(x(i))); rule.setAttribute('x2', String(x(i))); rule.setAttribute('y1', String(P.t)); rule.setAttribute('y2', String(y(0))); rule.style.display = '';
      svg.dataset.tip = `${fmtD(daily[i].day)}: ${daily[i].n} twins built`;
    });
    svg.addEventListener('pointerleave', () => { dot.style.display = 'none'; rule.style.display = 'none'; });
    return svg;
  });
}

// ---------- price curves: how many would call each price fair ----------
/** `slot` picks the group colour and the mark: 0 disc, 1 diamond, 2 ring on a dashed line. */
export interface Curve { label: string; slot: number; n: number; points: { price: number; share: number; count: number }[] }
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
/** Picking "₹1,500–1,999" means ₹1,500 is fair to her, so each point counts everyone who picked that band or a higher one. */
export function curveOf(d: Dist, label: string, slot = 0): Curve {
  const bands = (d.options ?? []).filter((o) => /^\d/.test(o.value)).map((o) => ({ at: parseInt(o.value, 10), n: o.count }));
  return { label, slot, n: d.n, points: bands.map((b) => { const count = bands.filter((x) => x.at >= b.at).reduce((t, x) => t + x.n, 0); return { price: b.at, count, share: d.n ? count / d.n : 0 }; }) };
}
export function priceCurve(curves: Curve[]) {
  const live = curves.filter((c) => c.n);
  if (!live.length) return empty();
  const prices = [...new Set(live.flatMap((c) => c.points.map((p) => p.price)))].sort((a, b) => a - b);
  const lo = prices[0], hi = prices[prices.length - 1];
  const plot = fitted('curve', (W) => {
    const H = Math.round(Math.max(220, Math.min(320, W * 0.34))), P = { l: 42, r: 24, t: 14, b: 30 };
    const x = (v: number) => P.l + ((v - lo) / Math.max(hi - lo, 1)) * (W - P.l - P.r), y = (v: number) => P.t + (1 - v) * (H - P.t - P.b);
    const svg = svgEl(W, H, 'Share of women who would call each price fair');
    let lastX = -99;
    const mark = (c: Curve, cx: number, cy: number) => {
      const col = CAT[c.slot % 3];
      if (c.slot % 3 === 1) return `<rect x="${cx - 4.5}" y="${cy - 4.5}" width="9" height="9" transform="rotate(45 ${cx} ${cy})" fill="${col}" stroke="#fff" stroke-width="2"/>`;
      return c.slot % 3 === 2 ? `<circle cx="${cx}" cy="${cy}" r="4.5" fill="#fff" stroke="${col}" stroke-width="2.5"/>` : `<circle cx="${cx}" cy="${cy}" r="5" fill="${col}" stroke="#fff" stroke-width="2"/>`;
    };
    svg.innerHTML = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="${v === 0.5 ? 'ref' : 'gl'}"/><text x="${P.l - 7}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')
      + `<text x="${W - P.r}" y="${y(0.5) - 6}" text-anchor="end" class="ref-l">half of women</text>`
      + prices.map((p) => { if (x(p) - lastX < 58) return ''; lastX = x(p); return `<text x="${x(p)}" y="${H - 9}" text-anchor="middle">${rupees(p)}</text>`; }).join('')
      + live.map((c) => `<polyline points="${c.points.map((q) => `${x(q.price)},${y(q.share)}`).join(' ')}" fill="none" stroke="${CAT[c.slot % 3]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"${c.slot % 3 === 2 ? ' stroke-dasharray="7 5"' : ''}/>`).join('')
      + live.map((c) => c.points.map((q) => `${mark(c, x(q.price), y(q.share))}<circle cx="${x(q.price)}" cy="${y(q.share)}" r="13" fill="transparent" data-tip="${c.label} at ${rupees(q.price)}: fair for ${fmtP(q.share)} (${fmtN(q.count)} of ${fmtN(c.n)})"/>`).join('')).join('');
    return svg;
  });
  return h('div', null, legend(live.map((c) => ({ label: c.label, color: CAT[c.slot % 3], mark: c.slot % 3 }))), plot);
}

// ---------- funnel ----------
export function funnel(steps: { label: string; n: number }[]) {
  const first = steps[0]?.n || Math.max(...steps.map((s) => s.n), 1);
  return h('div', { class: 'fn' }, steps.map((s, i) => {
    const prev = i ? steps[i - 1].n : null;
    const drop = prev ? (s.n - prev) / prev : null;
    return h('div', { class: 'fn-row', 'data-tip': `${s.label}: ${fmtN(s.n)} players${prev ? `, ${fmtP(prev ? s.n / prev : null)} of the step before` : ''}` },
      h('span', { class: 'fn-i' }, String(i + 1).padStart(2, '0')),
      h('span', { class: 'fn-l' }, s.label),
      h('span', { class: 'fn-t' }, h('i', { style: `width:${Math.min(100, (s.n / first) * 100)}%` })),
      h('b', null, V.mode === 'count' ? fmtN(s.n) : fmtP(first ? s.n / first : null)),
      h('small', null, drop !== null && i > 0 ? (drop <= 0 ? `−${fmtP(-drop)} from previous step` : `+${fmtP(drop)} from previous step`) : ''));
  }));
}
