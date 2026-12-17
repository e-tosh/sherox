import { api, ApiError } from './api';
import { assignPersona, hasScreen, SURVEY } from './survey/engine';
import type { Answers } from './survey/types';

const K_DEVICE = 'mt.device';
const K_RUN = 'mt.run.v2';
const K_OUTBOX = 'mt.outbox.v1';
const K_DONE = 'mt.done';
const K_PREFS = 'mt.prefs';

export interface RunState {
  runId: string;
  version: string;
  sessionId: string | null;
  shareCode: string | null;
  attempt: number;
  attributed: boolean;
  answers: Answers;
  history: string[]; // stack of visited screens (back button)
  screenMs: Record<string, number>;
  startedAt: number;
  stage1Done: boolean;
  stage2Done: boolean;
  persona: string | null;
  passNo: number | null;
}
/** A stage completion waiting to reach the server. Kept per run, sent in order, survives reloads and "Play again". */
interface OutboxItem { runId: string; sessionId: string | null; stage: 1 | 2; payload: object; tries: number }
export interface Prefs { lang: 'en' | 'hi'; sound: boolean }

function uuid(): string {
  return crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}
function read<T>(k: string): T | null {
  try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; }
}
function write(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode / full: the game still works in memory */ }
}

export const deviceToken: string = (() => {
  let t: string | null = null;
  try { t = localStorage.getItem(K_DEVICE); } catch { /* storage blocked */ }
  if (!t || !/^[a-z0-9]{16,64}$/i.test(t)) { t = uuid(); try { localStorage.setItem(K_DEVICE, t); } catch { /* ignore */ } }
  return t;
})();

const params = new URLSearchParams(location.search);
export const REF = params.get('ref');
export const UTM: Record<string, string> = Object.fromEntries([...params].filter(([k]) => k.startsWith('utm_')).slice(0, 6));

function fresh(): RunState {
  return {
    runId: uuid(), version: SURVEY.version, sessionId: null, shareCode: null, attempt: 1, attributed: !!REF || Object.keys(UTM).length > 0,
    answers: {}, history: ['S00'], screenMs: {}, startedAt: Date.now(),
    stage1Done: false, stage2Done: false, persona: null, passNo: null,
  };
}

/** Never trust what's in storage: a corrupt value, an old survey version or a renamed screen starts clean instead of a white screen. */
function restore(): RunState {
  const r = read<Partial<RunState>>(K_RUN);
  const ok = r && typeof r === 'object' && r.version === SURVEY.version && typeof r.runId === 'string'
    && Array.isArray(r.history) && r.history.length > 0 && r.history.every((id) => typeof id === 'string' && hasScreen(id))
    && r.answers && typeof r.answers === 'object' && !Array.isArray(r.answers);
  if (!ok) return fresh();
  return { ...fresh(), ...r, screenMs: r!.screenMs && typeof r!.screenMs === 'object' ? r!.screenMs : {} } as RunState;
}

type Listener = (s: RunState, external: boolean) => void;

class Store {
  s: RunState = restore();
  prefs: Prefs = { lang: 'en', sound: false, ...(read<Prefs>(K_PREFS) ?? {}) };
  private listeners = new Set<Listener>();
  private enteredAt = performance.now();
  private syncTimer: number | undefined;
  private starting: Promise<void> | null = null;
  private flushing: Promise<void> | null = null;
  online = true;

  get current() { return this.s.history[this.s.history.length - 1]; }
  get hasPlayedBefore() { try { return !!localStorage.getItem(K_DONE); } catch { return false; } }

  on(fn: Listener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { write(K_RUN, this.s); this.listeners.forEach((l) => l(this.s, false)); }
  setPrefs(p: Partial<Prefs>) { this.prefs = { ...this.prefs, ...p }; write(K_PREFS, this.prefs); }

  set(key: string, value: unknown) {
    this.s.answers = { ...this.s.answers, [key]: value };
    this.emit();
    this.scheduleSync();
  }

  /** One session per run, even if several taps / syncs ask at once. */
  ensureSession(): Promise<void> {
    if (this.s.sessionId) return Promise.resolve();
    if (this.starting) return this.starting;
    const runId = this.s.runId;
    this.starting = api.start({ device_token: deviceToken, lang: this.prefs.lang, ref: REF, utm: UTM })
      .then((r) => {
        if (this.s.runId !== runId) return; // a reply for a run the player already restarted
        Object.assign(this.s, { sessionId: r.session_id, shareCode: r.share_code, attempt: r.attempt_number, attributed: r.attributed });
        for (const o of this.outbox()) if (o.runId === runId && !o.sessionId) o.sessionId = r.session_id;
        this.saveOutbox(this.outboxCache!);
        this.emit();
      })
      .catch(() => { /* offline: retried on the next sync */ })
      .finally(() => { this.starting = null; });
    return this.starting;
  }

  resumeClock() { this.enteredAt = performance.now(); }

  /** Time on the current screen (ms) — used for the quick-tap flag on S13 and the speeder check. */
  recordDwell() {
    const id = this.current;
    this.s.screenMs[id] = (this.s.screenMs[id] ?? 0) + Math.round(performance.now() - this.enteredAt);
    this.enteredAt = performance.now();
  }

  go(id: string) {
    this.recordDwell();
    this.s.history = [...this.s.history, id];
    this.emit();
    this.scheduleSync();
  }

  canGoBack(): boolean {
    if (this.s.history.length <= 1) return false;
    const prev = this.s.history[this.s.history.length - 2];
    const cur = this.current;
    const locked = ['S19', 'MPASS', 'END'];
    if (locked.includes(cur)) return false;
    // once the twin is revealed, stage-1 answers are final
    if (this.s.stage1Done && SURVEY.screens.find((x) => x.id === prev)?.stage === 1) return false;
    return true;
  }

  back(): boolean {
    if (!this.canGoBack()) return false;
    this.recordDwell();
    this.s.history = this.s.history.slice(0, -1);
    this.emit();
    return true;
  }

  private payload() {
    return { answers: this.s.answers, path: this.s.history.slice(-80), screen_ms: this.s.screenMs, current_screen: this.current };
  }

  scheduleSync() {
    clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => void this.sync(), 800);
  }

