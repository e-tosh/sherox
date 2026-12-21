// The dashboard's own tiny DOM helpers, so it does not depend on the game's code.
import { ChartColumn, Check, ChevronDown, Download, FileSpreadsheet, Link2, LogOut, Printer, Search, Table2, TriangleAlert, createElement, type IconNode } from 'lucide';

type Child = Node | string | number | false | null | undefined | Child[];
type Attrs = Record<string, any> & { class?: string; style?: string };

/** Hyperscript: h('button', { class: 'x', onclick }, 'Label') */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && k !== 'style' && k !== 'class' && !k.startsWith('aria')) (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}
function append(el: Node, children: Child[]) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const ICONS = { chart: ChartColumn, check: Check, down: ChevronDown, download: Download, sheet: FileSpreadsheet, link: Link2, out: LogOut, print: Printer, search: Search, table: Table2, warn: TriangleAlert } satisfies Record<string, IconNode>;
/** A line icon (decorative: the text next to it carries the meaning). */
export function icon(name: keyof typeof ICONS, size = 16): SVGElement {
  const el = createElement(ICONS[name]);
  for (const [k, v] of [['width', size], ['height', size], ['aria-hidden', 'true'], ['focusable', 'false'], ['class', 'ic']] as const) el.setAttribute(k, String(v));
  return el as unknown as SVGElement;
}
