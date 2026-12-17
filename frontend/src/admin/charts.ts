// Chart building blocks for the dashboard: plain HTML + SVG, so they print, scale and read like the design.
// Every panel ships a "View as table" and an n line. Black and grey only.
import { h } from '../play/ui/dom';

export const BAR = '#2b2b2b';
export const ORD = ['#1f1f1f', '#6b6b6b', '#b0b0b0', '#e0e0e0']; // strong → weak, for answers with an order
/** Groups that share one chart differ by shape as well as shade: solid black, solid grey, hollow. */
const MARK = ['#1a1a1a', '#9a9a9a', '#fff;box-shadow:inset 0 0 0 3px #1a1a1a'];
const RAMP: [number, number, number][] = [[250, 250, 250], [226, 226, 226], [182, 182, 182], [112, 112, 112], [34, 34, 34]];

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

// ---------- tooltip (one, shared) ----------
const tip = h('div', { class: 'tip', role: 'tooltip' });
document.body.append(tip);
document.addEventListener('pointerover', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
  if (!t) { tip.classList.remove('on'); return; }
  tip.textContent = t.dataset.tip!;
  tip.classList.add('on');
});
document.addEventListener('pointermove', (e) => {
  if (!tip.classList.contains('on')) return;
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8);
  const y = e.clientY + 16 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16;
  tip.style.transform = `translate(${x}px, ${y}px)`;
});

// ---------- panel ----------
export function panel(o: { title: string; sub?: string; n?: number | string; body: Node | Node[]; table?: () => HTMLElement; span?: 1 | 2 | 3; cls?: string }) {
  const kids: Node[] = Array.isArray(o.body) ? o.body : [o.body];
  let tbl: HTMLElement | null = null;
  if (o.table) {
    const d = h('details', { class: 'vt' }, h('summary', null, 'View as table'));
    d.append(o.table());
    tbl = d;
  }
  return h('section', { class: `box ${o.cls ?? ''}`, style: o.span ? `grid-column: span ${o.span}` : undefined },
    h('h3', null, o.title), o.sub ? h('p', { class: 'sub' }, o.sub) : null, ...kids, tbl,
    o.n !== undefined ? h('p', { class: 'nline' }, typeof o.n === 'number' ? `n = ${fmtN(o.n)}${o.n && o.n < 30 ? ' · small sample, read with care' : ''}` : o.n) : null);
}

/** Grey shapes in the place of what is coming, so the page does not jump when it arrives. */
export const bone = (w: string, ht: number) => h('i', { class: 'bone', style: `width:${w};height:${ht}px` });
export const boneRows = (n: number) => h('div', { class: 'bones', role: 'status', 'aria-label': 'Loading' }, Array.from({ length: n }, (_, i) => bone(`${[92, 74, 83, 60, 88, 68, 79, 52][i % 8]}%`, 16)));
export const boneBox = (span: number, rows: number) => h('section', { class: 'box', style: `grid-column: span ${span}` }, bone('45%', 18), boneRows(rows));

export function empty(msg = 'No answers yet for this view.') {
  return h('p', { class: 'empty' }, msg);
}

export function table(head: string[], rows: (string | number | Node)[][], opts: { num?: number[] } = {}) {
  const num = new Set(opts.num ?? head.map((_, i) => i).slice(1));
  return h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, head.map((x, i) => h('th', { class: num.has(i) ? 'r' : '' }, x)))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((c, i) => h('td', { class: num.has(i) ? 'r' : '' }, c))))));
}

/** Count + share table for a single distribution. */
export function distTable(d: Dist, opts: Opt[] = d.options ?? []) {
  const den = denom(d);
  return table(['Answer', 'Count', 'Share'], opts.map((o) => [o.label, fmtN(o.count), fmtP(den ? o.count / den : null)]));
}

export function legend(items: { label: string; color: string }[]) {
  return h('div', { class: 'legend' }, items.map((i) => h('span', null, h('i', { style: `background:${i.color}` }), i.label)));
}

