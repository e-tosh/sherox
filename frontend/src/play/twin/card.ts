/** The 1080×1920 story card. Sensitive answers (S12b / S12c) are never printed on it. */
import { t } from '../i18n';
import { optionLabel } from '../survey/engine';
import type { Answers, Persona } from '../survey/types';
import { need, type Who } from './sprites';
import { photo, type Actor } from './stage';

const W = 1080, H = 1920, INK = '#46302a', RUST = '#b0492a', PAPER = '#fffaf0';
const font = (w: number, s: number) => `${w} ${s}px "Baloo 2 Variable", system-ui, sans-serif`;
type Ctx = CanvasRenderingContext2D;

function fit(x: Ctx, s: string, weight: number, size: number, max: number) { x.font = font(weight, size); while (size > 24 && x.measureText(s).width > max) x.font = font(weight, size -= 2); }
function lines(x: Ctx, s: string, max: number): string[] { const l: string[] = []; let c = ''; for (const w of s.split(' ')) { if (c && x.measureText(`${c} ${w}`).width > max) { l.push(c); c = w; } else c = c ? `${c} ${w}` : w; } return [...l, c]; }
function pill(x: Ctx, s: string, cx: number, y: number, bg: string, fg: string) { const w = x.measureText(s).width + 56; x.fillStyle = bg; x.beginPath(); x.roundRect(cx - w / 2, y, w, 64, 32); x.fill(); x.fillStyle = fg; x.fillText(s, cx, y + 45); }

async function card(title: string, pills: [string, string], people: Actor[], at: 'park' | 'track', name: string, tag: string, rows: [string, string][]) {
  await document.fonts.load(font(800, 80)).catch(() => {});
  await Promise.all(people.map((p) => need(p, 'idle', p.clip)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  x.drawImage(photo(people, at, 216, 256, 5), 0, 0);
  // her name for the day, above her head and below the part Instagram covers
  x.textAlign = 'center'; fit(x, title, 800, 92, W - 130);
  x.lineJoin = 'round'; x.lineWidth = 22; x.strokeStyle = PAPER; x.strokeText(title, W / 2, 330); x.fillStyle = RUST; x.fillText(title, W / 2, 330);
  x.font = font(700, 38); const [a, b] = pills, wa = x.measureText(a).width + 56, wb = x.measureText(b).width + 56, l = (W - wa - wb - 20) / 2;
  pill(x, a, l + wa / 2, 372, '#e8705c', '#3b1710'); pill(x, b, l + wa + 20 + wb / 2, 372, '#3f6b57', PAPER);
  // what she found out
  x.fillStyle = PAPER; x.beginPath(); x.roundRect(0, 1214, W, H, 64); x.fill();
  x.fillStyle = INK; fit(x, name, 800, 80, W - 130); x.fillText(name, W / 2, 1350);
  x.fillStyle = '#7d5f50'; x.font = font(600, 42); lines(x, tag, W - 180).slice(0, 2).forEach((s, i) => x.fillText(s, W / 2, 1412 + i * 48));
  x.textAlign = 'left';
  rows.slice(0, 3).forEach(([k, v], i) => {
    const y = 1496 + i * 84; x.fillStyle = '#f9ead0'; x.beginPath(); x.roundRect(80, y, W - 160, 72, 36); x.fill();
    x.fillStyle = RUST; x.font = font(700, 36); x.fillText(k, 116, y + 48); const kw = x.measureText(k).width;
    x.fillStyle = INK; x.textAlign = 'right'; fit(x, v, 700, 38, W - 260 - kw); x.fillText(v, W - 116, y + 49); x.textAlign = 'left';
  });
  x.fillStyle = '#3f6b57'; x.fillRect(0, 1770, W, H); x.fillStyle = PAPER; x.textAlign = 'center'; const foot = t('Build your twin. Shape the drop.'); fit(x, foot, 700, 46, W - 160); x.fillText(foot, W / 2, 1836);
  return c;
}
const town = (a: Answers) => String(a.q3_city || 'India').trim().slice(0, 18);
const no = (n: number | null, pre = '') => (n ? ` #${pre}${String(n).padStart(4, '0')}` : '');

export function twinCard(p: Persona, who: Who, a: Answers, pass: number | null) {
  const rows: [string, string][] = [];
  const worn = a.q17_colours?.[a.q17_colours.length - 1]; if (worn) rows.push([t('Palette'), t(optionLabel('q17_colours', worn))]); // the one she is wearing in the picture
  const boss = (a.q15_peeves ?? []).find((v: string) => v !== 'none'); if (boss) rows.push([t('Boss smashed'), t(optionLabel('q15_peeves', boss, true))]);
  const squad = (a.q30_meetups ?? []).find((v: string) => v !== 'not_my_thing'); rows.push([t('Squad'), squad ? t(optionLabel('q30_meetups', squad)) : t('Solo flow')]);
  return card(t('My Movement Twin'), [town(a), `${t('Co-creator')}${no(pass)}`], [{ ...who, x: 0, clip: 'cheer' }], 'park', t(p.name), t(p.tagline), rows);
}
export function allyCard(him: Who, women: Who[], a: Answers, pass: number | null) {
  const n = women.length, left = Math.floor(n / 2), people: Actor[] = [...women.slice(0, left), him, ...women.slice(left)].map((w, i) => ({ ...w, x: Math.round((i - n / 2) * (n > 3 ? 42 : 50)), clip: 'idle' as const }));
  const picked = ((a.m1_women ?? []) as string[]).filter((v) => v !== 'curious').map((v) => t(optionLabel('m1_women', v)));
  const rows: [string, string][] = [[t('Shops for'), picked.join(', ') || t('Just curious')]];
  if (a.m3_budget) rows.push([t('Gift budget'), t(optionLabel('m3_budget', a.m3_budget))]);
  return card(t('Founding Ally Pass'), [town(a), `${t('Ally')}${no(pass, 'ALLY-')}`], people, 'track', t('The Gifting Ally'), t('Helping build activewear she will actually love.'), rows);
}
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('export failed'))), 'image/png'));
