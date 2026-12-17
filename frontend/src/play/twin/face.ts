/**
 * One face for everybody, from the front and from the side: big shiny eyes, round cheeks, a small smile.
 * Drawn in real sprite pixels with the chin at 0,0, so nothing on a face is ever rounded away.
 */
const SKIN = '#cb8556', SKIN_D = '#a8653f', SKIN_I = '#6b3524', CHIN = '#bd774b';
const INK: Record<string, string> = { L: '#2b1a1c', D: '#45291f', P: '#1d1215', I: '#7b4f2c', J: '#b07f45', W: '#fff8ee', M: '#963f34', T: '#e07a6c', t: '#5a2420', B: '#e58f77', s: SKIN_D };
export const CHIN_Y = -73;                                  // where the chin sits above the ground
const BODY = 0.8, HEAD = 1.9;                               // small body, big head

const thick = (s: string, k: number) => s.replace(/stroke-width="([\d.]+)"/g, (_, w) => `stroke-width="${Math.round(+w * k * 100) / 100}"`);
/** Clothes and limbs are written for a tall figure; this makes them small and keeps their outline. */
export const body = (s: string, up = 0, wide = BODY) => `<g transform="translate(0 ${up}) scale(${wide} ${BODY})">${thick(s, 1.3)}</g>`;
/** Hair and headwear are written for a small head; this makes them big. x, y: where the chin is. */
export const head = (s: string, x = 0, y = CHIN_Y) => `<g transform="translate(${x} ${y}) scale(${HEAD}) translate(0 -8.6)">${thick(s, 0.62)}</g>`;
export const onHead = (s: string, x = 0, y = CHIN_Y) => `<g transform="translate(${x} ${y})">${s}</g>`;
export const BODY_K = BODY;

const px = (x: number, y: number, w: number, h: number, c: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`;
const shape = (d: string, c: string) => `<path d="${d}" fill="${c}" stroke="${SKIN_I}" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"/>`;
/** Letters to pixels. mirror: the same drawing for the other side of the face, ending at x. */
function dots(rows: string[], x: number, y: number, mirror = false) {
  let o = '';
  rows.forEach((r, j) => { for (let i = 0; i < r.length;) { const c = r[i]; let n = 1; while (r[i + n] === c) n++; if (c !== '.') o += px(mirror ? x - i - n : x + i, y + j, n, 1, INK[c]); i += n; } });
  return o;
}

// ---- eyes: first column is the side next to the nose ----
const EYE = ['...LLLL...', '..LLLLLLL.', '.LLDDDDLLLL', '.LDDPPDDL.', '.WDPPPPDWL', '.DDPPPPDD.', '.DDPPPPDD.', '.DIPPPPID.', '.WIIPPIIW.', '..IJJJJI..', '...JJJJ...'];
const EYE_HIM = ['..LLLLLL..', '.LLLLLLLL.', '.WDDPPDDW.', '.WDPPPPDW.', '.WDPPPPDW.', '.WIPPPPIW.', '.WIIIIIIW.', '..IJJJJI..'];
const FAR = ['.LLLLL', 'LLLLLLL', 'DDDDDLL', 'DPPPDW', 'DPPPDW', 'DPPPDW', 'DPPPDW', 'IPPPIW', 'IIPIIW', 'IJJJI.', '.JJJ..'];
const SHUT = ['L.......LL', 'LL.....LL.', '.LLLLLLL..'], GLAD = ['..LLLLL..', '.LLLLLLL.', 'LL.....LL', 'L.......L'];
const shine = (x: number, y: number) => px(x, y, 2, 3, INK.W) + px(x + 3, y + 4, 1, 1, INK.W);

// ---- mouths ----
const SMILE = ['M......M', '.M....M.', '..MMMM..'], WIDE = ['MMMMMMMM', 'MttttttM', '.MtTTtM.', '..MMMM..'];
const TALK = [['.MMMMMM.', '..MTTM..'], ['..MMMM..', '.MtttM..', '..MMM...'], ['.MMMMMM.', '.MttttM.', '.MtTTtM.', '..MMMM..'], ['..MMMM..', '..MttM..', '..MTTM..', '...MM...']];

export interface Mood { blink?: boolean; smile?: boolean; talk?: number; cheer?: boolean }
const mouth = (q: Mood) => (q.talk !== undefined ? TALK[q.talk] : q.smile ? WIDE : SMILE);

export function faceFront(q: Mood, man = false): string {
  let o = shape('M-15.5,-36 L-16,-17 C-16,-6 -8,0 0,0 C8,0 16,-6 16,-17 L15.5,-36Z', SKIN)
    + fill('M-15.6,-13 C-13,-5 -6,-2 0,-2 C6,-2 13,-5 15.6,-13 C14,-4 8,0 0,0 C-8,0 -14,-4 -15.6,-13Z', CHIN);
  if (man) o += fill('M-15.6,-15 L-13,-9 C-9,-9 -7,-10 0,-10 C7,-10 9,-9 13,-9 L15.6,-15 C15,-5 8,0 0,0 C-8,0 -15,-5 -15.6,-15Z', '#b87449');
  for (const s of [-1, 1]) {
    const m = s < 0, X = s * 2;
    if (q.cheer) o += dots(GLAD, X, -18, m);
    else if (q.blink) o += dots(SHUT, X, -16, m);
    else o += dots(man ? EYE_HIM : EYE, X, man ? -20 : -22, m) + shine(m ? -9 : 5, man ? -18 : -19);
    o += man ? px(m ? -11 : 4, -25, 7, 2, '#33221f') : px(m ? -9 : 5, -27, 4, 1, '#6b4234') + px(m ? -5 : 4, -26, 1, 1, '#6b4234') + px(m ? -11 : 9, -26, 2, 1, '#6b4234');
    o += px(m ? -14 : 9, -10, 5, 2, INK.B) + px(m ? -13 : 10, -8, 3, 1, INK.B);
  }
  return o + px(-1, -11, 2, 1, SKIN_D) + dots(mouth(q), -4, -8);
}

/** Turned to the right, the way she runs. */
export function faceSide(q: Mood, man = false): string {
  let o = shape('M-15,-34 L-15,-14 C-13,-5 -6,0 3,0 C10,0 15,-4 16.4,-10 L18.4,-12 L16.6,-15 L17,-34Z', SKIN)
    + fill('M-12,-9 C-7,-3 -2,-2 4,-2 C9,-2 13,-4 16,-9 C14,-3 9,0 3,0 C-4,0 -9,-3 -12,-9Z', CHIN);
  if (man) o += fill('M-8,-8 C-2,-9 4,-10 15.6,-9 C14,-3 9,0 3,0 C-3,0 -6,-3 -8,-8Z', '#b87449');
  if (q.blink) o += dots(SHUT, 10, -16, true) + dots(['L...L', '.LLL.'], 12, -15);
  else o += dots(EYE, 10, -22, true) + shine(3, -19) + dots(FAR, 11, -22) + px(12, -19, 1, 3, INK.W);
  o += man ? px(1, -25, 7, 2, '#33221f') + px(11, -25, 5, 2, '#33221f') : px(2, -26, 5, 1, '#5a372c') + px(12, -26, 4, 1, '#5a372c');
  return o + px(-1, -11, 4, 2, INK.B) + px(15, -11, 2, 2, INK.B) + dots(mouth(q), 6, -8);
}
