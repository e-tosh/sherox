/**
 * The twin: a paper-cut figure drawn as one SVG, so there is nothing to download and she is sharp at any size.
 * Skin, hair, outfit and colours come straight from the answers. The same drawing goes on the story card.
 */
export type Look = 'covered' | 'athleisure' | 'classic' | 'studio' | 'man' | 'mother';
export type Hair = 'ponytail' | 'bun' | 'braid' | 'open' | 'bob' | 'hijab' | 'short' | 'low';
export type Pose = 'idle' | 'wave' | 'cheer';
export interface Who { look: Look; hair: Hair; skin?: string; tint?: string }

const SKIN: Record<string, string> = { s1: '#F3D2B5', s2: '#E6B98F', s3: '#CF9A6B', s4: '#B07A4E', s5: '#8A5A36', s6: '#5E3B24' };
const INK = '#1F1430', HAIR = '#2B1A1F';
/** What she wears for each "colours you actually wear" answer: [top, bottom, trim]. */
const TINT: Record<string, [string, string, string]> = {
  neutrals: ['#EDE6DA', '#2E2A35', '#8E8A86'],
  pastels: ['#F7C5D5', '#B7D3F2', '#FFF7EA'],
  bold: ['#E6297B', '#3440C9', '#FFB422'],
  earthy: ['#B5713F', '#4E5B34', '#F0D9B5'],
  prints: ['url(#print)', '#1F1430', '#FFB422'],
  mix: ['#FFB422', '#0E8F8A', '#E6297B'],
};
const PLAIN: [string, string, string] = ['#9FE0D2', '#1F1430', '#FFB422'];
const MAN: [string, string, string] = ['#C9F27B', '#2E2A35', '#FFF7EA'];
const MOTHER: [string, string, string] = ['#0E8F8A', '#F0D9B5', '#FFB422'];

