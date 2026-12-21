// Raw data: every play as a row (like the design's survey_responses sheet), plus the waitlist (admins only).
import { h, icon } from './dom';
import { boneRows, empty, fmtN } from './charts';

const API = `${import.meta.env.BASE_URL}admin/api`;

type Api = <T>(path: string) => Promise<T>;
interface Row {
  response_id: string; created_at: string; updated_at: string; completed_at: string | null; last_save_point: string | null; segment: string | null;
  utm_source: string | null; channel: string; ref_code: string | null; city_raw: string | null; city_clean: string | null; city_status: string;
  city_tier: number | null; persona: string | null; age: string | null; seconds: number | null; bonus: boolean; pass_no: number | null;
  attention_passed: boolean | null; speeder: boolean; straightliner: boolean; contradictions: string[]; possible_duplicate: boolean; answers: Record<string, any>;
}

const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '');
const dur = (s: number | null) => (s ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : '');

export function raw(o: { api: Api; qs: (x?: Record<string, string>) => string; meta: any; segment: string; isAdmin: boolean }): Node[] {
  const fields: Record<string, any> = o.meta.fields;
  const personas: Record<string, string> = Object.fromEntries(o.meta.personas.map((p: any) => [p.id, p.name]));
  const keys = Object.keys(fields).filter((k) => fields[k].segment === o.segment || fields[k].segment === 'all').filter((k) => k !== 'q1_mode');
  const label = (k: string, v: any): string => {
    const f = fields[k];
    if (v === undefined || v === null || v === '') return '';
    if (f?.type === 'flags') { const it = (x: string) => f.items.find((y: any) => y.value === x)?.short ?? x; return [(v.green ?? []).map(it).join(', '), v.red ? `cares least: ${it(v.red)}` : ''].filter(Boolean).join(' · '); }
    const one = (x: string) => f?.options?.find((p: any) => p.value === x)?.label ?? x;
    return Array.isArray(v) ? v.map(one).join(', ') : one(String(v));
  };

  let status: 'completed' | 'started' = 'completed';
  let page = 0;
  let q = '';
  const PAGE = 50;
  const host = h('div', { class: 'sheet-wrap' });
  const info = h('span', { class: 'muted' });
  const pager = h('div', { class: 'pager' });
  const search = h('input', { class: 'in', type: 'search', placeholder: 'Search id, city, persona, ref code, answers…', 'aria-label': 'Search responses' }) as HTMLInputElement;
  let t: number | undefined;
  search.addEventListener('input', () => { clearTimeout(t); t = window.setTimeout(() => { q = search.value; page = 0; void load(); }, 300); });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Which plays' });
  const drawSeg = () => seg.replaceChildren(...([['completed', 'Finished'], ['started', 'Everyone who started']] as const).map(([v, l]) =>
    h('button', { class: status === v ? 'on' : '', 'aria-pressed': String(status === v), onclick: () => { status = v; page = 0; drawSeg(); void load(); } }, l)));
  drawSeg();

  const load = async () => {
    host.replaceChildren(h('div', { class: 'pad' }, boneRows(12)));
    try {
      const d = await o.api<{ total: number; rows: Row[] }>(`/rows?${o.qs({ status, q, limit: String(PAGE), offset: String(page * PAGE) })}`);
      info.textContent = `${fmtN(d.total)} rows`;
      const head = ['response_id', 'created_at', 'updated_at', 'last_save_point', 'channel', 'utm_source', 'ref_code', 'city_raw', 'city_clean', 'city_tier',
        ...(o.segment === 'women_core' ? ['persona'] : []), 'age', 'time_to_card', 'bonus', 'pass_no', 'flags', ...keys];
      host.replaceChildren(d.rows.length ? h('table', { class: 'sheet' },
        h('thead', null, h('tr', null, head.map((x) => h('th', { title: fields[x]?.title ?? '', scope: 'col' }, x)))),
        h('tbody', null, d.rows.map((r) => {
          const flags = [r.attention_passed === false && 'attention', r.speeder && 'speeder', r.straightliner && 'straightline', r.contradictions?.length && 'contradiction', r.possible_duplicate && 'duplicate?'].filter(Boolean).join(', ');
          return h('tr', null,
            h('td', { class: 'mono', title: r.response_id }, r.response_id.slice(0, 8)), h('td', null, when(r.created_at)), h('td', null, when(r.updated_at)),
            h('td', null, r.completed_at ? (r.bonus ? 'END' : 'S19') : r.last_save_point ?? ''), h('td', null, o.meta.channels[r.channel] ?? r.channel), h('td', null, r.utm_source ?? ''),
            h('td', null, r.ref_code ?? ''), h('td', null, r.city_raw ?? ''),
            h('td', { class: r.city_status === 'fixed' ? 'k-fix' : r.city_status === 'unknown' ? 'k-check' : '', title: r.city_status === 'fixed' ? 'Fixed by the city-fix script' : r.city_status === 'unknown' ? 'Not on our list — needs a check' : undefined },
              r.city_status === 'fixed' ? icon('check', 12) : r.city_status === 'unknown' ? icon('warn', 12) : null, r.city_clean ?? ''),
            h('td', null, r.city_tier ?? ''), o.segment === 'women_core' ? h('td', null, r.persona ? personas[r.persona] ?? r.persona : '') : null,
            h('td', null, label('q2_age', r.age)), h('td', null, dur(r.seconds)), h('td', null, r.bonus ? 'yes' : ''), h('td', null, r.pass_no ?? ''),
            h('td', { class: flags ? 'k-flag' : '' }, flags ? icon('warn', 12) : null, flags),
            keys.map((k) => h('td', { class: fields[k].type === 'text' && r.answers[k] ? 'k-text' : '' }, label(k, r.answers[k]))));
        }))) : empty('No rows for this view.'));
      pager.replaceChildren(
        h('button', { class: 'btn', disabled: page === 0, onclick: () => { page--; void load(); } }, '← Newer'),
        h('span', { class: 'muted' }, `Page ${page + 1} of ${Math.max(1, Math.ceil(d.total / PAGE))}`),
        h('button', { class: 'btn', disabled: (page + 1) * PAGE >= d.total, onclick: () => { page++; void load(); } }, 'Older →'));
    } catch (e: any) { host.replaceChildren(empty(e.message)); }
  };
  void load();

  const out: Node[] = [
    h('section', { class: 'box sheet-box' },
      h('div', { class: 'sheet-head' }, h('h3', null, 'survey_responses'), h('div', { class: 'grow' }), info),
      h('p', { class: 'sub' }, 'One row per play. Anonymous: contact details live in a separate table and are never joined to answers. Downloads use the filters above (finished players).'),
      h('div', { class: 'sheet-tools' }, h('div', { class: 'search' }, icon('search', 16), search), seg),
      h('div', { class: 'legend keys', 'aria-label': 'Key to shaded cells' }, h('span', { class: 'keys-h' }, 'Key'),
        h('span', null, h('i', { class: 'k-fix' }, icon('check', 11)), 'city fixed by script'), h('span', null, h('i', { class: 'k-check' }, icon('warn', 11)), 'city needs a check'),
        h('span', null, h('i', { class: 'k-text' }), 'typed text'), h('span', null, h('i', { class: 'k-flag' }, icon('warn', 11)), 'quality flag')),
      host, pager),
  ];

  if (o.isAdmin) {
    const leadsHost = h('div', null, boneRows(4));
    void o.api<any[]>('/leads').then((d) => leadsHost.replaceChildren(d.length ? h('div', { class: 'sheet-wrap' }, h('table', { class: 'sheet' },
      h('thead', null, h('tr', null, ['id', 'created_at', 'type', 'contact', 'marketing_ok', 'segment', 'persona', 'mens_line'].map((x) => h('th', null, x)))),
      h('tbody', null, d.map((l) => h('tr', null, h('td', null, l.id), h('td', null, when(l.at)), h('td', null, l.type), h('td', { class: 'mono' }, l.contact),
        h('td', null, l.consent ? 'yes' : 'no'), h('td', null, l.segment === 'male_side_quest' ? 'male ally' : 'women'), h('td', null, l.persona ? personas[l.persona] ?? l.persona : ''),
        h('td', null, l.mens_line ? 'yes' : '')))))) : empty('No sign-ups yet. They appear when players claim their early-access code.'))).catch((e) => leadsHost.replaceChildren(empty(e.message)));
    out.push(h('section', { class: 'box sheet-box' },
      h('div', { class: 'sheet-head' }, h('h3', null, 'waitlist_leads'), h('div', { class: 'grow' }), h('a', { class: 'btn', href: `${API}/leads.csv` }, icon('download'), 'CSV (full contacts)')),
      h('p', { class: 'sub' }, 'Contacts are masked on screen. The CSV has them in full — handle it as personal data. Not linked to any answers.'),
      leadsHost));
  }
  return out;
}
