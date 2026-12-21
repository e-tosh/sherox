/** The 1080×1920 story card. Sensitive answers (S12b / S12c) are never printed on it. */
import { t } from '../i18n';
import { optionLabel } from '../survey/engine';
import type { Answers, Persona } from '../survey/types';
import type { Pose, Who } from './figure';
import { photo } from './stage';

const W = 1080, H = 1920, INK = '#0A0A0B', BONE = '#F3F1EC', ACCENT = '#F2A6BC';
const FACE = '"Archivo Variable", "Arial Narrow", system-ui, sans-serif';
/** Headlines are the condensed cut; everything else is the regular width. */
const font = (w: number, s: number, tight = true) => `${w} ${tight ? 'extra-condensed ' : ''}${s}px ${FACE}`;
type Ctx = CanvasRenderingContext2D;
/** Each twin has her own light: [the glow behind her, unused, text]. The page uses the same glow on the reveal. */
export const FIELD: Record<string, [string, string, string]> = {
  day_one_spark: ['#8A5A14', '', BONE], covered_chic: ['#0F5A54', '', BONE], studio_cafe: ['#7A1E48', '', BONE],
  athleisure_pro: ['#2B3BC4', '', BONE], no_fuss_classic: ['#4C6616', '', BONE], ally: ['#3A3F58', '', BONE],
};

