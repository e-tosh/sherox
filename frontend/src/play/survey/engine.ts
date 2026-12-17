// Mirror of backend/app/survey.py. The server re-checks everything; this drives the UX.
import surveyJson from '@survey/survey.v1.json';
import citiesJson from '@survey/cities.json';
import type { Answers, Field, Persona, Rule, Screen, Survey } from './types';

export const SURVEY = surveyJson as unknown as Survey;
const BY_ID = new Map(SURVEY.screens.map((s) => [s.id, s]));
export const CITIES: string[] = [...citiesJson.tier1, ...citiesJson.tier2].sort();

export const hasScreen = (id: unknown): boolean => typeof id === 'string' && BY_ID.has(id);

export function screen(id: string): Screen {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Unknown screen ${id}`);
  return s;
}

export function evalRule(rule: Rule, a: Answers): boolean {
  if ('all' in rule) return rule.all.every((r) => evalRule(r, a));
  if ('any' in rule) return rule.any.some((r) => evalRule(r, a));
  const v = a[rule.field];
  if ('eq' in rule) return v === rule.eq;
  if ('ne' in rule) return v !== rule.ne;
  if ('in' in rule) return (rule.in ?? []).includes(v);
  if ('includesAny' in rule) return Array.isArray(v) && rule.includesAny!.some((x) => v.includes(x));
  return false;
}

export function nextId(s: Screen, a: Answers): string | null {
  const n = s.next;
  if (!n) return null;
  if (typeof n === 'string') return n;
  for (const b of n) if (!b.if || evalRule(b.if, a)) return b.to;
  return null;
}

export function fieldsFor(s: Screen, a: Answers, attributed = false): Field[] {
  const out: Field[] = [];
  for (const f of s.fields ?? []) {
    if (f.hideIfAttributed && attributed) continue;
    if (f.key === '$variant' && s.variantFrom && s.variants) {
      const chosen: string[] = a[s.variantFrom.field] ?? [];
      const key = s.variantFrom.priority.find((p) => chosen.includes(p));
      if (key) out.push({ ...f, key: s.variants[key].key, options: s.variants[key].options });
    } else out.push(f);
  }
  return out;
}

export function assignPersona(a: Answers): Persona {
  return SURVEY.personas.find((p) => evalRule(p.rule, a)) ?? SURVEY.personas.find((p) => p.id === SURVEY.defaultPersona)!;
}

/** Rough progress through the player's quest: screens seen so far vs. the length of her current path. */
export function progress(history: string[], a: Answers): { done: number; total: number } {
  let sid: string | null = 'S00', total = 0; const seen = new Set<string>();
  while (sid && !seen.has(sid)) {
    seen.add(sid); const s = screen(sid);
    if (s.stage > 1 || s.kind === 'payoff' || s.kind === 'allyPass') break;
    if (s.kind === 'question' || s.kind === 'avatar') total++;
    sid = nextId(s, a) ?? (s.next && typeof s.next !== 'string' ? s.next[s.next.length - 1].to : null);
  }
  const done = history.filter((id) => { const s = BY_ID.get(id); return s && s.stage === 1 && (s.kind === 'question' || s.kind === 'avatar'); }).length;
  return { done: Math.min(done, total), total: Math.max(total, 1) };
}

export function optionLabel(key: string, value: string, short = false): string {
  for (const s of SURVEY.screens) {
    for (const f of s.fields ?? []) if (f.key === key) {
      const o = (f.options ?? f.items)?.find((x) => x.value === value);
      return (short && o?.short) || o?.label || value;
    }
    for (const v of Object.values(s.variants ?? {})) if (v.key === key) return v.options.find((o) => o.value === value)?.label ?? value;
  }
  return value;
}
