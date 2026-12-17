/** The same characters seen from behind, for when the camera follows them down the path. */
import { body, head, CHIN_Y } from './face';
import { CLOTH, dress, HAIR, hi, ink, shade, SKIN, SKIN_D, SKIN_I, SKIN_L, type Hair, type LookId } from './girl';

const [H, HL, HD] = HAIR;
const n = (v: number) => Math.round(v * 100) / 100;
const shape = (d: string, c: string, i = ink(c)) => `<path d="${d}" fill="${c}" stroke="${i}" stroke-width="2" stroke-linejoin="round" paint-order="stroke"/>`;
const fill = (d: string, c: string) => `<path d="${d}" fill="${c}"/>`;
const line = (d: string, c: string, w = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
/** tapered limb through three points: [x, y, half width] */
const limb = (p: [number, number, number][], c: string, i?: string) =>
  shape(`M${p.map(([x, y, w]) => `${n(x - w)},${n(y)}`).join('L')}L${[...p].reverse().map(([x, y, w]) => `${n(x + w)},${n(y)}`).join('L')}Z`, c, i ?? ink(c));

/** p: 0..1 through the stride, or null to stand still */
export function back(id: LookId, p: number | null, hair?: Hair): string {
  const L = dress(id, hair), top = CLOTH[L.top], bot = CLOTH[L.bottom], o: string[] = [], man = L.hair === 'short';
  const a = (p ?? 0) * Math.PI * 2, go = p !== null, s = go ? Math.sin(a) : 0, up = go ? -Math.abs(Math.cos(a)) * 4 : 0, sway = s * 1.2, tail = go ? Math.sin(a - 0.7) * 5 : 0;

  const leg = (side: number, lift: number) => {
    const hx = side * 6.4, kx = side * (6.2 - lift * 1.4), fx = side * (6.6 - lift * 4.2), ky = -29 + up - lift * 4, fy = -9 - lift * 19, w = L.loose ? 1.25 : 1;
    let r = '';
    if (lift > 0.35) r += shape(`M${n(fx - 4)},${n(fy - 1)} C${n(fx - 4.6)},${n(fy + 5)} ${n(fx - 4)},${n(fy + 11)} ${n(fx)},${n(fy + 11.6)} C${n(fx + 4)},${n(fy + 11)} ${n(fx + 4.6)},${n(fy + 5)} ${n(fx + 4)},${n(fy - 1)}Z`, '#b9a892', '#54443f') + line(`M${n(fx - 2.4)},${n(fy + 3)}h5 M${n(fx - 2.6)},${n(fy + 5.4)}h5.4 M${n(fx - 2.4)},${n(fy + 7.8)}h5`, '#8d7d6c');
    else r += shape(`M${n(fx - 3.6)},${n(fy + 1)} L${n(fx + 3.6)},${n(fy + 1)} L${n(fx + 4.4)},${n(fy + 9)} L${n(fx - 4.4)},${n(fy + 9)}Z`, '#e6d8c6', '#54443f') + fill(`M${n(fx - 4)},${n(fy + 7)}h8v2h-8Z`, '#b3a392') + line(`M${n(fx)},${n(fy + 1)}v5`, '#c9b8a5', 1.6);
    if (!L.loose) r += limb([[fx, fy - 3, 2.4], [fx, fy + 1.4, 2.3]], SKIN_D, SKIN_I);
    r += limb([[hx, -54 + up, 6.6], [kx + side * 0.4, ky - 8, 5.4 * w], [kx, ky, 4.2 * w], [(kx + fx) / 2 + side * 0.5, (ky + fy) / 2, 4.7 * w], [fx, fy - (L.loose ? 0 : 2), (L.loose ? 3.5 : 2.5) + lift * 0.5]], bot);
    r += fill(`M${n(hx - side * 2)},${n(-48 + up)} L${n(hx - side * 5)},${n(-48 + up)} L${n(kx - side * 3)},${n(ky)} L${n(fx - side * 2)},${n(fy - 3)} L${n(fx - side * 0.4)},${n(fy - 3)} L${n(kx - side * 1.6)},${n(ky)}Z`, shade(bot)) + line(`M${n(kx - 2.6)},${n(ky)}q2.6,1.6 5.2,0`, shade(bot));
    return r;
  };
  const la = go ? Math.max(0, Math.cos(a)) : 0, lb = go ? Math.max(0, -Math.cos(a)) : 0;
  o.push(la > lb ? leg(1, lb) + leg(-1, la) : leg(-1, la) + leg(1, lb));

  const arm = (side: number, t: number) => {
    const sx = side * 12, e: [number, number] = go ? [side * (18.4 + t * 1.2), -72 - t * 4] : [side * 16.2, -69], h: [number, number] = go ? [side * (15 + (t > 0 ? -0.5 : 3.6) * t), -73 + (t > 0 ? 17 : 10) * t] : [side * 17.6, -50];
    let r = shape(`M${n(h[0] - 2.2)},${n(h[1] - 1)} h4.4 l0.6,4 l-1.6,2.6 h-2.4 l-1.4,-2.6Z`, SKIN, SKIN_I);
    r += limb([[sx, -88, 3.4], [(sx + e[0]) / 2, (-88 + e[1]) / 2, 3.2], [e[0], e[1], 2.8]], SKIN, SKIN_I) + shape(`M${n(e[0] - 2.8)},${n(e[1])} L${n(e[0] + 2.8)},${n(e[1])} L${n(h[0] + 2.1)},${n(h[1])} L${n(h[0] - 2.1)},${n(h[1])}Z`, SKIN, SKIN_I) + fill(`M${n(e[0] - 2.6)},${n(e[1] - 3)}h5.2v4h-5.2Z`, SKIN) + line(`M${n(sx + side)},-85 L${n(e[0] + side * 1.4)},${n(e[1] - 2)}`, side < 0 ? SKIN_L : SKIN_D);
    if (L.fit === 'long') r += shape(`M${n(e[0] - 3.8)},${n(e[1])} L${n(e[0] + 3.8)},${n(e[1])} L${n(h[0] + 3)},${n(h[1] - 1.6)} L${n(h[0] - 3)},${n(h[1] - 1.6)}Z`, top) + limb([[sx, -89, 4.6], [e[0], e[1] + 1, 3.9]], top);
    if (L.fit === 'tee') r += limb([[sx, -89, 4.8], [(sx * 0.25 + e[0] * 0.75), -88 * 0.25 + e[1] * 0.75, 5]], top);
    return `<g transform="translate(${n(sway * 0.6)} ${n(up)})">${r}</g>`;
  };
  const ta = go ? s : 0;
  // an arm swung forward is hidden by the body, one swung back is in front of it
  o.push(arm(-1, ta), arm(1, -ta));

  const b: string[] = [];
  b.push(fill('M-9,-68 H9 C11.6,-62 13.4,-57 13,-50 L0.8,-46 H-0.8 L-13,-50 C-13.4,-57 -11.6,-62 -9,-68Z', bot), line('M-9,-68 C-11.6,-62 -13.6,-57 -13.4,-50 M9,-68 C11.6,-62 13.6,-57 13.4,-50', ink(bot)), line('M0,-60 V-47 M-9,-51 C-6,-48.6 -3,-48.6 -0.6,-50 M9,-51 C6,-48.6 3,-48.6 0.6,-50', shade(bot)));
  b.push(shape('M-3.6,-98 L-4,-92 L4,-92 L3.6,-98Z', SKIN, SKIN_I));
  if (L.fit === 'bra') {
    b.push(shape('M-10.4,-92 C-12,-86 -10.8,-78 -9.4,-73 L-8.8,-66 H8.8 L9.4,-73 C10.8,-78 12,-86 10.4,-92 L4,-94 H-4Z', SKIN, SKIN_I), line('M0,-74 V-67', SKIN_D, 1.2), line('M-7,-87 C-6,-84 -5,-83 -4,-82 M7,-87 C6,-84 5,-83 4,-82', SKIN_D),
      shape('M-8.4,-92.4 H-5.2 C-4.6,-87 -2.4,-85.4 0,-85.4 C2.4,-85.4 4.6,-87 5.2,-92.4 H8.4 C7.6,-86 8.4,-82.6 10.6,-80 L9.2,-73.4 H-9.2 L-10.6,-80 C-8.4,-82.6 -7.6,-86 -8.4,-92.4Z', top), line('M-9.4,-76 H9.4', shade(top)), line('M-3,-83 H3', hi(top), 1.2),
      fill('M-9,-68.4 H9 L10.4,-62.6 H-10.4Z', bot), line('M-9,-68 H9', ink(bot)), line('M-10.4,-62.4 H10.4', shade(bot)));
  } else {
    const hem = L.hem ?? (L.fit === 'long' ? -45 : L.loose ? -47 : -51), w = 13.4 + Math.abs(s) * 0.4;
    b.push(shape(`M-4.6,-94 L-10,-92.6 C-14,-91 -14.4,-86 -13,-80 L-12.4,-66 L${-w},${hem} C-6,${hem + 1.4} 6,${hem + 1.4} ${w},${hem} L12.4,-66 L13,-80 C14.4,-86 14,-91 10,-92.6 L4.6,-94 C2,-92.4 -2,-92.4 -4.6,-94Z`, top),
      fill(`M12.6,-78 L12,-66 L13,${hem} L9.4,${hem} C10.4,-58 9.6,-66 11,-80Z`, shade(top)), fill(`M-12.4,-70 L-13,${hem} L-11,${hem} L-11,-64Z`, shade(top)),
      line(`M${n(-2 + s * 2)},-74 C-4,-66 -3,-58 ${n(-5 + s)},-52 M${n(4 + s * 2)},-70 C5,-62 4,-58 6,-52`, shade(top), 1.2), line(`M-12.6,${hem - 1.8} C-6,${hem - 0.6} 6,${hem - 0.6} 12.6,${hem - 1.8}`, shade(top)), line('M-5,-92.4 C-2,-90.4 2,-90.4 5,-92.4', shade(top)), line('M-11,-90 L-12.6,-83', hi(top)));
  }
  o.push(`<g transform="translate(${n(sway * 0.6)} ${n(up)})">${b.join('')}</g>`);

  const all = body(o.join(''), 0, man ? 0.9 : 0.8);
  // head from behind
  let h = '';
  const ears = shape('M-10,-3 H-8 V2.4 H-9.4Z', SKIN, SKIN_I) + shape('M10,-3 H8 V2.4 H9.4Z', SKIN_D, SKIN_I);
  if (L.hair === 'hijab') {
    const c = CLOTH[L.scarf!];
    h += shape(`M-11,-5 C-11,-19 11,-19 11,-5 C11,4 12,10 13,15 C${n(8 + tail * 0.4)},20 ${n(-6 + tail * 0.4)},21 -13,15 C-12,10 -11,4 -11,-5Z`, c) + line(`M-7,-11 C-3,-16 4,-16 8,-11`, hi(c), 1.4) + line(`M-8,4 C-6,11 -4,16 -3,20 M8,4 C6,11 5,15 ${n(4 + tail * 0.3)},20 M0,6 V19`, shade(c), 1.2) + fill('M6,-10 C10,-5 9,4 11,14 L8,17 C8,8 7,-2 6,-10Z', shade(c));
  } else {
    h += L.hair === 'braid' ? '' : ears;
    h += man
      ? shape('M-8.4,3 C-11,-4 -11,-17.6 0,-17.8 C11,-17.6 11,-4 8.4,3 C5,5.6 -5,5.6 -8.4,3Z', H, HD) + line('M-6.6,-11 C-3,-15.6 3,-15.6 7,-11 M-6,-4 L-5,1 M-2,-6 L-1.6,1 M3,-6 L2.6,1 M6,-4 L5.4,1', HL, 1.2)
      : shape(L.hair === 'braid' ? 'M-9,5 C-12.6,-4 -11,-17 0,-17 C11,-17 12.6,-4 9,5 C5,10 -5,10 -9,5Z' : 'M-8.6,2 C-11.6,-5 -10.6,-17 0,-17 C10.6,-17 11.6,-5 8.6,2 C5,6.6 -5,6.6 -8.6,2Z', H, HD) + line('M-7,-9 C-5,-14 -2,-15 0,-15 M7,-9 C5,-14 3,-15 2,-15 M-7,-3 C-5,-7 -2,-9 -1,-11 M7,-3 C5,-7 2,-9 1,-11 M-5,2 C-3,-2 -1,-5 0,-8 M5,2 C3,-2 1,-5 0,-8', HL);
    if (L.hair === 'pony') h += shape(`M-4,-12 C-7,-6 ${n(-7 + tail * 0.4)},4 ${n(-5.6 + tail * 0.8)},12 C${n(-4 + tail)},19 ${n(-1 + tail * 1.2)},23 ${n(1 + tail * 1.2)},25 C${n(4 + tail)},20 ${n(6 + tail * 0.8)},13 ${n(6 + tail * 0.5)},5 C7,-2 6,-8 4,-12Z`, H, HD) + line(`M-2.6,-9 C-4,0 ${n(-3 + tail * 0.6)},8 ${n(-1 + tail)},18 M2,-9 C3,-1 ${n(3 + tail * 0.5)},8 ${n(2.4 + tail)},16`, HL, 1.3) + fill('M-4,-14 H4 V-11 H-4Z', '#7f9a80') + fill('M-4,-12 H4 V-11 H-4Z', '#5f7566');
    if (L.hair === 'open') h += shape(`M-8.6,-12 C-13,-4 -12,6 ${n(-13 + tail * 0.4)},14 C${n(-13 + tail * 0.6)},17 ${n(-10 + tail * 0.7)},19 ${n(-7 + tail * 0.7)},19 L${n(tail * 0.8)},21 L${n(7 + tail * 0.7)},19 C${n(10 + tail * 0.7)},19 ${n(13 + tail * 0.6)},20 ${n(13 + tail * 0.4)},14 C12,6 13,-4 8.6,-12 C4,-16 -4,-16 -8.6,-12Z`, H, HD) + line(`M-6,-8 C-8,2 ${n(-8 + tail * 0.4)},12 ${n(-7 + tail * 0.6)},20 M0,-10 C-1,2 ${n(tail * 0.4)},12 ${n(tail * 0.7)},22 M6,-8 C8,2 ${n(8 + tail * 0.4)},12 ${n(7 + tail * 0.6)},20`, HL, 1.3);
    if (L.hair === 'bob' || L.hair === 'low') h += shape('M-8.6,-12 C-13,-4 -13,4 -12,9 C-6,12 6,12 12,9 C13,4 13,-4 8.6,-12 C4,-16 -4,-16 -8.6,-12Z', H, HD) + line('M-6,-8 C-9,0 -9,5 -8,8 M0,-10 V8 M6,-8 C9,0 9,5 8,8', HL, 1.3);
    if (L.hair === 'bun') h += shape('M-7,-13 C-9,-21 -4,-25 0,-25 C4,-25 9,-21 7,-13 C4,-10 -4,-10 -7,-13Z', H, HD) + line('M-5,-17 C-3,-22 3,-22 5,-18 M-3,-13 C0,-18 3,-17 4,-14', HL, 1.2) + line('M-8,2 L-9,7 M8,2 L9,6', HD);
    if (L.hair === 'braid') for (let i = 0; i < 6; i++) { const y = 7 + i * 4.4, x = (tail * i) / 6, w = 3.8 - i * 0.3; h += shape(`M${n(x - w)},${y - 2} L${n(x + w)},${y - 2} L${n(x + w - 0.4)},${y + 2} L${n(x)},${y + 3.6} L${n(x - w + 0.4)},${y + 2}Z`, H, HD) + line(`M${n(x - 2.4)},${y - 1} L${n(x)},${y + 1.4} L${n(x + 2.4)},${y - 1}`, HL) + (i === 5 ? fill(`M${n(x - 2)},${y + 2.4}h4v2h-4Z`, '#c8694a') : ''); }
  }
  return all + head(h, Math.round(sway), CHIN_Y + Math.round(up * 0.8));
}