  async sync() {
    // Opening the link is not "starting": no session (and no funnel row) until they tap in.
    if (!this.s.sessionId && this.s.history.length <= 1 && !Object.keys(this.s.answers).length) return this.flush();
    await this.ensureSession();
    if (this.s.sessionId && !this.s.stage2Done) {
      try { await api.progress(this.s.sessionId, this.payload()); this.online = true; } catch (e) { this.online = e instanceof ApiError; }
    }
    await this.flush();
  }

  // ---------------- outbox ----------------
  private outboxCache: OutboxItem[] | null = null;
  private outbox(): OutboxItem[] {
    if (!this.outboxCache) { const o = read<OutboxItem[]>(K_OUTBOX); this.outboxCache = Array.isArray(o) ? o.filter((x) => x && (x.stage === 1 || x.stage === 2)) : []; }
    return this.outboxCache;
  }
  private saveOutbox(o: OutboxItem[]) { this.outboxCache = o; write(K_OUTBOX, o); }

  /** Send queued completions in order. A reply only updates the run it belongs to. */
  flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    this.flushing = (async () => {
      for (;;) {
        const box = this.outbox(); const item = box[0];
        if (!item) break;
        if (!item.sessionId) {
          if (item.runId !== this.s.runId) { this.saveOutbox(box.slice(1)); continue; } // never got a session: nothing to complete
          await this.ensureSession();
          if (!this.s.sessionId) break;
          item.sessionId = this.s.sessionId;
        }
        try {
          const r = await api.complete(item.sessionId, { ...item.payload, stage: item.stage });
          this.online = true;
          if (item.runId === this.s.runId) {
            if (r.persona) this.s.persona = r.persona;
            if (r.pass_no) this.s.passNo = r.pass_no;
            this.emit();
          }
          this.saveOutbox(this.outbox().filter((x) => x !== item));
        } catch (e) {
          if (e instanceof ApiError && e.status !== 429 && e.status < 500) {
            console.warn('[movement-twin] completion rejected', e.status, e.detail);
            this.saveOutbox(this.outbox().filter((x) => x !== item)); // invalid answers won't become valid by retrying
            continue;
          }
          this.online = false;
          item.tries += 1; this.saveOutbox(this.outbox());
          break; // offline: try again on 'online' / next screen / tab hidden
        }
      }
    })().finally(() => { this.flushing = null; });
    return this.flushing;
  }

  /** Completes a stage locally right away (the reveal never waits on the network) and queues it for the server. */
  complete(stage: 1 | 2) {
    if ((stage === 1 && this.s.stage1Done) || (stage === 2 && this.s.stage2Done)) return;
    this.recordDwell();
    if (stage === 1) {
      this.s.stage1Done = true;
      if (this.s.answers.q1_mode === 'self') this.s.persona = this.s.persona ?? assignPersona(this.s.answers).id;
      try { localStorage.setItem(K_DONE, '1'); } catch { /* ignore */ }
    } else this.s.stage2Done = true;
    const box = this.outbox().filter((x) => !(x.runId === this.s.runId && x.stage === stage));
    box.push({ runId: this.s.runId, sessionId: this.s.sessionId, stage, payload: this.payload(), tries: 0 });
    this.saveOutbox(box);
    this.emit();
    void this.ensureSession().then(() => this.flush());
  }

  restart() {
    this.s = fresh();
    this.enteredAt = performance.now();
    this.emit();
  }

  /** Another tab of this game changed the run: adopt it so the two never overwrite each other. */
  adoptExternal(raw: string | null) {
    try {
      const r = JSON.parse(raw || 'null');
      if (!r || r.version !== SURVEY.version || !Array.isArray(r.history) || !r.history.every(hasScreen)) return;
      this.s = r; this.enteredAt = performance.now();
      this.listeners.forEach((l) => l(this.s, true));
    } catch { /* ignore */ }
  }
}

export const store = new Store();
window.addEventListener('online', () => void store.sync());
window.addEventListener('storage', (e) => { if (e.key === K_RUN) store.adoptExternal(e.newValue); else if (e.key === K_OUTBOX) (store as any).outboxCache = null; });
// time in the background (WhatsApp, another app) is not time spent reading the question
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { store.recordDwell(); void store.sync(); } else store.resumeClock();
});
