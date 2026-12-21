import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import './admin.css';
import { h, icon } from './dom';
import { bone, boneBox, boneRows, fmtN, V, XT } from './charts';
import { dashboard, Report } from './dashboard';
import { raw } from './raw';

const root = document.getElementById('root')!;
/** Dashboard API under the app's base path, e.g. /servey-play/admin/api */
const API = `${import.meta.env.BASE_URL}admin/api`;
/** Dev-only preview without a backend: `VITE_OFFLINE=1 npx vite`. Always false in a production build, so the sample generator is not bundled. */
const SAMPLE = import.meta.env.DEV && import.meta.env.VITE_OFFLINE === '1';

// ---------------- api ----------------
class AuthError extends Error {}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (import.meta.env.DEV && import.meta.env.VITE_OFFLINE === '1') return (await import('./sample')).sampleApi(path, init) as Promise<T>;
  const r = await fetch(`${API}${path}`, { credentials: 'same-origin', ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  if (r.status === 401) throw new AuthError();
  if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.detail ?? `HTTP ${r.status}`);
  return r.status === 204 ? (undefined as T) : r.json();
}

// ---------------- state ----------------
type View = 'dashboard' | 'raw';
const F0 = { segment: 'women_core' as 'women_core' | 'male_side_quest', when: 'all' as 'all' | '7' | '14' | '30', tier: '', age: '', persona: '', quality: 'clean' as 'clean' | 'all' | 'flagged' };
const F = { ...F0 };
let view: View = (location.hash.slice(1) as View) === 'raw' ? 'raw' : 'dashboard';
let me: { email: string; role: string } | null = null;
let meta: any = null;
let report: Report | null = null;

const isoDay = (d: Date) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10); // IST calendar day
function qs(extra: Record<string, string> = {}) {
  const p = new URLSearchParams({ segment: F.segment, quality: F.quality });
  if (F.when !== 'all') p.set('from', isoDay(new Date(Date.now() - (Number(F.when) - 1) * 864e5)));
  if (F.tier) p.set('tier', F.tier);
  if (F.age) p.set('age', F.age);
  if (F.persona && F.segment === 'women_core') p.set('persona', F.persona);
  for (const [k, v] of Object.entries(extra)) if (v !== '') p.set(k, v);
  return p.toString();
}

// ---------------- shared pieces ----------------
/** The mark: two overlapping discs, "you and your twin". */
const logo = () => h('span', { class: 'logo', 'aria-hidden': 'true' }, h('i'), h('i'));
const sampleBanner = () => (SAMPLE ? h('div', { class: 'sample', role: 'status' }, h('b', null, 'SAMPLE DATA'), ' — not real answers. Generated in the browser for design preview only.') : null);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------- login ----------------
// Who may sign in is decided only on the server (ADMIN_EMAILS). The page never reveals it:
// it just checks the address is shaped like an email and the code is 6 digits.
const EMAIL_RE = /^(?!\.)(?!.*\.\.)[a-z0-9._%+-]{1,64}(?<!\.)@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
const CODE_RE = /^\d{6}$/;

