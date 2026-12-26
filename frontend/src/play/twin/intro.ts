/**
 * How she gets to the shop, before the first question: her phone buzzes, she drives across town on the map, she arrives.
 * It is a short film with a Skip button; nothing in it is a question and none of its time is counted.
 */
import { sfx } from '../sfx';
import { h, haptic } from '../ui/dom';
import type { Who } from './figure';
import { cinema } from './stage';
import { guard, l } from './ui';

const XS = [-180, -60, 60, 180, 300, 420, 540, 660, 780], YS = [-610, -470, -330, -190, -50, 90, 230, 370, 510, 650, 790, 930, 1070, 1210];
const ROUTE: [number, number][] = [[300, 790], [300, 650], [180, 650], [180, 370], [300, 370], [300, 230], [420, 230], [420, 120]];
/** The route as one line, its corners rounded so the car turns instead of snapping. */
function line(p: [number, number][], r = 26) {
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i], [cx, cy] = p[i + 1], la = Math.hypot(bx - ax, by - ay), lc = Math.hypot(cx - bx, cy - by);
    d += ` L${bx - ((bx - ax) / la) * r} ${by - ((by - ay) / la) * r} Q${bx} ${by} ${bx + ((cx - bx) / lc) * r} ${by + ((cy - by) / lc) * r}`;
  }
  const e = p[p.length - 1]; return `${d} L${e[0]} ${e[1]}`;
}
/** The town from above: blocks, a park, a strip of sea, the roads between, and the way to the shop. */
function town(): string {
  const way = line(ROUTE); let blocks = '', marks = '';
  for (let i = 0; i < XS.length - 1; i++) for (let j = 0; j < YS.length - 1; j++) {
    const x0 = XS[i] + 15, x1 = XS[i + 1] - 15, y0 = YS[j] + 15, y1 = YS[j + 1] - 15, k = (i * 7 + j * 13) % 9, w = x1 - x0, t = y1 - y0;
    if ((XS[i] === 60 && YS[j] === 230) || (XS[i] === 420 && YS[j] === 510)) { blocks += `<rect class="park" x="${x0}" y="${y0}" width="${w}" height="${t}" rx="10"/>`; for (let n = 0; n < 7; n++) blocks += `<circle class="tree" cx="${x0 + 14 + ((n * 37) % (w - 28))}" cy="${y0 + 14 + ((n * 53) % (t - 28))}" r="7"/>`; continue; }
    if (XS[i] < -60) { blocks += `<rect class="sea" x="${XS[i]}" y="${YS[j]}" width="120" height="140"/>`; continue; }
    blocks += `<rect class="blk b${k % 3}" x="${x0}" y="${y0}" width="${w}" height="${t}" rx="8"/>`;
    for (let n = 0; n < 3; n++) { const hh = 16 + ((k * 3 + n) % 4) * 8; blocks += `<rect class="roof${(k + n) % 5 === 0 ? ' lit' : ''}" x="${x0 + 9 + n * 27}" y="${y0 + 10 + ((n * 29 + k * 11) % (t - hh - 20))}" width="${16 + ((k + n) % 3) * 4}" height="${hh}" rx="3"/>`; }
  }
  for (const x of XS) marks += `<path class="dash" d="M${x} -620V1220"/>`;
  for (const y of YS) marks += `<path class="dash" d="M-190 ${y}H790"/>`;
  return `<svg viewBox="0 0 600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="world">
    <rect class="road" x="-200" y="-640" width="1000" height="1880"/>${blocks}${marks}
    <text class="rn" x="196" y="644">MG ROAD</text><text class="rn" x="186" y="560" transform="rotate(-90 186 560)">STATION RD</text><text class="rn" x="306" y="224">PARK STREET</text>
    <path class="glow" d="${way}"/><path class="way" pathLength="1" d="${way}"/>
    <g class="from"><circle cx="300" cy="790" r="13"/><text x="322" y="796">HOME</text></g>
    <g class="pin" transform="translate(420 120)"><circle class="ping" r="16"/><circle class="ping p2" r="16"/><path d="M0 4C-22 -22 -17 -46 0 -46S22 -22 0 4Z"/><circle class="eye" cy="-27" r="7"/></g>
    <g class="shop" transform="translate(420 50)"><rect x="-74" y="-17" width="148" height="34" rx="17"/><text y="6">SHE ROX</text></g>
    <g class="car" transform="translate(300 790) rotate(-90)"><ellipse class="beam" cx="32" rx="28" ry="16"/><rect x="-18" y="-11" width="36" height="22" rx="8"/><rect class="glass" x="-2" y="-8" width="10" height="16" rx="3"/></g>
  </g></svg>`;
}