const shade = (hex: string, by: number) => {
  if (!hex.startsWith('#')) return hex;
  const n = parseInt(hex.slice(1), 16), f = (c: number) => Math.max(0, Math.min(255, Math.round(c + by)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
};

function hairBack(h: Hair): string {
  switch (h) {
    case 'ponytail': return `<path d="M124 30c22 2 34 22 30 52-2 18-10 34-22 44 6-20 4-40-6-56z" fill="${HAIR}"/><circle cx="126" cy="34" r="7" fill="#E6297B"/>`;
    case 'bun': return `<circle cx="100" cy="20" r="16" fill="${HAIR}"/>`;
    case 'open': return `<path d="M62 64c-4-40 18-52 38-52s42 12 38 52c-2 22 8 40 6 60-10 8-22 6-28 0H84c-6 6-18 8-28 0-2-20 8-38 6-60z" fill="${HAIR}"/>`;
    case 'bob': return `<path d="M60 66c-2-38 18-54 40-54s42 16 40 54c0 16 2 26-2 34H62c-4-8-2-18-2-34z" fill="${HAIR}"/>`;
    case 'braid': return `<path d="M62 66c-2-36 16-54 38-54s40 18 38 54l-6 20H68z" fill="${HAIR}"/>`;
    case 'low': return `<circle cx="128" cy="92" r="13" fill="${HAIR}"/>`;
    default: return '';
  }
}
function hairFront(h: Hair, cloth: string): string {
  const cap = `<path d="M65 66c-3-34 14-50 35-50s38 16 35 50c-9-13-21-20-35-19-14-1-26 6-35 19z" fill="${HAIR}"/>`;
  switch (h) {
    case 'hijab': {
      const c = cloth === INK ? '#3B2D52' : cloth;
      return `<path fill-rule="evenodd" d="M100 14c27 0 43 21 43 48 0 18 6 36 14 50-18 12-38 16-57 16s-39-4-57-16c8-14 14-32 14-50 0-27 16-48 43-48zm0 22c-15 0-25 13-25 30s10 30 25 30 25-13 25-30-10-30-25-30z" fill="${c}"/><path d="M75 60c6-12 14-18 25-18s19 6 25 18c-6-8-15-12-25-12s-19 4-25 12z" fill="${shade(c, 26)}"/>`;
    }
    case 'short': return `<path d="M65 64c-3-32 14-48 35-48s38 16 35 48c-4-12-12-20-20-22-10 4-30 4-38-2-6 4-10 12-12 24z" fill="${HAIR}"/>`;
    case 'braid': return `${cap}<g fill="${HAIR}"><ellipse cx="66" cy="96" rx="9" ry="11"/><ellipse cx="63" cy="114" rx="8.500" ry="10.500"/><ellipse cx="61" cy="131" rx="7.500" ry="10"/><ellipse cx="60" cy="147" rx="6.500" ry="9"/></g><circle cx="60" cy="158" r="5" fill="#E6297B"/>`;
    case 'bob': return `<path d="M63 70c-4-36 14-54 37-54s41 18 37 54c-7-16-20-25-37-24-17-1-30 8-37 24z" fill="${HAIR}"/>`;
    default: return cap;
  }
}

/** One arm, hanging from the shoulder and turned to the pose. `sleeve` is how far down the top covers it. */
function arm(x: number, deg: number, skin: string, top: string, sleeve: number, side: 'l' | 'r') {
  const s = sleeve ? `<rect x="${x - 9}" y="102" width="18" height="${sleeve}" rx="9" fill="${top}"/>` : '';
  return `<g class="arm ${side}" transform="rotate(${deg} ${x} 110)"><rect x="${x - 7}" y="104" width="14" height="76" rx="7" fill="${skin}"/>${s}</g>`;
}

/** The whole figure as SVG markup, in a 200×320 box with her feet at y=304. */
export function figure(w: Who, pose: Pose = 'idle'): string {
  const skin = SKIN[w.skin ?? ''] ?? SKIN.s3, man = w.look === 'man';
  const [top, bottom, trim] = man ? MAN : w.look === 'mother' ? MOTHER : TINT[w.tint ?? ''] ?? PLAIN;
  const deg = pose === 'cheer' ? [152, -152] : pose === 'wave' ? [14, -148] : [14, -14];
  const sx = man ? 76 : 71, sleeve = { covered: 68, athleisure: 30, classic: 26, studio: 0, man: 26, mother: 50 }[w.look];
  const wide = w.look === 'classic' || w.look === 'covered' || man || w.look === 'mother';
  const legs = `<rect x="77" y="184" width="21" height="112" rx="10" fill="${skin}"/><rect x="102" y="184" width="21" height="112" rx="10" fill="${skin}"/>`;
  const pants = wide
    ? `<path d="M73 178h54l3 108c0 4-3 6-6 6h-18c-3 0-5-2-5-5l-1-74-1 74c0 3-2 5-5 5H76c-3 0-6-2-6-6z" fill="${bottom}"/>${w.look === 'classic' ? `<path d="M74 186l-2 100" stroke="${trim}" stroke-width="4" stroke-linecap="round"/><path d="M126 186l2 100" stroke="${trim}" stroke-width="4" stroke-linecap="round"/>` : ''}`
    : `<path d="M76 ${w.look === 'studio' ? 160 : 178}h48l-1 112c0 4-3 6-6 6h-9c-3 0-6-2-6-6l-2-78-2 78c0 4-3 6-6 6h-9c-3 0-6-2-6-6z" fill="${bottom}"/>${w.look === 'studio' ? `<path d="M76 160h48v7H76z" fill="${trim}"/>` : ''}`;
  const body = `<path d="M${sx} 108c0-6 6-10 14-10h30c8 0 14 4 14 10l-4 78H${sx + 4}z" fill="${skin}"/>`;
  const shirt = {
    covered: `<path d="M64 108c0-7 8-11 18-11h36c10 0 18 4 18 11l6 116c-12 6-28 8-42 8s-30-2-42-8z" fill="${top}"/><path d="M88 97c3 8 8 11 12 11s9-3 12-11" fill="none" stroke="${trim}" stroke-width="3" stroke-linecap="round"/>`,
    athleisure: `<path d="M63 108c0-7 8-11 18-11h38c10 0 18 4 18 11l2 88c-12 5-26 6-39 6s-27-1-39-6z" fill="${top}"/><path d="M87 97c3 9 8 12 13 12s10-3 13-12" fill="${skin}"/>`,
    classic: `<path d="M66 108c0-7 8-11 18-11h32c10 0 18 4 18 11l1 78c-11 4-23 5-35 5s-24-1-35-5z" fill="${top}"/><path d="M88 97c3 8 8 10 12 10s9-2 12-10" fill="${skin}"/><path d="M66 124h68" stroke="${trim}" stroke-width="5"/>`,
    studio: `<path d="M74 108c0-6 6-10 13-10 3 8 8 11 13 11s10-3 13-11c7 0 13 4 13 10l-3 36c-8 3-15 4-23 4s-15-1-23-4z" fill="${top}"/>`,
    man: `<path d="M64 108c0-7 8-11 18-11h36c10 0 18 4 18 11l-1 82c-11 4-23 5-35 5s-24-1-35-5z" fill="${top}"/><path d="M89 97c3 7 7 9 11 9s8-2 11-9" fill="${skin}"/>`,
    mother: `<path d="M65 108c0-7 8-11 18-11h34c10 0 18 4 18 11l7 138c-13 5-28 7-42 7s-29-2-42-7z" fill="${top}"/><path d="M100 98v30" stroke="${trim}" stroke-width="3" stroke-linecap="round"/><path d="M118 98c10 30 14 70 10 120" fill="none" stroke="${trim}" stroke-width="7" stroke-linecap="round" opacity=".9"/>`,
  }[w.look];
  const face = `<g class="face"><g class="eyes" fill="${INK}"><ellipse cx="88" cy="68" rx="3.400" ry="4"/><ellipse cx="112" cy="68" rx="3.400" ry="4"/></g>`
    + `<path d="M91 80q9 8 18 0" fill="none" stroke="${INK}" stroke-width="2.600" stroke-linecap="round"/>`
    + (man ? '' : `<circle cx="79" cy="78" r="5.500" fill="#E6297B" opacity=".3"/><circle cx="121" cy="78" r="5.500" fill="#E6297B" opacity=".3"/>`) + '</g>';
  const shoes = `<path d="M70 296c0-6 6-9 15-9s14 3 14 9v4c0 2-2 4-4 4H74c-2 0-4-2-4-4z" fill="${trim}"/><path d="M101 296c0-6 5-9 14-9s15 3 15 9v4c0 2-2 4-4 4h-21c-2 0-4-2-4-4z" fill="${trim}"/><path d="M71 301h27M102 301h27" stroke="${INK}" stroke-width="3" opacity=".55"/>`;
  const sl = sx - 4, sr = 200 - sl;
  return `<defs><pattern id="print" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="14" height="14" fill="#FFB422"/><rect width="5" height="14" fill="#E6297B"/><rect x="9" width="3" height="14" fill="#0E8F8A"/></pattern>`
    + `<filter id="cut" x="-20%" y="-10%" width="140%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="4.5" result="d"/><feFlood flood-color="#FFF7EA" result="f"/><feComposite in="f" in2="d" operator="in"/></filter></defs>`
    + `<g class="who">${hairBack(w.hair)}${legs}${pants}${shoes}${body}${shirt}${arm(sl, deg[0], skin, top, sleeve, 'l')}`
    + `<rect x="92" y="88" width="16" height="16" rx="6" fill="${shade(skin, -14)}"/><circle cx="100" cy="62" r="34" fill="${skin}"/>${face}${hairFront(w.hair, bottom)}${arm(sr, deg[1], skin, top, sleeve, 'r')}</g>`;
}

const NS = 'http://www.w3.org/2000/svg';
/** A die-cut sticker of her: the same figure with a paper edge all round, so she reads on any colour. */
export function sticker(w: Who, pose: Pose = 'idle'): string {
  const inner = figure(w, pose), at = inner.indexOf('<g class="who">');
  return `${inner.slice(0, at)}<g filter="url(#cut)">${inner.slice(at)}</g>${inner.slice(at)}`;
}
export function twin(w: Who, pose: Pose = 'idle', label = ''): SVGSVGElement {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '-12 -6 224 320'); el.setAttribute('class', `twin ${pose}`);
  if (label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); } else el.setAttribute('aria-hidden', 'true');
  el.innerHTML = sticker(w, pose);
  return el;
}
/** For the story card: the figure as a picture the canvas can draw. */
export function portrait(w: Who, pose: Pose = 'idle'): Promise<HTMLImageElement> {
  const svg = `<svg xmlns="${NS}" viewBox="-12 -6 224 320" width="896" height="1280">${sticker(w, pose)}</svg>`;
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('figure')); i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
}
