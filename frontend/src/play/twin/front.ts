/** Her standing pose, drawn on the same pixel grid as the PDF sprite sheet (feet at 0,0; up is negative). */
import { body as small, faceFront, head as big, onHead, CHIN_Y } from './face';
import { CLOTH, dress, hi, ink, shade, SKIN, SKIN_D, SKIN_I, SKIN_L, type Hair, type LookId } from './girl';

const H = '#3d2b29', HL = '#5b453e', HD = '#231919';
const shape = (d: string, c: string, i = ink(c)) => `<path d="${d}" fill="${c}" stroke="${i}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`;
const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`;
const line = (d: string, c: string, w = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
const px = (x: number, y: number, w: number, h: number, c: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const flip = (s: string) => `<g transform="scale(-1 1)">${s}</g>`;

export interface Front { up: number; blink?: boolean; wave?: number; smile?: boolean; talk?: number; cheer?: boolean }

function leg(bottom: string, loose: boolean) {
  const shoe = shape('M-9.6,-9 L-4.4,-9 L-3.2,-5 L-3.2,-1 L-12.6,-1 L-13.4,-2.4 L-12.6,-4.4 L-10.4,-6Z', '#e6d8c6', '#54443f')
    + fill('M-13,-2 H-3 V-1 H-13Z', '#b3a392') + fill('M-6,-8 L-4,-8 L-3.2,-3 L-6,-3Z', '#c9b8a5') + line('M-10,-5.5 L-7,-4.5 M-8.6,-7.5 L-6,-6.5', '#f8efe2');
  const ankle = shape('M-8.6,-13 H-4.6 V-8 H-8.6Z', SKIN_D, SKIN_I);
  const d = loose
    ? 'M-12.6,-47 C-13,-38 -12.6,-28 -12,-20 C-12,-15 -11.4,-12.6 -9.8,-10.4 L-4.4,-10.4 C-2.6,-12 -1.8,-15 -1.7,-20 L-1.2,-47Z'
    : 'M-12.6,-56 C-13.2,-48 -11.8,-41 -10.4,-34 C-9.8,-31 -10.8,-29 -10.9,-25 C-10.8,-20 -9.6,-16 -9,-11.6 L-4.8,-11.6 C-4.2,-17 -3.2,-22 -3.4,-27 C-3.4,-32 -2.4,-38 -0.8,-48 L-0.8,-56Z';
  const s = loose
    ? fill('M-4,-46 L-1.4,-46 L-1.8,-18 C-2,-14 -3,-11.6 -4.4,-10.6 L-6,-12 C-3.6,-18 -3.6,-34 -4,-46Z', shade(bottom)) + line('M-9.5,-30 L-8.6,-25 M-10.6,-17 L-7,-14 M-5,-25 L-6,-20', shade(bottom)) + line('M-10,-12.5 H-4', ink(bottom)) + line('M-9,-11 H-5', shade(bottom), 1.4)
    : fill('M-3.4,-47 L-1,-47 C-2,-38 -3.2,-32 -3.4,-27 C-3.2,-22 -4.2,-17 -4.8,-12 L-6,-12 C-5,-20 -5,-28 -5,-32Z', shade(bottom)) + line('M-10.4,-31 L-8,-29 L-5,-30', shade(bottom)) + line('M-11.6,-52 C-12,-46 -11,-41 -10,-36', hi(bottom));
  return ankle + shoe + shape(d, bottom) + s;
}

const armShape = 'M-9,-92 C-13,-92 -14.8,-89 -15.2,-84 L-16.4,-71 C-17.4,-66 -18.4,-61 -18.8,-56 C-20,-53 -20.2,-50 -19.4,-47.4 L-18,-45.8 L-16.4,-46 L-15.2,-49.4 L-15.2,-55 C-13.8,-61 -12.8,-66 -12.4,-71 L-10.6,-82Z';
const arm = () => shape(armShape, SKIN, SKIN_I) + fill('M-13,-72 L-11.6,-80 L-12.6,-82 C-13.4,-74 -15,-64 -16.6,-56 L-15.4,-55 C-14,-61 -13,-66 -13,-72Z', SKIN_D) + line('M-17,-51 V-47', SKIN_D) + line('M-14,-88 L-14.6,-80', SKIN_L);
function waveArm(w: number, sleeve: string | null, long: boolean) {
  // upper arm hangs a little out, forearm lifts and tips with the wave
  const a = w, hand = `<g transform="translate(15.6 -71) rotate(${a})">`
    + shape('M-2.6,1 L-2,-9 L-1.8,-16 L2,-16 L2.4,-8 L2.6,1Z', SKIN, SKIN_I) + shape('M-2.4,-16 L-5,-19.4 L-3.6,-20.6 L-2,-19 L-2.2,-24.4 L-0.8,-25 L0.4,-25.4 L1.8,-25 L3.2,-23.6 L3.4,-18 L2.2,-15Z', SKIN, SKIN_I) + line('M-0.6,-24 V-20.6 M1.4,-24 V-20.6', SKIN_D) + fill('M0.8,0 L1.4,-14 L2.2,-14 L2.4,0Z', SKIN_D)
    + (long && sleeve ? shape('M-4,2 L-3.4,-13 L3.2,-13 L4,2Z', sleeve) + fill('M1.4,1 L1.6,-12.4 L3,-12.4 L3.6,1Z', shade(sleeve)) : '') + '</g>';
  const up = shape('M9,-92 C13,-92 14.8,-89 15.4,-84 L18.2,-72 L16,-68.6 L12.8,-70 L10.6,-82Z', SKIN, SKIN_I) + fill('M11.4,-80 L14,-71 L15.8,-69 L13,-70Z', SKIN_D);
  if (!sleeve) return hand + up;
  return hand + up + (long ? shape('M8,-92 C13,-92 15,-88 16,-83 L19.6,-71.6 L16.4,-67 L12,-69.6 L9,-80Z', sleeve) : shape('M8,-92 C13,-92 15,-88 16.4,-84 L18.8,-76 L12.4,-72.6 L9,-80Z', sleeve)) + line(long ? 'M11.5,-82 L14,-71' : 'M11.5,-82 L13,-74', shade(sleeve));
}

export function front(id: LookId, q: Front, hair?: Hair): string {
  const L = dress(id, hair), man = L.hair === 'short', top = CLOTH[L.top], bot = CLOTH[L.bottom], o: string[] = [];
  const w = man ? 0.9 : 0.8, at = (s: string) => big(s, 0, CHIN_Y + q.up), body = (s: string) => small(s, q.up, w), low = (s: string) => small(s, 0, w);
  // hair that falls behind
  if (L.hair === 'pony') o.push(at(shape('M-3,-16 C-3,-21 2,-22 5,-21 C10,-19.6 12,-14 12,-8 C12,-3 13,0 15,3 C16,6 14.6,9 13.4,11 L12,15 L9,13 L5,10 C7,5 8,0 8,-6Z', H, HD) + line('M6,-19 C10,-16 10,-8 10.4,-2 C11,3 13,5 12.4,10', HL) + fill('M6,9 L9,2 L10,12Z', HD)));
  if (L.hair === 'braid') o.push(at(shape('M-11,-7 C-13,-2 -13,3 -10,6 L-4,9 L4,9.4 C9,8 12.4,3 11,-7Z', H, HD)));
  if (L.hair === 'bun') o.push(at(shape('M-5.4,-15 C-7,-19 -4,-23 0,-23 C4,-23 7,-19 5.4,-15Z', H, HD) + line('M-4,-18 C-2,-21 2,-21 3.6,-19 M-1.6,-16 C0,-18.6 2,-18 3,-16', HL)));

  if (L.hair === 'open') o.push(at(shape('M-10,-8 C-13,-2 -13,6 -15,12 C-16,18 -14,23 -11,25 L-5,20 L5,20 L11,25 C14,23 16,18 15,12 C13,6 13,-2 10,-8Z', H, HD) + line('M-11,0 C-12,8 -13,14 -11,21 M11,0 C12,8 13,14 11,21', HL)));
  if (L.hair === 'bob' || L.hair === 'low') o.push(at(shape('M-10,-8 C-13,-2 -13,4 -12,8 L-8,10 L8,10 L12,8 C13,4 13,-2 10,-8Z', H, HD) + (L.hair === 'low' ? shape('M8,4 C13,3 16,7 14,11 C12,14 8,13 7,10Z', H, HD) : '')));

  // legs stay planted; everything above breathes
  o.push(low(leg(bot, L.loose) + flip(leg(bot, L.loose))));
  if (L.fit === 'bra') {
    o.push(low(fill('M-12,-57 C-10,-62 -9,-66 -8.6,-67 H8.6 C9,-66 10,-62 12,-57 L12,-52 L1,-48 H-1 L-12,-52Z', bot) + line('M-8.8,-67 C-9.6,-63 -12.4,-60 -13.3,-53 M8.8,-67 C9.6,-63 12.4,-60 13.3,-53', ink(bot)) +
      line('M-9.8,-61.5 C-4,-60.5 4,-60.5 9.8,-61.5', shade(bot)) + line('M0,-61 V-52', shade(bot)) + line('M-4,-52 L-1,-49 M4,-52 L1,-49', shade(bot))));
  } else o.push(low(fill('M-12,-58 H12 V-46 H-12Z', bot) + fill('M-12,-52 H12 V-46 H-12Z', shade(bot))));

  // neck
  o.push(body(shape('M-3.4,-99 L-3.6,-93 L-8,-91 L8,-91 L3.6,-93 L3.4,-99Z', SKIN, SKIN_I) + fill('M-3.4,-99 H3.4 V-95 L0,-93.6 L-3.4,-95Z', SKIN_D)));
  if (L.fit === 'bra') {
    o.push(body((q.cheer ? flip(waveArm(q.wave ?? 20, null, false)) : arm()) + (q.wave === undefined ? flip(arm()) : waveArm(q.wave, null, false))));
    o.push(body(shape('M-10,-92 C-11.4,-86 -10.6,-78 -9.4,-73 L-8.4,-66 H8.4 L9.4,-73 C10.6,-78 11.4,-86 10,-92 L4,-93 H-4Z', SKIN, SKIN_I) + fill('M-8.8,-73 L-8.2,-67 H-5.4 L-6.6,-73Z', SKIN_D) + fill('M-8,-73 H8 V-71.4 H-8Z', SKIN_D) + px(0, -69, 1, 1, SKIN_D) + line('M-5,-90 L-2,-89.4 M5,-90 L2,-89.4', SKIN_D)));
    o.push(body(shape('M-8.8,-93 L-5.6,-93 C-5.8,-87 -4.8,-85 -3,-84.6 H3 C4.8,-85 5.8,-87 5.6,-93 L8.8,-93 C8.8,-88 10.4,-85 10.2,-81 C10.2,-78 9,-77 8.8,-73.4 H-8.8 C-9,-77 -10.2,-78 -10.2,-81 C-10.4,-85 -8.8,-88 -8.8,-93Z', top)
      + line('M-9,-78.4 C-5,-76.6 -2,-77 0,-78 C2,-77 5,-76.6 9,-78.4', shade(top), 1.3) + line('M-8.6,-75.5 H8.6', shade(top)) + fill('M-9.6,-84 L-8,-84 L-7.4,-79 L-9.4,-79Z', shade(top)) + line('M4,-82.5 H7.6', hi(top), 1.4)));
    o.push(low(fill('M-9,-68 H9 L9.8,-63 H-9.8Z', bot) + line('M-9,-67.5 H9', ink(bot))));
  } else {
    const long = L.fit === 'long', hem = L.hem ?? (long ? -46 : L.loose ? -46.4 : -52);
    if (!long) o.push(body((q.cheer ? '' : arm()) + (q.wave === undefined ? flip(arm()) : '')));
    else { const hand = shape('M-19.4,-56 H-15 V-49.4 L-16.4,-46 L-18,-45.8 L-19.4,-47.4Z', SKIN, SKIN_I) + line('M-17,-51 V-47', SKIN_D); o.push(body((q.cheer ? '' : hand) + (q.wave === undefined ? flip(hand) : ''))); }
    if (q.wave !== undefined) o.push(body(waveArm(q.wave, top, long) + (q.cheer ? flip(waveArm(q.wave, top, long)) : '')));
    const sl = q.cheer ? 'C-11,-92 -12,-88 -11.4,-82 L-12,-70' : long ? 'C-13,-90.6 -15,-87 -16.2,-81 L-18.4,-67 C-19.4,-63 -20.6,-60 -20,-55.6 L-15,-54.8 C-14.4,-60 -13.4,-64 -12.8,-68' : 'C-12.6,-91.6 -14.6,-88.6 -16,-84.4 L-19.4,-75.4 L-18.8,-73.2 L-12.6,-71 L-12.4,-67';
    const sr = q.wave === undefined
      ? (long ? 'L12.8,-68 C13.4,-64 14.4,-60 15,-54.8 L20,-55.6 C20.6,-60 19.4,-63 18.4,-67 L16.2,-81 C15,-87 13,-90.6 9,-92' : 'L12.4,-67 L12.6,-71 L18.8,-73.2 L19.4,-75.4 L16,-84.4 C14.6,-88.6 12.6,-91.6 9,-92.6')
      : 'L12,-70 L11.4,-82 C12,-88 11,-92 9,-92.6';
    o.push(body(shape(`M-4.6,-93.4 L-9,-92.6 ${sl} L-13.2,-58 L-13,${hem} C-6,${hem + 1} 6,${hem + 1} 13,${hem} L13.2,-58 ${sr} L4.6,-93.4 C3,-90 -3,-90 -4.6,-93.4Z`, top)
      + line('M-11.6,-82 C-11.2,-78 -12,-74 -11.8,-69', shade(top), 1.4) + (q.wave === undefined ? line('M11.6,-82 C11.2,-78 12,-74 11.8,-69', shade(top), 1.4) : '')
      + fill(`M-12.4,-66 L-10.8,-68 C-10.4,-60 -11,-54 -10.6,${hem} L-13,${hem} L-13,-58Z`, shade(top)) + fill(`M12.4,-66 L11,-68 C11.4,-60 11.6,-54 11.2,${hem} L13,${hem} L13,-58Z`, shade(top))
      + (q.cheer ? '' : long ? line(`M-19.4,-58 L-15,-57${q.wave === undefined ? ' M19.4,-58 L15,-57' : ''}`, shade(top)) : line(`M-18.4,-75 L-12.6,-73${q.wave === undefined ? ' M18.4,-75 L12.6,-73' : ''}`, shade(top)))
      + line(`M-6,-66 L-4.6,-58 M-5,-58 L-3.6,-54 M6,-60 L7.4,-53 M2,${hem - 6} L2.4,${hem - 1} M-8,${hem - 7} L-8.6,${hem - 2}`, shade(top))
      + line(`M-12.4,${hem - 1.6} C-6,${hem - 0.6} 6,${hem - 0.6} 12.4,${hem - 1.6}`, shade(top)) + (q.cheer ? '' : line('M-12,-89 L-14.6,-83', hi(top))) + (long ? '' : line('M-3.8,-91 C-2,-88.6 2,-88.6 3.8,-91', shade(top)))));
  }
  // head
  const ear = (c = SKIN) => shape('M-10,-3 H-8 V2.4 H-9.4Z', c, SKIN_I);
  const ears = L.hair === 'pony' || man ? ear() + flip(ear(SKIN_D)) : '';
  o.push(at(ears), onHead(faceFront(q, man), 0, CHIN_Y + q.up));
  let hd = '';
  if (man) {
    hd += shape('M-9.4,-1 L-10,-7 C-10.6,-13 -7,-17.4 -2,-17.4 C5,-18.4 10.6,-14 10,-7 L9.4,-1 L8.2,-3 L7.8,-8 L6,-10.4 L-5,-10.4 L-7.6,-8 L-8.2,-3Z', H, HD)
      + line('M-7.6,-11 C-5,-15 2,-16 6.6,-13.4', HL, 1.5) + line('M-3,-15.6 L-5,-11.6 M2,-15.8 L0.4,-12 M6,-14.6 L5,-11.4', HL);
  } else if (L.hair === 'hijab') {
    const c = CLOTH[L.scarf!];
    hd += fill('M-7,-5 C-6,-10.6 6,-10.6 7,-5 L7,-12 H-7Z', '#fbf1e2')
      + `<path fill-rule="evenodd" d="M0,-16.6 C-7.6,-16.6 -10.4,-11 -10.6,-4 C-10.6,2 -9.6,6 -8,9.6 L8,9.6 C9.6,6 10.6,2 10.6,-4 C10.4,-11 7.6,-16.6 0,-16.6Z M0,-11 C-4,-11 -6.6,-8.4 -7,-5 L-7.2,-1 C-7,3 -5,7.4 0,8.2 C5,7.4 7,3 7.2,-1 L7,-5 C6.6,-8.4 4,-11 0,-11Z" fill="${c}" stroke="${ink(c)}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`
      + line('M-7,-11 C-4,-15 3,-15.4 6,-13', hi(c), 1.3) + line('M-9,-5 C-9.4,0 -8.6,4 -7,8 M8.8,-5 C9,0 8.6,4 7,8', shade(c), 1.3) + line('M5,-14 C8,-11 8.6,-8 8.8,-5', shade(c));
  } else if (L.hair === 'braid' || L.hair === 'open' || L.hair === 'bob' || L.hair === 'low') {
    hd += shape('M-8.4,0 C-11,-1 -11.4,-6 -10,-10 C-8,-15.4 -4,-16.6 0,-16.6 C4,-16.6 8,-15.4 10,-10 C11.4,-6 11,-1 9.4,0 C9,-4 7.6,-6.4 5,-8 C2.6,-9.4 1,-10.6 0,-12 C-1,-10.6 -2.6,-9.4 -5,-8 C-7.6,-6.4 -8.4,-4 -8.4,0Z', H, HD)
      + line('M-8,-8 C-7,-12 -4,-14 -2,-14.6 M8,-8 C7,-12 4,-14 2,-14.6', HL, 1.6) + line('M0,-15.6 V-12.4', HD) + line('M-9.4,-4 L-8.6,-7 M9.4,-4 L8.6,-7', HL);
    if (L.hair === 'open') hd += shape('M-9.6,-3 C-11,4 -11,12 -13,19 C-11,19 -9,15 -8.6,9 C-8,4 -8,1 -8.4,-2Z M9.6,-3 C11,4 11,12 13,19 C11,19 9,15 8.6,9 C8,4 8,1 8.4,-2Z', H, HD);
    if (L.hair === 'bob') hd += shape('M-9.8,-3 C-12,2 -12,7 -11,10 C-9,10 -7.6,7 -7.8,3 L-8.4,-2Z M9.8,-3 C12,2 12,7 11,10 C9,10 7.6,7 7.8,3 L8.4,-2Z', H, HD);
  } else {
    hd += shape('M-9,-2 C-10.6,-5 -10.2,-11 -7,-14 C-4,-16.6 4,-16.6 7,-14 C10.2,-11 10.6,-5 9,-2 L8.2,-5 C7.6,-8.4 5,-10.4 2,-10.6 L-2,-10.6 C-5,-10.4 -7.6,-8.4 -8.2,-5Z', H, HD)
      + line('M-7,-10.6 C-4,-13.6 3,-13.8 6.4,-11.4', HL, 1.3) + line('M-3,-14.4 L-4,-11 M2,-14.4 L3,-11 M-6,-12.8 L-7,-9', HL);
    if (L.hair === 'pony') hd += px(-1, -18, 4, 2, '#7f9a80') + px(-1, -17, 4, 1, '#5f7566');
    else hd += line('M-8.6,-3 C-10,0 -9.6,4 -10,7 M8.6,-3 C10,0 9.6,4 10,6', H, 1.2);
  }
  o.push(at(hd));
  if (L.scarf) { // the scarf wraps under her chin, over both shoulders, and one end falls in front
    const c = CLOTH[L.scarf];
    o.push(onHead(shape('M3,4 L14,4 L15,22 L10,26 L5,24Z', c) + line('M8,9 L8.6,22 M12,9 L12.4,22', shade(c))
      + shape('M-17,-8 C-20,-2 -20,4 -16,8 C-9,12 4,13 12,10 C18,8 20,2 17,-8 C12,1 6,3.4 0,3.4 C-6,3.4 -12,1 -17,-8Z', c)
      + line('M-16,-1 C-10,6 2,9 14,5 M-15,5 C-8,9 2,10.4 9,9', shade(c), 1.3) + line('M-13,1 C-7,5.6 5,7 14,0', hi(c), 1.2), 0, CHIN_Y + q.up));
  }
  if (L.hair === 'braid') {
    let b = '';
    for (let i = 0; i < 6; i++) { const y = 7 + i * 4.2, x = -8.4 + i * 0.4, w = 3 - i * 0.14; b += shape(`M${x - w},${y - 2} L${x + w},${y - 2} L${x + w - 0.4},${y + 2} L${x},${y + 3.6} L${x - w + 0.4},${y + 2}Z`, H, HD); }
    for (let i = 0; i < 6; i++) { const y = 7 + i * 4.2, x = -8.4 + i * 0.4; b += line(`M${x - 2},${y - 1} L${x},${y + 1.4} L${x + 2},${y - 1}`, HL); }
    o.push(at(b + px(-8, 30, 3, 1, '#7a4a3a') + px(-8, 31, 3, 2, H)));
  }
  return o.join('');
}