// ---------- horizontal bars ----------
export function hbars(d: Dist) {
  const opts = (d.options ?? []).slice();
  if (!d.ordered) opts.sort((a, b) => b.count - a.count);
  const den = denom(d);
  if (!d.n) return empty();
  const max = Math.max(...opts.map((x) => x.count), 1);
  return h('div', { class: 'hb' }, opts.map((x) => h('div', { class: 'hb-row', 'data-tip': `${x.label}: ${fmtN(x.count)} of ${fmtN(den)} (${fmtP(den ? x.count / den : null)})` },
    h('span', { class: 'hb-l' }, x.label),
    h('span', { class: 'hb-t' }, h('i', { style: `width:calc((100% - 52px) * ${x.count / max});background:${BAR}` }),
      h('b', null, show(x.count, den))))));
}

// ---------- vertical columns ----------
export function vcols(d: Dist, o: { short?: (l: string) => string } = {}) {
  const opts = d.options ?? [];
  const den = denom(d);
  if (!d.n) return empty();
  const max = Math.max(...opts.map((x) => x.count), 1);
  return h('div', { class: 'vc', style: `--cols:${opts.length}` }, opts.map((x) => h('div', { class: 'vc-c', 'data-tip': `${x.label}: ${fmtN(x.count)} (${fmtP(den ? x.count / den : null)})` },
    h('b', null, show(x.count, den)),
    h('span', { class: 'vc-t' }, h('i', { style: `height:${Math.max((x.count / max) * 100, x.count ? 2 : 0)}%` })),
    h('small', null, o.short ? o.short(x.label) : x.label))));
}

