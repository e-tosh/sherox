/** SVG -> pixel art. Draw 8x too big, then let each 8x8 block vote for one colour: flat, crisp, no blur. */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export async function pixelate(svg: string, x: number, y: number, w: number, h: number, K = 8): Promise<HTMLCanvasElement> {
  const im = new Image();
  im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * K}" height="${h * K}" viewBox="${x} ${y} ${w} ${h}">${svg}</svg>`);
  await im.decode();
  const big = document.createElement('canvas'); big.width = w * K; big.height = h * K;
  const bc = big.getContext('2d', { willReadFrequently: true })!; bc.drawImage(im, 0, 0);
  const s = new Uint32Array(bc.getImageData(0, 0, w * K, h * K).data.buffer);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const oc = out.getContext('2d')!, od = oc.createImageData(w, h), o = new Uint32Array(od.data.buffer), votes = new Map<number, number>();
  const R = w * K, need = K * K * 0.5;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = j * K * R + i * K, v0 = s[at];
    // most cells are one flat colour or empty: the corners and the middle give that away
    if (v0 === s[at + K - 1] && v0 === s[at + (K - 1) * R] && v0 === s[at + (K - 1) * R + K - 1] && v0 === s[at + (K >> 1) * R + (K >> 1)]) { if (v0 >>> 24 >= 200) o[j * w + i] = v0 | 0xff000000; continue; }
    votes.clear(); let solid = 0;
    for (let b = 0; b < K; b++) for (let a = 0; a < K; a++) { const v = s[at + b * R + a]; if (v >>> 24 < 200) continue; solid++; votes.set(v, (votes.get(v) ?? 0) + 1); }
    if (solid < need) continue;
    let best = 0, n = 0; votes.forEach((c, v) => { if (c > n) { n = c; best = v; } });
    o[j * w + i] = best | 0xff000000;
  }
  oc.putImageData(od, 0, 0);
  return out;
}
/** Twice the detail: corners and slopes are rounded off, colours stay exactly as they were (the Scale2x rule). */
function finer(s: Uint32Array, w: number, h: number): Uint32Array {
  const o = new Uint32Array(w * h * 4), W = w * 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, e = s[i], b = y ? s[i - w] : e, n = y < h - 1 ? s[i + w] : e, d = x ? s[i - 1] : e, f = x < w - 1 ? s[i + 1] : e, q = y * 2 * W + x * 2, flat = b === n || d === f;
    o[q] = !flat && d === b ? d : e; o[q + 1] = !flat && b === f ? f : e; o[q + W] = !flat && d === n ? d : e; o[q + W + 1] = !flat && n === f ? f : e;
  }
  return o;
}
export const FINE = 4;
export function sharpen(c: HTMLCanvasElement): HTMLCanvasElement {
  const { width: w, height: h } = c, a = new Uint32Array(c.getContext('2d')!.getImageData(0, 0, w, h).data.buffer), b = finer(finer(a, w, h), w * 2, h * 2);
  const out = document.createElement('canvas'); out.width = w * FINE; out.height = h * FINE;
  const g = out.getContext('2d')!, im = g.createImageData(out.width, out.height); new Uint32Array(im.data.buffer).set(b); g.putImageData(im, 0, 0);
  return out;
}