function fit(x: Ctx, s: string, weight: number, size: number, max: number, tight = false) { x.font = font(weight, size, tight); while (size > 24 && x.measureText(s).width > max) x.font = font(weight, size -= 2, tight); return size; }
function lines(x: Ctx, s: string, max: number): string[] { const out: string[] = []; let c = ''; for (const w of s.split(' ')) { if (c && x.measureText(`${c} ${w}`).width > max) { out.push(c); c = w; } else c = c ? `${c} ${w}` : w; } return [...out, c]; }
function spaced(x: Ctx, s: string, px: number) { (x as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`; return s.toUpperCase(); }
function chip(x: Ctx, s: string, left: number, y: number, solid: boolean) {
  x.font = font(700, 28, false); const label = spaced(x, s, 3), w = x.measureText(label).width + 50; x.beginPath(); x.roundRect(left, y, w, 58, 29);
  if (solid) { x.fillStyle = ACCENT; x.fill(); } else { x.strokeStyle = 'rgba(243,241,236,.34)'; x.lineWidth = 2; x.stroke(); }
  x.fillStyle = solid ? INK : BONE; x.textAlign = 'left'; x.fillText(label, left + 25, y + 39); spaced(x, '', 0); return w;
}

interface Person { who: Who; pose: Pose }
async function card(key: string, kicker: string, name: string, tag: string, chips: string[], people: Person[], rows: [string, string][]) {
  await Promise.all([document.fonts.load(font(900, 80)), document.fonts.load(font(600, 40, false))]).catch(() => {});
  const pics = await Promise.all(people.map((p) => photo(p.who, p.pose, 700, 1000)));
  const [glow] = FIELD[key] ?? FIELD.athleisure_pro;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  x.fillStyle = INK; x.fillRect(0, 0, W, H);
  // the light in the room, and the measured grid
  const g = x.createRadialGradient(W / 2, 1060, 0, W / 2, 1060, 760); g.addColorStop(0, glow); g.addColorStop(1, 'rgba(10,10,11,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(243,241,236,.05)'; x.lineWidth = 2; x.beginPath(); for (let i = 60; i < W; i += 120) { x.moveTo(i, 0); x.lineTo(i, H); } for (let i = 0; i < H; i += 120) { x.moveTo(0, i); x.lineTo(W, i); } x.stroke();
  // one word, outlined, behind her
  x.textAlign = 'center'; x.font = font(900, 330); x.strokeStyle = 'rgba(243,241,236,.16)'; x.lineWidth = 3; x.strokeText('SHE ROCKS', W / 2, 1150);
  // her name for the day: below the part Instagram covers
  x.textAlign = 'left'; x.fillStyle = ACCENT; x.fillRect(76, 232, 44, 3);
  x.fillStyle = 'rgba(243,241,236,.7)'; x.font = font(600, 30, false); x.fillText(spaced(x, kicker, 7), 140, 244); spaced(x, '', 0);
  x.fillStyle = BONE; const title = name.toUpperCase(); let size = 190; x.font = font(900, size); let ls = lines(x, title, W - 150);
  while (ls.length > 2 && size > 110) { size -= 8; x.font = font(900, size); ls = lines(x, title, W - 150); }
  ls.forEach((s, i) => x.fillText(s, 72, 268 + size * 0.86 * (i + 1)));
  const under = 268 + size * 0.86 * ls.length + 40; let left = 76;
  chips.forEach((s, i) => { left += chip(x, s, left, under, !i) + 14; });
  // the people
  const n = pics.length, ph = n > 2 ? 760 : n === 2 ? 900 : 1060, pw = ph * 0.7, gap = n > 1 ? Math.min(pw * 0.6, (W - 120 - pw) / (n - 1)) : 0, from = (W - (pw + gap * (n - 1))) / 2;
  x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.ellipse(W / 2, 1436, 150 + gap * (n - 1) * 0.5 + 60, 26, 0, 0, Math.PI * 2); x.fill();
  pics.forEach((p, i) => x.drawImage(p, from + i * gap, 1476 - ph, pw, ph));
  // what she found out
  x.fillStyle = 'rgba(16,16,18,.82)'; x.beginPath(); x.roundRect(48, 1436, W - 96, 370, 32); x.fill(); x.strokeStyle = 'rgba(243,241,236,.16)'; x.lineWidth = 2; x.stroke();
  x.fillStyle = BONE; x.textAlign = 'left'; x.font = font(500, 36, false); const tl = lines(x, tag, W - 220).slice(0, 2); tl.forEach((s, i) => x.fillText(s, 96, 1506 + i * 46));
  const top = 1506 + tl.length * 46 - 4;
  rows.slice(0, 3).forEach(([k, v], i) => {
    const y = top + i * 64; x.fillStyle = 'rgba(243,241,236,.14)'; x.fillRect(96, y, W - 192, 2);
    x.fillStyle = 'rgba(243,241,236,.56)'; x.font = font(600, 24, false); x.textAlign = 'left'; const label = spaced(x, k, 4); x.fillText(label, 96, y + 42); const kw = x.measureText(label).width; spaced(x, '', 0);
    x.fillStyle = BONE; x.textAlign = 'right'; fit(x, v, 600, 32, W - 250 - kw); x.fillText(v, W - 96, y + 43);
  });
  x.fillStyle = ACCENT; x.textAlign = 'center'; x.font = font(800, 40); const foot = spaced(x, t('Build your twin. Shape the drop.'), 5); x.fillText(foot, W / 2, 1872); spaced(x, '', 0);
  return c;
}
const town = (a: Answers) => String(a.q3_city || 'India').trim().slice(0, 18);
const no = (n: number | null, pre = '') => (n ? ` #${pre}${String(n).padStart(4, '0')}` : '');

export function twinCard(p: Persona, who: Who, a: Answers, pass: number | null) {
  const rows: [string, string][] = [];
  const worn = a.q17_colours?.[a.q17_colours.length - 1]; if (worn) rows.push([t('Palette'), t(optionLabel('q17_colours', worn))]); // the one she is wearing in the picture
  const boss = (a.q15_peeves ?? []).find((v: string) => v !== 'none'); if (boss) rows.push([t('Boss smashed'), t(optionLabel('q15_peeves', boss, true))]);
  const squad = (a.q30_meetups ?? []).find((v: string) => v !== 'not_my_thing'); rows.push([t('Squad'), squad ? t(optionLabel('q30_meetups', squad)) : t('Solo flow')]);
  return card(p.id, t('My Movement Twin'), t(p.name), t(p.tagline), [`${t('Co-creator')}${no(pass)}`, town(a)], [{ who, pose: 'cheer' }], rows);
}
export function allyCard(him: Who, women: Who[], a: Answers, pass: number | null) {
  const left = Math.floor(women.length / 2), people: Person[] = [...women.slice(0, left), him, ...women.slice(left)].map((who) => ({ who, pose: who === him ? 'cheer' as const : 'idle' as const }));
  const picked = ((a.m1_women ?? []) as string[]).filter((v) => v !== 'curious').map((v) => t(optionLabel('m1_women', v)));
  const rows: [string, string][] = [[t('Shops for'), picked.join(', ') || t('Just curious')]];
  if (a.m3_budget) rows.push([t('Gift budget'), t(optionLabel('m3_budget', a.m3_budget))]);
  return card('ally', t('Founding Ally Pass'), t('The Gifting Ally'), t('Helping build activewear she will actually love.'), [`${t('Ally')}${no(pass, 'ALLY-')}`, town(a)], people, rows);
}
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('export failed'))), 'image/png'));