export async function intro(id: number, who: Who): Promise<void> {
  const timers: number[] = []; let finish = () => {}, reel: { stop(): void; at(): number } | null = null;
  const at = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
  const km = h('b', null, '1.2'), eta = h('span', null, '4 min'), screen = h('canvas', { class: 'film' }) as HTMLCanvasElement;
  const radar = h('div', { class: 'radar' }); radar.innerHTML = town();
  const el = h('div', { id: 'intro', class: 's1' }, screen, h('i', { class: 'bar t' }), h('i', { class: 'bar b' }), h('i', { class: 'cut' }),
    h('div', { class: 'ping-bar' }, h('i', null, 'SR'), h('div', null, h('small', null, l(['SHE ROX · now', 'SHE ROX · abhi'])), h('b', null, l(['Your twin is ready.', 'Tumhari twin ready hai.'])), h('span', null, l(['The store is 1.2 km away. Come build her.', 'Store 1.2 km door hai. Aao, use banao.'])))),
    h('div', { class: 'hud' }, radar, h('div', { class: 'brief' }, h('small', null, l(['On the way', 'Raaste mein'])), h('strong', null, l(['To the store', 'Store ki taraf'])), h('div', { class: 'run' }, h('span', null, km, ' km'), eta))),
    h('div', { class: 'here' }, h('small', null, l(['You have arrived', 'Pahunch gaye'])), h('b', null, 'SHE ROX'), h('span', null, l(['Activewear, built with you', 'Activewear, tumhare saath bana']))),
    h('button', { type: 'button', class: 'skip', onclick: () => { sfx('tap'); finish(); } }, l(['Skip', 'Skip'])));
  document.body.appendChild(el);
  const way = el.querySelector('.way') as SVGPathElement, car = el.querySelector('.car') as SVGGElement, world = el.querySelector('.world') as SVGGElement, len = way.getTotalLength(); let turn = -90;
  /** The little map in the corner keeps the car in its middle. f: how far along the drive, 0 to 1. */
  const chart = (f: number) => {
    const a = way.getPointAtLength(f * len), b = way.getPointAtLength(Math.min(len, f * len + 6));
    let to = f < 0.995 ? (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI : turn; while (to - turn > 180) to -= 360; while (to - turn < -180) to += 360; turn += (to - turn) * 0.35;
    car.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${turn.toFixed(1)})`); world.setAttribute('transform', `translate(${(300 - a.x).toFixed(1)} ${(450 - a.y).toFixed(1)})`);
    km.textContent = (1.2 * (1 - f)).toFixed(1); eta.textContent = `${Math.max(1, Math.ceil(4 * (1 - f)))} min`;
  };
  chart(0);
  try {
    const m = await guard(id, cinema());
    await guard(id, new Promise<void>((done) => {
      finish = done; el.classList.add('on');
      const drive = () => { el.className = 'on s2'; sfx('whoosh'); at(1900, () => sfx('turn')); }, arrive = () => { el.className = 'on s3'; sfx('reveal'); haptic(18); };
      at(500, () => { sfx('pop'); haptic(14); }); at(2700, () => sfx('open'));
      timers.push(window.setInterval(() => chart(reel ? reel.at() : 0), 33));
      if (m) { try { reel = m.film(screen, who, (what) => (what === 'drive' ? drive() : what === 'arrive' ? arrive() : done())); } catch { reel = null; } }
      // a phone that cannot draw the film still gets the message and the arrival
      if (!reel) { el.classList.add('plain'); at(2400, arrive); at(4400, done); }
    }));
  } finally { timers.forEach((x) => { clearTimeout(x); clearInterval(x); }); el.classList.add('out'); const film = reel as { stop(): void } | null; setTimeout(() => { film?.stop(); el.remove(); }, 420); }
}