function login() {
  spy = null;
  document.body.classList.remove('busy');
  let stage: 'email' | 'code' = 'email';
  const email = h('input', { class: 'in', id: 'login-email', type: 'email', placeholder: 'name@company.com', autocomplete: 'email', autocapitalize: 'off',
    'aria-describedby': 'email-hint' }) as HTMLInputElement;
  email.spellcheck = false;
  const hint = h('small', { class: 'hint', id: 'email-hint' }, '');
  const code = h('input', { class: 'in code', id: 'login-code', inputmode: 'numeric', maxlength: 6, placeholder: '••••••', autocomplete: 'one-time-code', pattern: '\\d{6}', 'aria-label': '6-digit code' }) as HTMLInputElement;
  const err = h('div', { class: 'err', role: 'alert' });
  const sent = h('p', { class: 'sent' });
  const codeWrap = h('div', { class: 'code-wrap', hidden: true }, sent, h('label', { class: 'field-l', for: 'login-code' }, 'Code from your email'), code,
    h('button', { class: 'btn link', onclick: () => { stage = 'email'; codeWrap.hidden = true; email.disabled = false; code.value = ''; btn.textContent = 'Send code'; steps.dataset.at = '1'; err.textContent = ''; validate(); email.focus(); } }, 'Use a different email'));
  const btn = h('button', { class: 'btn primary' }, 'Send code') as HTMLButtonElement;
  const steps = h('ol', { class: 'steps', 'data-at': '1', 'aria-label': 'Sign-in steps' }, h('li', null, 'Your email'), h('li', null, '6-digit code'));

  const emailOk = () => EMAIL_RE.test(email.value.trim());
  const validate = () => {
    const bad = email.value.trim().length > 0 && !emailOk();
    email.classList.toggle('invalid', bad);
    email.setAttribute('aria-invalid', String(bad));
    hint.textContent = bad ? 'That email doesn’t look right.' : '';
    hint.classList.toggle('bad', bad);
    btn.disabled = stage === 'email' ? !emailOk() : !CODE_RE.test(code.value);
  };
  email.addEventListener('input', validate);
  code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); validate(); if (CODE_RE.test(code.value)) void go(); });

  const go = async () => {
    if (btn.disabled) return;
    err.textContent = ''; btn.disabled = true;
    try {
      if (stage === 'email') {
        await api('/auth/request-code', { method: 'POST', body: JSON.stringify({ email: email.value.trim().toLowerCase() }) });
        stage = 'code'; codeWrap.hidden = false; email.disabled = true; btn.textContent = 'Sign in'; steps.dataset.at = '2';
        sent.textContent = `If ${email.value.trim().toLowerCase()} has dashboard access, a 6-digit code is on its way. It expires in 10 minutes — check spam if you don’t see it.`;
        code.focus();
      } else {
        me = await api('/auth/verify', { method: 'POST', body: JSON.stringify({ email: email.value.trim().toLowerCase(), code: code.value }) });
        await boot();
        return;
      }
    } catch (e: any) {
      err.textContent = e instanceof AuthError ? 'That code didn’t work. Check it or request a new one.' : e.message || 'Something went wrong';
      if (stage === 'code') { code.value = ''; code.focus(); }
    }
    validate();
  };
  btn.onclick = go;
  [email, code].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') void go(); }));
  root.replaceChildren(h('div', { class: 'login' },
    h('aside', { class: 'login-side' },
      h('div', { class: 'brand' }, logo(), h('span', null, 'Movement Twin')),
      h('p', { class: 'login-big' }, 'What she told us,', h('br'), 'counted honestly.'),
      h('div', { class: 'login-bars', 'aria-hidden': 'true' }, [86, 64, 47, 31, 18].map((w) => h('i', { style: `width:${w}%` }))),
      h('p', { class: 'login-foot' }, 'Private research. Not indexed, not shared.')),
    h('main', { class: 'login-main' }, sampleBanner(), h('div', { class: 'login-card' },
      h('h1', null, 'Research dashboard'),
      h('p', { class: 'login-lead' }, 'Private. Access is by invitation only. We email you a 6-digit code — no passwords.'),
      steps,
      h('label', { class: 'field-l', for: 'login-email' }, 'Email'), email, hint, codeWrap, btn, err))));
  validate();
  email.focus();
}