// ---------- heatmap (cross-tab) ----------
function rampColor(t: number) {
  const x = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const i = Math.min(Math.floor(x), RAMP.length - 2), f = x - i;
  const c = RAMP[i].map((v, k) => Math.round(v + (RAMP[i + 1][k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function heatmap(xt: XT, o: { rowHead?: string; colHead?: string; cols?: XT['cols'] } = {}) {
  const cols = o.cols ?? xt.cols;
  if (!xt.rows.length) return empty();
  const vals = xt.rows.flatMap((r) => cols.map((c) => (r.n ? (r.cells[c.value] ?? 0) / r.n : 0)));
  const max = Math.max(...vals, 0.0001);
  const grid = h('div', { class: 'hm', style: `--cols:${cols.length}` },
    h('span', { class: 'hm-h hm-corner' }, `${o.rowHead ?? 'Rows'} ↓ / ${o.colHead ?? 'columns'} →`),
    cols.map((c) => h('span', { class: 'hm-h' }, c.label)),
    xt.rows.map((r) => [
      h('span', { class: 'hm-r' }, r.label),
      cols.map((c) => {
        const cnt = r.cells[c.value] ?? 0;
        const share = r.n ? cnt / r.n : 0;
        const t = share / max;
        return h('span', { class: 'hm-c', style: `background:${rampColor(t)};color:${t > 0.74 ? '#fff' : '#191919'}`,
          'data-tip': `${r.label} → ${c.label}: ${fmtN(cnt)} of ${fmtN(r.n)} (${fmtP(share)})` }, V.mode === 'count' ? fmtN(cnt) : fmtP(share));
      }),
    ]));
  return h('div', null, h('div', { class: 'hm-wrap' }, grid), h('div', { class: 'hmk' }, 'low', h('i'), 'high'));
}

export function xtTable(xt: XT, cols = xt.cols) {
  return table(['', ...cols.map((c) => c.label), 'n'], xt.rows.map((r) => [r.label, ...cols.map((c) => (V.mode === 'count' ? fmtN(r.cells[c.value] ?? 0) : fmtP(r.n ? (r.cells[c.value] ?? 0) / r.n : null))), fmtN(r.n)]));
}

// ---------- 100% stacked rows ----------
export interface StackRow { label: string; total: number; segs: { key: string; count: number }[] }
export function stack100(rows: StackRow[], keys: { key: string; label: string; color: string; ink?: string }[]) {
  if (!rows.some((r) => r.total)) return empty();
  return h('div', null, legend(keys),
    h('div', { class: 'st' }, rows.map((r) => h('div', { class: 'st-row' },
      h('span', { class: 'st-l' }, r.label),
      h('span', { class: 'st-b' }, keys.map((k) => {
        const c = r.segs.find((s) => s.key === k.key)?.count ?? 0;
        const share = r.total ? c / r.total : 0;
        if (!share) return null;
        return h('i', { style: `flex:${share} 1 0;background:${k.color};color:${k.ink ?? '#fff'}`, 'data-tip': `${r.label} · ${k.label}: ${fmtN(c)} of ${fmtN(r.total)} (${fmtP(share)})` },
          share >= 0.07 ? (V.mode === 'count' ? fmtN(c) : fmtP(share)) : '');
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
    return h('div', { class: `bf-side bf-${dir}` }, h('h4', null, dir === 'l' ? lt : rt), opts.map((x) => h('div', { class: 'bf-row', 'data-tip': `${x.label}: ${fmtN(x.count)} (${fmtP(den ? x.count / den : null)})` },
      h('span', { class: 'bf-l' }, x.label),
      h('span', { class: 'bf-t' }, h('b', null, show(x.count, den)), h('i', { style: `width:calc((100% - 48px) * ${x.count / max});background:${color}` })))));
  };
  if (!left.n && !right.n) return empty();
  return h('div', { class: 'bf' }, side(left, '#8a8a8a', 'l'), side(right, BAR, 'r'));
}

// ---------- dot plot (one row per answer, one dot per group) ----------
export function dotplot(xt: XT, groups: { value: string; label: string }[], opts: { value: string; label: string }[], note: string) {
  if (!xt.rows.length) return empty();
  const share = (g: string, o: string) => { const r = xt.rows.find((x) => x.value === g); return r && r.n ? (r.cells[o] ?? 0) / r.n : null; };
  const sorted = opts.slice().sort((a, b) => Math.max(...groups.map((g) => share(g.value, b.value) ?? 0)) - Math.max(...groups.map((g) => share(g.value, a.value) ?? 0)));
  const max = Math.max(...sorted.flatMap((o) => groups.map((g) => share(g.value, o.value) ?? 0)), 0.01);
  const link = (a: number, b: number) => h('u', { style: `left:${(Math.min(a, b) / max) * 100}%;width:${(Math.abs(a - b) / max) * 100}%` });
  return h('div', null, legend(groups.map((g, i) => ({ label: g.label, color: MARK[i] }))),
    h('div', { class: 'dp' }, sorted.map((o) => h('div', { class: 'dp-row' },
      h('span', { class: 'dp-l' }, o.label),
      h('span', { class: 'dp-t' }, groups.length === 2 ? link(share(groups[0].value, o.value) ?? 0, share(groups[1].value, o.value) ?? 0) : null, groups.map((g, i) => {
        const s = share(g.value, o.value);
        return s === null ? null : h('i', { style: `left:${(s / max) * 100}%;background:${MARK[i]}`, 'data-tip': `${o.label} · ${g.label}: ${fmtP(s)}` });
      }))))),
    h('p', { class: 'note' }, note));
}

// ---------- area over time ----------
export function area(daily: { day: string; n: number }[]) {
  const W = 720, H = 200, P = { l: 26, r: 6, t: 8, b: 20 };
  const max = Math.max(...daily.map((d) => d.n), 1);
  const nice = Math.ceil(max / 2) * 2 || 2;
  const x = (i: number) => P.l + (i / Math.max(daily.length - 1, 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / nice) * (H - P.t - P.b);
  const pts = daily.map((d, i) => `${x(i)},${y(d.n)}`).join(' ');
  const ns = 'http://www.w3.org/2000/svg';
  const fmtD = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'area-svg');
  svg.innerHTML = [0, nice / 2, nice].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${P.l - 5}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('')
    + `<polygon points="${P.l},${y(0)} ${pts} ${x(daily.length - 1)},${y(0)}" class="ar"/><polyline points="${pts}" class="ln"/>`
    + [0, 7, 14, daily.length - 1].filter((i) => i < daily.length).map((i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="${i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'}">${fmtD(daily[i].day)}</text>`).join('');
  const dot = document.createElementNS(ns, 'circle');
  dot.setAttribute('r', '4'); dot.setAttribute('class', 'dt'); dot.style.display = 'none';
  const rule = document.createElementNS(ns, 'line');
  rule.setAttribute('class', 'rule'); rule.style.display = 'none';
  svg.append(rule, dot);
  const wrap = h('div', { class: 'area' }, svg);
  svg.addEventListener('pointermove', (e) => {
    const b = svg.getBoundingClientRect();
    const px = ((e.clientX - b.left) / b.width) * W;
    const i = Math.max(0, Math.min(daily.length - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (daily.length - 1))));
    dot.setAttribute('cx', String(x(i))); dot.setAttribute('cy', String(y(daily[i].n))); dot.style.display = '';
    rule.setAttribute('x1', String(x(i))); rule.setAttribute('x2', String(x(i))); rule.setAttribute('y1', String(P.t)); rule.setAttribute('y2', String(y(0))); rule.style.display = '';
    svg.dataset.tip = `${fmtD(daily[i].day)}: ${daily[i].n} twins built`;
  });
  svg.addEventListener('pointerleave', () => { dot.style.display = 'none'; rule.style.display = 'none'; });
  return wrap;
}

// ---------- price curves: how many would call each price fair ----------
export interface Curve { label: string; color: string; dash?: boolean; n: number; points: { price: number; share: number; count: number }[] }
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
/** Picking "₹1,500–1,999" means ₹1,500 is fair to her, so each point counts everyone who picked that band or a higher one. */
export function curveOf(d: Dist, label: string, color = BAR, dash = false): Curve {
  const bands = (d.options ?? []).filter((o) => /^\d/.test(o.value)).map((o) => ({ at: parseInt(o.value, 10), n: o.count }));
  return { label, color, dash, n: d.n, points: bands.map((b) => { const count = bands.filter((x) => x.at >= b.at).reduce((t, x) => t + x.n, 0); return { price: b.at, count, share: d.n ? count / d.n : 0 }; }) };
}
export function priceCurve(curves: Curve[]) {
  const live = curves.filter((c) => c.n);
  if (!live.length) return empty();
  const W = 1100, H = 300, P = { l: 40, r: 110, t: 12, b: 28 }, prices = [...new Set(live.flatMap((c) => c.points.map((p) => p.price)))].sort((a, b) => a - b);
  const lo = prices[0], hi = prices[prices.length - 1], x = (v: number) => P.l + ((v - lo) / (hi - lo)) * (W - P.l - P.r), y = (v: number) => P.t + (1 - v) * (H - P.t - P.b);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of [['viewBox', `0 0 ${W} ${H}`], ['class', 'area-svg'], ['role', 'img'], ['aria-label', 'Share of women who would call each price fair']]) svg.setAttribute(k, v);
  svg.innerHTML = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" class="gl${v === 0.5 ? ' half' : ''}"/><text x="${P.l - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')
    + prices.map((p) => `<text x="${x(p)}" y="${H - 8}" text-anchor="middle">${rupees(p)}</text>`).join('')
    + live.map((c) => `<polyline points="${c.points.map((q) => `${x(q.price)},${y(q.share)}`).join(' ')}" fill="none" stroke="${c.color}" stroke-width="2.5" stroke-linejoin="round"${c.dash ? ' stroke-dasharray="7 5"' : ''}/>`
      + c.points.map((q) => `<circle cx="${x(q.price)}" cy="${y(q.share)}" r="4.5" fill="${c.dash ? '#fff' : c.color}" stroke="${c.dash ? c.color : '#fff'}" stroke-width="2"/><circle cx="${x(q.price)}" cy="${y(q.share)}" r="13" fill="transparent" data-tip="${c.label} at ${rupees(q.price)}: fair for ${fmtP(q.share)} (${fmtN(q.count)} of ${fmtN(c.n)})"/>`).join('')).join('');
  return h('div', null, legend(live.map((c) => ({ label: c.label, color: c.dash ? MARK[2] : c.color }))), svg);
}

// ---------- funnel ----------
export function funnel(steps: { label: string; n: number }[]) {
  const first = steps[0]?.n || Math.max(...steps.map((s) => s.n), 1);
  return h('div', { class: 'fn' }, steps.map((s, i) => {
    const prev = i ? steps[i - 1].n : null;
    const drop = prev ? (s.n - prev) / prev : null;
    return h('div', { class: 'fn-row', 'data-tip': `${s.label}: ${fmtN(s.n)} players${prev ? `, ${fmtP(prev ? s.n / prev : null)} of the step before` : ''}` },
      h('span', { class: 'fn-l' }, s.label),
      h('span', { class: 'fn-t' }, h('i', { style: `width:${Math.min(100, (s.n / first) * 100)}%` }), h('b', null, V.mode === 'count' ? fmtN(s.n) : fmtP(first ? s.n / first : null)),
        drop !== null && i > 0 ? h('small', null, drop <= 0 ? `−${fmtP(-drop)} from previous step` : `+${fmtP(drop)} from previous step`) : null));
  }));
}