// ---------------- page ----------------
function seg<T extends string>(label: string, cur: T, opts: [T, string][], set: (v: T) => void) {
  return h('div', { class: 'ctl' }, h('span', { class: 'ctl-l' }, label),
    h('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([v, l]) => h('button', { class: cur === v ? 'on' : '', 'aria-pressed': String(cur === v), onclick: () => set(v) }, l))));
}
function pick(label: string, value: string, def: string, opts: [string, string][], set: (v: string) => void) {
  return h('label', { class: `ctl pick${value !== def ? ' set' : ''}` }, h('span', { class: 'ctl-l' }, label),
    h('select', { class: 'sel', onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, opts.map(([v, l]) => h('option', { value: v, selected: v === value }, l))));
}

function filterBar() {
  const redraw = (reload = true) => void draw(reload);
  const changed = (Object.keys(F0) as (keyof typeof F0)[]).some((k) => F[k] !== F0[k]);
  return h('div', { class: 'fbar' }, h('div', { class: 'fbar-in' },
    view === 'dashboard' ? h('div', { class: 'fgroup' },
      seg('Show as', V.mode, [['pct', '%'], ['count', 'Count']], (v) => { V.mode = v; redraw(false); }),
      seg('Share of', V.base, [['answered', '% of those who answered'], ['all', '% of all players']], (v) => { V.base = v; redraw(false); })) : null,
    h('div', { class: 'fgroup picks' },
      pick('Quest', F.segment, F0.segment, [['women_core', 'Women'], ['male_side_quest', 'Male allies']], (v) => { F.segment = v as typeof F.segment; redraw(); }),
      pick('When', F.when, F0.when, [['all', 'All time'], ['7', '7 days'], ['14', '14 days'], ['30', '30 days']], (v) => { F.when = v as typeof F.when; redraw(); }),
      pick('City tier', F.tier, '', [['', 'All'], ['1', 'Tier 1'], ['2', 'Tier 2'], ['3', 'Tier 3']], (v) => { F.tier = v; redraw(); }),
      pick('Age', F.age, '', [['', 'All'], ...meta.fields.q2_age.options.map((o: any) => [o.value, o.label] as [string, string])], (v) => { F.age = v; redraw(); }),
      F.segment === 'women_core' ? pick('Persona', F.persona, '', [['', 'All'], ...meta.personas.map((p: any) => [p.id, p.name] as [string, string])], (v) => { F.persona = v; redraw(); }) : null,
      pick('Data', F.quality, F0.quality, [['clean', 'Clean'], ['all', 'All finished'], ['flagged', 'Flagged']], (v) => { F.quality = v as typeof F.quality; redraw(); }),
      changed ? h('button', { class: 'btn quiet reset', title: 'Back to: Women, all time, all tiers, ages and personas, clean data', onclick: () => { Object.assign(F, F0); redraw(); } }, 'Reset') : null)));
}

let accessOpen = sessionStorage.getItem('access-open') === '1';
function accessPanel() {
  const body = h('div', { class: 'access' }, boneRows(3), boneRows(2));
  const d = h('details', { class: 'box access-box', open: accessOpen, ontoggle: () => { accessOpen = d.open; sessionStorage.setItem('access-open', accessOpen ? '1' : '0'); } },
    h('summary', null, h('span', null, 'Access and sharing'), h('span', { class: 'pill', id: 'ppl' }, '…'), icon('down', 18)), body) as HTMLDetailsElement;
  void api<{ people: { email: string; role: string }[]; dashboard_url: string }>('/access').then((a) => {
    d.querySelector('#ppl')!.textContent = `${a.people.length} ${a.people.length === 1 ? 'person' : 'people'}`;
    const copy = h('button', { class: 'btn' }, 'Copy') as HTMLButtonElement;
    copy.onclick = async () => { try { await navigator.clipboard.writeText(a.dashboard_url); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select & copy'; } setTimeout(() => (copy.textContent = 'Copy'), 1600); };
    body.replaceChildren(
      h('div', null, h('h4', null, 'People who can open this dashboard'),
        h('ul', { class: 'people' }, a.people.map((p) => h('li', null, h('span', null, p.email), h('span', { class: 'role' }, p.role === 'admin' ? 'Admin' : 'Viewer')))),
        h('p', { class: 'note' }, 'Each person signs in with a 6-digit code sent to their email. The list is fixed on the server (ADMIN_EMAILS), so nobody can add themselves from this page. Ask the developer to change it.')),
      h('div', null, h('h4', null, 'Open link'), h('div', { class: 'link-row' }, h('code', null, a.dashboard_url), copy),
        h('p', { class: 'note' }, 'The link opens the sign-in page; it does not skip the code.')));
  }).catch((e) => body.replaceChildren(h('p', { class: 'err' }, e.message)));
  return d;
}

function header() {
  return h('header', { class: 'top' }, sampleBanner(), h('div', { class: 'top-in' },
    h('div', { class: 'brand' }, logo(), h('span', null, 'Movement Twin'), h('small', null, `survey v${meta.version}`)),
    h('nav', { class: 'tabs', 'aria-label': 'Views' }, ([['dashboard', 'Dashboard'], ['raw', 'Raw data']] as [View, string][]).map(([v, l]) =>
      h('button', { class: view === v ? 'on' : '', 'aria-current': view === v ? 'page' : undefined, onclick: () => { view = v; location.hash = v === 'raw' ? 'raw' : ''; scrollTo(0, 0); void draw(false); } }, l))),
    h('div', { class: 'me' }, h('span', { title: me?.email }, me?.email), h('button', { class: 'btn ghost', onclick: async () => { await api('/auth/logout', { method: 'POST' }); login(); } }, icon('out', 15), h('span', null, 'Sign out')))));
}

/** The outline of the report while the numbers are on their way. */
function skeleton() {
  return h('div', { class: 'shell', 'aria-busy': 'true' }, h('div', { class: 'rail' }, h('div', { class: 'rail-in' }, [70, 90, 50, 80, 75, 85, 60, 55].map((w) => bone(`${w}%`, 14)))),
    h('main', { class: 'wrap' }, h('div', { class: 'intro' }, h('div', null, bone('180px', 34), bone('340px', 16))),
      h('div', { class: 'kpis' }, Array.from({ length: 6 }, () => h('div', { class: 'kpi' }, bone('60%', 12), bone('45%', 30), bone('75%', 10)))),
      h('div', { class: 'grid', style: 'margin-top:36px' }, boneBox(3, 6), boneBox(2, 5), boneBox(1, 5), boneBox(1, 5), boneBox(1, 5), boneBox(1, 5)), h('span', { class: 'sr', role: 'status' }, 'Loading the report')));
}
/** Fetched here rather than by a plain link, so the button can show that it is working and say when it failed. */
async function download(b: HTMLButtonElement, kind: 'xlsx' | 'csv') {
  const lab = b.querySelector('span') ?? b;
  const was = b.dataset.label ??= lab.textContent!; b.disabled = true; b.classList.add('working'); lab.textContent = 'Preparing…';
  try {
    if (SAMPLE) throw new Error('sample mode has no files');
    const r = await fetch(`${API}/export.${kind}?${qs()}`, { credentials: 'same-origin' });
    if (r.status === 401) return login();
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const href = URL.createObjectURL(await r.blob()), a = document.body.appendChild(h('a', { href, download: /filename="(.+?)"/.exec(r.headers.get('content-disposition') ?? '')?.[1] ?? `movement-twin.${kind}` }));
    a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 5000); lab.textContent = was;
  } catch { lab.textContent = SAMPLE ? 'Needs the real server' : 'Didn’t work, try again'; } finally { b.disabled = false; b.classList.remove('working'); }
}
function downloads() {
  const excel = h('button', { class: 'btn excel', title: 'Every chart and answer in this view, as an Excel workbook', onclick: () => void download(excel, 'xlsx') }, icon('sheet'), h('span', null, 'Download Excel'));
  const csv = h('button', { class: 'btn', title: 'One row per player, with answer codes', onclick: () => void download(csv, 'csv') }, icon('download'), h('span', null, 'CSV'));
  return h('div', { class: 'dl' }, excel, csv, view === 'dashboard' ? h('button', { class: 'btn', title: 'Print this view, or save it as a PDF', onclick: () => print() }, icon('print'), h('span', null, 'PDF')) : null);
}

// ---------------- section navigation ----------------
// The rail lists every section of the report and marks the one being read. On narrow screens it becomes a strip under the top bar.
let spy: (() => void) | null = null;
let ticking = false;
addEventListener('scroll', () => { if (ticking || !spy) return; ticking = true; requestAnimationFrame(() => { ticking = false; spy?.(); }); }, { passive: true });
addEventListener('resize', () => spy?.());

function rail(main: HTMLElement) {
  const sects = [...main.querySelectorAll<HTMLElement>('.sect')];
  const list = h('ol', null, sects.map((s, i) => h('li', null, h('button', { 'data-i': i, onclick: () => s.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }) },
    h('span', { class: 'rail-n' }, String(i + 1).padStart(2, '0')), h('span', null, s.dataset.nav)))));
  const nav = h('nav', { class: 'rail', 'aria-label': 'Sections' }, h('div', { class: 'rail-in' }, h('p', { class: 'rail-h' }, 'On this page'), list));
  const btns = [...list.querySelectorAll('button')];
  let at = -1;
  spy = () => {
    if (!sects.length || !sects[0].isConnected) return;
    const line = (parseFloat(getComputedStyle(sects[0]).scrollMarginTop) || 0) + 12;
    let cur = 0;
    sects.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) cur = i; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = sects.length - 1;
    if (cur === at) return;
    at = cur;
    btns.forEach((b, i) => { if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    // keep the current chip in view when the rail is a horizontal strip
    const strip = nav.firstElementChild as HTMLElement, b = btns[cur];
    if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: calm() ? 'auto' : 'smooth' });
  };
  return nav;
}

/** The sticky filter bar's height changes when it wraps; sections and the rail sit below it. */
const fbarSize = new ResizeObserver(([e]) => document.documentElement.style.setProperty('--fb-h', `${Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)}px`));
const topSize = new ResizeObserver(([e]) => document.documentElement.style.setProperty('--top-h', `${Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)}px`));
function mount(top: HTMLElement, ...rest: (Node | null)[]) {
  fbarSize.disconnect(); topSize.disconnect();
  root.replaceChildren(top, ...rest.filter((n): n is Node => !!n));
  topSize.observe(top);
  const fb = root.querySelector('.fbar');
  if (fb) fbarSize.observe(fb);
}

let drawing = 0;
async function draw(reload = true) {
  const id = ++drawing;
  const y = scrollY;
  const main = h('main', { class: 'wrap' });
  const who = `${F.quality === 'clean' ? 'clean ' : F.quality === 'flagged' ? 'flagged ' : ''}${F.segment === 'women_core' ? 'women' : 'male allies'}`;
  const intro = h('div', { class: 'intro' },
    h('div', null, h('h1', null, view === 'raw' ? 'Raw data' : 'Dashboard'),
      h('p', null, report && view === 'dashboard' ? h('span', { class: 'in-view' }, h('b', null, fmtN(report.base)), ` ${who} in this view`) : null,
        h('span', null, 'Signed in as ', h('b', null, me?.email), ` (${me?.role === 'admin' ? 'Admin' : 'Viewer'}).`))),
    downloads());
  if (view === 'raw') {
    spy = null;
    main.classList.add('wide');
    main.append(intro, ...raw({ api, qs, meta, segment: F.segment, isAdmin: me?.role === 'admin' }));
    mount(header(), filterBar(), h('div', { class: 'shell solo' }, main));
    return;
  }
  if (reload || !report || report.segment !== F.segment) {
    if (!report) mount(header(), skeleton());
    else document.body.classList.add('busy');
    try {
      const r = await api<Report>(`/report?${qs()}`);
      if (id !== drawing) return;
      report = r;
    } catch (e) {
      document.body.classList.remove('busy');
      if (e instanceof AuthError) return login();
      mount(header(), h('div', { class: 'shell solo' }, h('main', { class: 'wrap' }, h('p', { class: 'err' }, `Couldn’t load the report: ${(e as Error).message}`))));
      return;
    }
    document.body.classList.remove('busy');
    return draw(false);
  }
  const charts = report.base || report.kpis.opens ? dashboard(report, meta.fields, (row, col) => api<XT>(`/crosstab?${qs({ row, col })}`))
    : [h('div', { class: 'box empty-state' }, h('h3', null, 'No players in this view yet'), h('p', null, 'Share the game link, or widen the filters above. Charts fill in as people finish.'))];
  main.append(intro, ...charts, accessPanel());
  mount(header(), filterBar(), h('div', { class: 'shell' }, rail(main), main));
  scrollTo(0, y);
  spy?.();
}

async function boot() {
  root.replaceChildren(skeleton());
  try {
    me = await api('/auth/me');
    meta = await api('/meta');
    await draw();
  } catch (e) {
    if (e instanceof AuthError) login();
    else root.replaceChildren(h('div', { class: 'empty' }, `Dashboard unavailable: ${(e as Error).message}`));
  }
}
void boot();
