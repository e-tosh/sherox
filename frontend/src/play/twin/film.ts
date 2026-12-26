/**
 * The opening film: an ordinary bright morning. She is on a bench reading a message, gets up and walks to her car, drives
 * her right-hand-drive 4x4 through an Indian bazaar, and walks into the shop. Her movements are recordings of real people
 * (motion.ts); the street is bazaar.ts, the vehicles are traffic.ts, the paving, bench, shutters and light are photographed.
 */
import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer, type DataTexture, type Material, type Texture,
} from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Who } from './figure';
import { build, dispose, grab, legTo, settle, step, stock, type Rig } from './model3d';
import { bazaar } from './bazaar';
import { garage, SEAT, type Kind, type Vehicle } from './traffic';
import { many, oak, plaster, RANGE, smudge } from './shop';

interface Part { name: string; mat: string; n: number; t: number; lo: number[]; s: number[]; p: number; nn: number; i: number; w: 2 | 4; ul?: number[]; us?: number[]; uv?: number }
interface Set3 { parts: Record<string, Record<string, BufferGeometry>>; tex: Record<string, Texture>; light: DataTexture }
let set: Promise<Set3> | null = null, got: Set3 | null = null;
const file = (n: string) => new URL(`./street/${n}`, import.meta.url).href;
/** Fetch the street and the car, once. */
export function ready(): Promise<Set3> {
  return (set ??= (async () => {
    const pic = (n: string, colour: boolean) => new TextureLoader().loadAsync(file(`${n}.jpg`)).then((t) => { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = SRGBColorSpace; return t; });
    const names = ['asphalt', 'paving', 'bench', 'shutter'], bumps = ['asphalt-n', 'paving-n'];
    const load = (n: string) => Promise.all([fetch(file(`${n}.json`)).then((r) => r.json() as Promise<Part[]>), fetch(file(`${n}.bin`)).then((r) => r.arrayBuffer())]);
    const [one, two, light, ...pics] = await Promise.all([load('street'), load('bazaar'), new HDRLoader().loadAsync(file('light.hdr')), ...names.map((n) => pic(n, true)), ...bumps.map((n) => pic(n, false))]);
    const parts: Set3['parts'] = {}, tex: Record<string, Texture> = {}; [...names, ...bumps].forEach((n, i) => { tex[n] = pics[i]; if (!['asphalt', 'paving'].includes(n.replace('-n', ''))) pics[i].flipY = false; });
    for (const [list, bin] of [one, two]) for (const e of list) {
      const g = new BufferGeometry(), q = new Uint16Array(bin, e.p, e.n * 3), P = new Float32Array(e.n * 3); for (let i = 0; i < P.length; i++) P[i] = e.lo[i % 3] + (q[i] / 65535) * e.s[i % 3];
      g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(new Int8Array(bin, e.nn, e.n * 3), 3, true)); g.setIndex(new BufferAttribute(e.w === 2 ? new Uint16Array(bin, e.i, e.t * 3) : new Uint32Array(bin, e.i, e.t * 3), 1));
      if (e.uv !== undefined) { const u = new Uint16Array(bin, e.uv, e.n * 2), U = new Float32Array(e.n * 2); for (let i = 0; i < U.length; i++) U[i] = e.ul![i % 2] + (u[i] / 65535) * e.us![i % 2]; g.setAttribute('uv', new BufferAttribute(U, 2)); }
      (parts[e.name] ??= {})[e.mat] = g;
    }
    return (got = { parts, tex, light });
  })().catch((e) => { set = null; throw e; }));
}

const ease = (x: number) => { const a = Math.max(0, Math.min(1, x)); return a * a * (3 - 2 * a); };
const put = <T extends { position: Vector3 }>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
function picture(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): CanvasTexture { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }
/** A morning sky: pale at the rooftops, blue overhead, thin high cloud. */
function heaven(): CanvasTexture {
  return picture(1024, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 290); g.addColorStop(0, '#7DA7CC'); g.addColorStop(0.45, '#A9C5D8'); g.addColorStop(0.85, '#DEE0D8'); g.addColorStop(1, '#EADFCB'); x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    let s = 41; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let c = 0; c < 15; c++) { const cx = r() * 1024, cy = 70 + r() * 150, w = 60 + r() * 130; for (let i = 0; i < 46; i++) { const px = cx + (r() - 0.5) * w * 2, py = cy + (r() - 0.5) * 22 * (1 - Math.abs(px - cx) / w), q = 10 + r() * 30, a = 0.05 + r() * 0.07, f = x.createRadialGradient(px, py, 0, px, py, q); f.addColorStop(0, `rgba(255,255,255,${a * 1.6})`); f.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = f; x.fillRect(px - q, py - q, q * 2, q * 2); } }
  });
}
/** A street tree: a bent trunk and a crown of leafy sprays, lit from outside in. */
function tree(seed: number): { trunk: BufferGeometry; crown: BufferGeometry } {
  let s = seed * 7919 + 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), T: BufferGeometry[] = [new CylinderGeometry(0.07, 0.12, 2.6, 9).translate(0, 1.3, 0)], P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [], c = new Vector3(0, 3.9, 0);
  for (let i = 0; i < 6; i++) T.push(new CylinderGeometry(0.02, 0.055, 1.7, 6).translate(0, 0.85, 0).rotateZ(0.45 + r() * 0.45).rotateY(i * 1.05 + r()).translate(0, 2.35 + r() * 0.3, 0));
  const q = new Quaternion(), v = new Vector3(), d = new Vector3();
  for (let i = 0; i < 190; i++) {
    d.set(r() - 0.5, (r() - 0.42) * 0.9, r() - 0.5).normalize(); const k = 0.55 + 0.45 * Math.cbrt(r()), o = new Vector3(d.x * 1.65 * k, d.y * 1.35 * k, d.z * 1.65 * k).add(c), w = 0.42 + r() * 0.3, b = P.length / 3; q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(x * w, y * w, 0).applyQuaternion(q).add(o); P.push(v.x, v.y, v.z); v.sub(c).normalize(); N.push(v.x, v.y * 0.8 + 0.35, v.z); U.push((x + 1) / 2, (y + 1) / 2); } I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const crown = new BufferGeometry(); crown.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); crown.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3)); crown.setAttribute('uv', new BufferAttribute(new Float32Array(U), 2)); crown.setIndex(I); return { trunk: mergeGeometries(T), crown };
}
/** A spray of leaves on nothing. */
function spray(): CanvasTexture {
  return picture(256, 256, (x) => { let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 120; i++) { const a = r() * 6.28, d = 108 * Math.sqrt(r()), g = 74 + r() * 70; x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(r() * 6.28); x.fillStyle = `rgb(${g * (0.62 + r() * 0.22)},${g},${g * 0.4})`; x.beginPath(); x.ellipse(0, 0, 14 + r() * 7, 5.5 + r() * 3, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(214,226,160,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-14, 0); x.lineTo(14, 0); x.stroke(); x.restore(); } });
}

export interface Film { stop(): void; at(): number }
/** The bench as it comes has a seat 65 cm up, taller than a chair: bring it to 46 cm, where she sits, and keep its back tall. */
function seat(g: BufferGeometry): BufferGeometry {
  const o = g.clone(), p = o.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y < 0.65 ? y * 0.71 : 0.4615 + (y - 0.65) * 1.6); } o.computeBoundingSphere(); return o;
}
/** Four shots, one street. `cue` is told when the drive starts, when she arrives, and when it is over. `hold`: draw this second only (for checking). */
export function film(canvas: HTMLCanvasElement, who: Who, cue: (what: 'drive' | 'arrive' | 'end') => void, hold?: number): Film {
  const S = got!, { parts, tex } = S, r = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: hold !== undefined }); let dpr = Math.min(devicePixelRatio || 1, 1.6); r.setPixelRatio(dpr);
  r.outputColorSpace = SRGBColorSpace; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 0.92; r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene(), cam = new PerspectiveCamera(40, 1, 0.08, 700), D = 118, own: { dispose(): void }[] = [], K = <T extends { dispose(): void }>(o: T) => { own.push(o); return o; };
  const pm = new PMREMGenerator(r); scene.environment = K(pm.fromEquirectangular(S.light).texture); scene.environmentIntensity = 0.62; pm.dispose(); scene.fog = new Fog('#E8DFCF', 40, 230);
  const dome = new Mesh(K(new SphereGeometry(420, 40, 24)), K(new MeshBasicMaterial({ map: K(heaven()), side: BackSide, fog: false }))); scene.add(dome);
  const sun = new DirectionalLight('#FFE9CC', 3.5), SUN = new Vector3(-13, 24, -11); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.055; sun.shadow.radius = 2.5; const sc = sun.shadow.camera; sc.near = 1; sc.far = 80; scene.add(sun, sun.target, new HemisphereLight('#CFE2F5', '#8B7A68', 0.55));
  const light = (x: number, z: number, span: number) => { sun.target.position.set(x, 0, z); sun.position.copy(SUN).add(sun.target.position); if (sc.right !== span) { sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.updateProjectionMatrix(); } };
  const std = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => K(new MeshStandardMaterial(o)), solid = (g: BufferGeometry, m: Material, cast = true) => { const o = new Mesh(K(g), m); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
  const tiled = (n: string, u: number, v: number, colour = '#ffffff') => { const t = K(tex[n].clone()), b = K(tex[`${n}-n`].clone()); t.repeat.set(u, v); b.repeat.set(u, v); return std({ map: t, normalMap: b, normalScale: new Vector2(0.8, 0.8), roughness: 0.92, color: colour }); };

  // the road and the pavements: photographed asphalt and paving
  const flat = (w: number, d: number, m: Material, x: number, y: number, z: number) => { const o = solid(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), m, false); o.position.set(x, y, z); return o; }, Z0 = -46, Z1 = D + 74, LEN = Z1 - Z0, MID = (Z0 + Z1) / 2;
  flat(9.4, LEN, tiled('asphalt', 3, LEN / 3.1, '#BDB6AC'), -2.9, 0, MID); const pave = tiled('paving', 2.2, LEN / 2.2, '#CFC4B4'); flat(4.8, LEN, pave, 4.2, 0.14, MID); flat(4.8, LEN, pave, -10, 0.14, MID);
  const paint = std({ color: '#E9E6DF', roughness: 0.85, transparent: true, opacity: 0.86 }), lines: BufferGeometry[] = []; for (let z = Z0; z < Z1; z += 6) lines.push(new PlaneGeometry(0.13, 2.6).rotateX(-Math.PI / 2).translate(-1.75, 0.006, z)); for (let i = 0; i < 9; i++) lines.push(new PlaneGeometry(0.52, 3).rotateX(-Math.PI / 2).translate(1.1 - i * 0.98, 0.007, D - 13)); solid(mergeGeometries(lines), paint, false);

  // the buildings, shops, poles, wires and kerbs (bazaar.ts); the gap is where the SHE ROX shop stands
  bazaar({ scene, K, parts, tex, from: Z0, to: Z1, gap: [D - 7.3, D + 11.3] });
  const panes = K(new MeshPhysicalMaterial({ color: '#2B3640', roughness: 0.06, metalness: 0.2, envMapIntensity: 1.7 }));
  // trees, lamps, cars left at the kerb
  const M = new Matrix4(), Q = new Quaternion(), UP = new Vector3(0, 1, 0), spots = (all: [number, number, number, number][], g: BufferGeometry, m: Material) => { for (let from = 0; from < all.length; from += 6) { const list = all.slice(from, from + 6), o = new InstancedMesh(g, m, list.length); list.forEach(([x, y, z, a], i) => o.setMatrixAt(i, M.compose(new Vector3(x, y, z), Q.setFromAxisAngle(UP, a), new Vector3(1, 1, 1)))); o.castShadow = true; o.receiveShadow = true; o.computeBoundingSphere(); scene.add(o); } };   // in clumps of six, so what is out of sight is not drawn
  const leafT = K(spray()), leafM = std({ map: leafT, alphaTest: 0.42, side: DoubleSide, roughness: 0.75, color: '#F2F7DE' }), bark = std({ color: '#6B5744', roughness: 1 });
  leafM.onBeforeCompile = (p) => { p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );'); };   // a leaf seen from behind is lit like its crown, not turned grey
  for (let k = 0; k < 2; k++) { const t = tree(k + 1), list: [number, number, number, number][] = []; for (let i = k; i < 11; i += 2) for (const side of [1, -1]) { const z = Z0 + 26.5 + i * 21 + (side < 0 ? 6 : 0); if (side > 0 && (Math.abs(z - D) < 7.5 || Math.abs(z - 1) < 5)) continue; list.push([side > 0 ? 2.55 : -8.4, 0.14, z, i * 1.7]); } spots(list, K(t.trunk), bark); spots(list, K(t.crown), leafM); }
  // her 4x4 and everyone else's (traffic.ts)
  /** `shell` is everything above the axles: it dips and shivers while the wheels stay on the road. */
  type Car = Vehicle & { z: number };
  const streak = K(picture(256, 256, (x) => {
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 126); for (const [at, c] of [[0, 'rgba(120,122,126,1)'], [0.16, 'rgba(96,98,102,1)'], [0.22, 'rgba(52,53,56,.92)'], [0.55, 'rgba(74,75,79,.82)'], [0.86, 'rgba(98,99,103,.86)'], [0.93, 'rgba(160,162,166,.95)'], [0.985, 'rgba(120,122,126,.9)'], [1, 'rgba(0,0,0,0)']] as [number, string][]) g.addColorStop(at, c); x.clearRect(0, 0, 256, 256); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  })), shadeG = K(new PlaneGeometry(1, 1)), shadeM = K(new MeshBasicMaterial({ map: K(smudge()), transparent: true, opacity: 0.85, depthWrite: false })), make = garage(K, streak);
  /** Roll the wheels by the road that has gone under them, point the front pair, and smear the spokes once they are too quick to see. */
  const roll = (c: Car, z: number, dt: number, steer = 0) => {
    const d = z - c.z; c.z = z; if (Math.abs(d) < 3) for (const o of c.wheels) o.rotation.x = (o.rotation.x + Math.abs(d) / c.rad) % (Math.PI * 2);
    const spin = Math.abs(d) < 3 && dt > 0 ? Math.abs(d) / c.rad / dt : 0; c.blur.opacity = Math.max(0, Math.min(0.94, (spin - 9) / 20)); c.hubs[0].rotation.y = c.hubs[1].rotation.y = steer;
  };
  const cars: Car[] = [], motor = (kind: Kind, colour?: string, own = false, still = false): Car => { const c = make(kind, colour, own, still), s = new Mesh(shadeG, shadeM); s.scale.set(c.wide * 1.22, c.long * 1.12, 1); s.position.y = 0.012; s.rotation.x = -Math.PI / 2; c.g.add(s); scene.add(c.g); const q = Object.assign(c, { z: 1e9 }); if (!own) cars.push(q); return q; };
  const mine = motor('thar', '#E58FA6', true), front = mine.lamps;
  // left at the far kerb, facing the other way
  ([['scorpio', '#5B1F24'], ['auto'], ['harrier', '#2E4F6B'], ['auto'], ['hatch', '#ECEAE4'], ['safari', '#E9E6DF'], ['auto'], ['scorpio', '#1F2226'], ['hatch', '#B3261E']] as [Kind, string?][]).forEach(([k, c], i) => { const o = motor(k, c, false, true); o.g.position.set(-6.5, 0, -16 + i * 14.5 + (i % 3) * 1.4); o.g.rotation.y = Math.PI + (k === 'auto' ? 0.05 : 0); });
  // coming the other way, and one auto going ours, some way ahead
  const coming = ([['auto'], ['double', '#B01E1C'], ['scorpio', '#EDEBE6'], ['auto'], ['bus', '#A81F1D'], ['harrier', '#B5542A']] as [Kind, string?][]).map(([k, c]) => { const o = motor(k, c); o.g.rotation.y = Math.PI; return o; }), ahead = motor('auto');
  const meet = (z0: number, dt: number) => coming.forEach((c, i) => { c.g.position.set(i % 3 ? -4 : -3.75, 0, z0 + i * 25); roll(c, c.g.position.z, dt); });

  // the shop: a dark-framed glass front with the shop you can see into behind it
  const SZ = D + 2, shopG = put(new Group(), 6.6, 0.14, SZ); shopG.rotation.y = -Math.PI / 2; scene.add(shopG);   // in here +z looks out at the street, +x runs down it
  const into = (g: BufferGeometry, m: Material, x: number, y: number, z: number, cast = true) => { const o = put(new Mesh(K(g), m), x, y, z); o.castShadow = cast; o.receiveShadow = true; shopG.add(o); return o; };
  const facade = std({ map: K(plaster('#EFE8DD')), roughness: 0.9 }), frame = std({ color: '#1C1B1D', roughness: 0.45, metalness: 0.4 }), floorM = std({ map: K(oak(1024, 1024, 12, [176, 132, 92], 5)), roughness: 0.45 }), wallIn = std({ map: K(plaster('#F1E7DA', 5)), emissive: '#FFDDB4', emissiveIntensity: 0.2, roughness: 0.95 }), warm = K(new MeshBasicMaterial({ color: '#FFF3DF', toneMapped: false }));
  into(new BoxGeometry(18, 5.6, 9), facade, 0, 6.6, -4.5); for (const s of [-1, 1]) into(new BoxGeometry(2.2, 3.8, 9), facade, s * 7.9, 1.9, -4.5);
  for (let i = 0; i < 5; i++) { into(new BoxGeometry(1.7, 2.3, 0.1), frame, -6.4 + i * 3.2, 6.7, 0.0); into(new BoxGeometry(1.56, 2.16, 0.1), panes, -6.4 + i * 3.2, 6.7, 0.02); into(new BoxGeometry(1.95, 0.12, 0.3), facade, -6.4 + i * 3.2, 5.48, 0.08); } into(new BoxGeometry(18.4, 0.35, 0.6), facade, 0, 9.4, 0.1);
  const inside = into(new BoxGeometry(13.6, 3.7, 6), wallIn, 0, 1.85, -3.05, false); (inside.material as MeshStandardMaterial).side = BackSide; const fl = into(new PlaneGeometry(13.6, 6).rotateX(-Math.PI / 2), floorM, 0, 0.012, -3, false); fl.receiveShadow = false;
  for (let i = 0; i < 9; i++) into(new CylinderGeometry(0.13, 0.13, 0.05, 20), warm, -5.6 + i * 1.4, 3.6, -1.6 - (i % 2) * 1.8, false);
  for (const y of [0.07, 3.72]) into(new BoxGeometry(13.6, 0.14, 0.12), frame, 0, y, 0); for (const x of [-6.75, -3.9, -1.15, 1.15, 3.9, 6.75]) into(new BoxGeometry(0.07, 3.7, 0.12), frame, x, 1.85, 0);
  const pane = K(new MeshPhysicalMaterial({ color: '#DCE8E8', roughness: 0.02, transparent: true, opacity: 0.13, envMapIntensity: 1.2, depthWrite: false })); for (const [x, w] of [[-5.3, 2.8], [-2.5, 2.7], [2.5, 2.7], [5.3, 2.8]]) into(new PlaneGeometry(w, 3.55), pane, x, 1.9, 0.02, false);
  const doors = [-1, 1].map((s) => { const d = new Group(); for (const [w, h, x, y] of [[0.05, 3.5, -0.54, 1.85], [0.05, 3.5, 0.54, 1.85], [1.1, 0.06, 0, 3.56], [1.1, 0.12, 0, 0.16], [0.025, 0.9, -s * 0.42, 1.2]]) { const o = put(new Mesh(K(new BoxGeometry(w, h, 0.05)), frame), x, y, 0); o.castShadow = true; d.add(o); } d.add(put(new Mesh(K(new PlaneGeometry(1.05, 3.4)), pane), 0, 1.85, 0)); d.position.set(s * 0.57, 0, -0.06); shopG.add(d); return d; });
  const word = K(picture(1024, 160, (x) => { x.fillStyle = '#1C1B1D'; x.fillRect(0, 0, 1024, 160); x.fillStyle = '#F4EBDD'; x.font = '800 104px "Archivo Variable", Archivo, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const s = 'SHE ROX'; let px = 512 - 330; for (const c of s) { x.fillText(c, px, 86); px += c === ' ' ? 80 : 112; } }));
  into(new BoxGeometry(14.2, 0.78, 0.24), frame, 0, 4.16, 0.08); into(new PlaneGeometry(4.6, 0.72), std({ map: word, roughness: 0.6, emissive: '#ffffff', emissiveMap: word, emissiveIntensity: 0.35 }), 0, 4.16, 0.206, false);
  // what stands in the window and behind it
  const goods = stock(), brass = std({ color: '#B8935A', metalness: 0.9, roughness: 0.35 });
  goods.forms.forEach((f, i) => [[-5.6, 0.1], [4.5, -0.25]].forEach(([x, a], k) => { const g = new Group(); for (const p of f) { const o = new Mesh(p.g, p.m); g.add(o); } g.position.set(x + i * 1.0 + k * 0.1, 0.2, -0.75 - i * 0.2); g.rotation.y = a; shopG.add(g); }));
  for (const x of [-5.1, 5.1]) into(new BoxGeometry(2.9, 0.2, 1.1), facade, x, 0.1, -0.8);
  for (const x of [-4.4, 0, 4.4]) { into(new CylinderGeometry(0.014, 0.014, 2.7, 10).rotateZ(Math.PI / 2), brass, x, 1.95, -5.6); shopG.add(many(goods.tee, Array.from({ length: 16 }, (_, i) => ({ x: x - 1.2 + i * 0.16, y: 1.9, z: -5.6, turn: Math.PI / 2 + (i % 3 - 1) * 0.1, c: RANGE[(i >> 1) % RANGE.length] }))), many(goods.trousers, Array.from({ length: 13 }, (_, i) => ({ x: x - 1.15 + i * 0.19, y: 0.98, z: -5.6, s: 0.86, turn: Math.PI / 2, c: RANGE[(i + 3) % RANGE.length] })))); }
  shopG.add(many(goods.shoe, Array.from({ length: 10 }, (_, i) => ({ x: -2.6 + (i % 5) * 0.3 + (i > 4 ? 3.8 : 0), y: 0.82, z: -2.6, turn: 0.5, c: RANGE[(i * 3) % RANGE.length] })))); for (const x of [-2, 1.8]) into(new BoxGeometry(1.7, 0.8, 0.6), floorM, x, 0.41, -2.6);

  // her, the bench, the people going by
  const riders: Rig[] = [], under = (q: Rig) => { const b = new Mesh(shadeG, shadeM); b.scale.setScalar(0.72); b.rotation.x = -Math.PI / 2; b.position.y = 0.008; q.root.add(b); return q; };
  const peds = ([{ look: 'covered', hair: 'hijab', skin: 's5', tint: 'pastels' }, { look: 'classic', hair: 'open', skin: 's2', tint: 'earthy' }, { look: 'mother', hair: 'bun', skin: 's4' }] as Who[]).map((p) => { const q = under(build(p)); q.go = q.walk = 1; scene.add(q.root); return q; });
  const stroll = (q: Rig, x: number, z: number, dir: number, dt: number, t: number, now: number, v = 1.18) => { q.root.position.set(x, 0.14, z); q.spin.rotation.y = dir > 0 ? 0 : Math.PI; step(q, dt * v); settle(q, t, 1, false, now); };
  const SIT = new Vector3(3.55, 0.14, 0.9), FACE = Math.PI + 0.62, bench = new Mesh(K(seat(parts.bench.wood)), std({ map: tex.bench, roughness: 0.75, color: '#E9E2D8' })); bench.castShadow = bench.receiveShadow = true; bench.scale.set(1.45, 1, 1.05); bench.position.set(SIT.x + Math.sin(FACE) * 0.012, 0.14, SIT.z + Math.cos(FACE) * 0.012); bench.rotation.y = FACE; scene.add(bench);
  const g = under(build(who)); scene.add(g.root); g.joy = 0.4; g.seed = 0; g.clip = 'f_sit'; g.arms = 'f_text'; g.aw = 1;
  // the autos on the move each have a driver; she is set once and then goes along with it
  [ahead, coming[0], coming[3]].forEach((c, i) => { const q = build({ look: 'classic', hair: i % 2 ? 'bun' : 'braid', skin: ['s4', 's3', 's5'][i], tint: 'earthy' }); q.clip = 'f_sit'; q.root.position.set(0, 0.36, 0.1); c.shell.add(q.root); c.g.updateMatrixWorld(true); q.custom = (o) => { legTo(o, 'L', 1.42, 0.12, 1.3); legTo(o, 'R', 1.42, 0.12, 1.3); o.chest.updateWorldMatrix(true, true); for (const s of ['L', 'R'] as const) grab(o, s, o.chest.worldToLocal(c.shell.localToWorld(new Vector3(o.k.arms[s].out * 0.28, 1.07, 0.5)))); }; settle(q, 0, 1, false, 1e6); riders.push(q); });
  const T0 = 2.7, TW = 4.75, T1 = 6.5, TC = 7.9, T2 = 13.2, T3 = 16.4; let t0 = -1, raf = 0, shot = 0, prog = 0, lastT = 0, done = false, W = 0, H = 0, slow = 0, seen = 0, from: Vector3 | null = null; const v = new Vector3(), look = new Vector3();
  /** Hands on the wheel, seat back, feet forward. */
  const driving = (q: Rig) => { for (const n of ['Bip01_Neck', 'Bip01_Head']) q.bones[n].quaternion.slerp(q.k.stand[n], 0.75); legTo(q, 'L', 1.42, 0.06, 1.05); legTo(q, 'R', 1.42, 0.06, 1.05); q.chest.updateWorldMatrix(true, true); for (const s of ['L', 'R'] as const) grab(q, s, q.chest.worldToLocal(mine.shell.localToWorld(v.set(SEAT.wheel.x + q.k.arms[s].out * 0.165, SEAT.wheel.y, SEAT.wheel.z - 0.02))).clone()); };
  function draw(t: number, dt: number, now: number) {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height; if (w !== W || h !== H) { W = w; H = h; r.setSize(w, h, false); cam.aspect = w / Math.max(1, h); }
    const tall = cam.aspect < 0.8; let fov = tall ? 48 : 34;
    if (t < T1) {
      // 1. a message comes in; she gets up and walks to the car
      const p = ease(t / T1), go = t > TW ? t - TW : 0; if (t > T0 && g.clip !== 'f_stand') { g.clip = 'f_stand'; g.clipAt = T0; g.arms = ''; }
      if (!go) { g.root.position.copy(SIT); g.spin.rotation.y = FACE; } else {
        if (!from) { g.root.updateMatrixWorld(true); from = g.bones.Bip01.getWorldPosition(new Vector3()).setY(0.14); g.clip = ''; g.go = 1; }
        const to = Math.PI + 1.02, a = Math.min(1, go / 0.6); g.spin.rotation.y = FACE + (to - FACE) * ease(a); const s = 1.2 * Math.max(0, go - 0.25 + 0.25 * Math.exp(-go * 4)); g.root.position.set(from.x + Math.sin(to) * s, 0, from.z + Math.cos(to) * s); g.root.position.y = 0.14 * (1 - ease((1.98 - g.root.position.x) / 0.2 + 0.2)); step(g, dt * 1.2 * Math.min(1, go * 3));
      }
      mine.g.position.set(0.3, 0, -0.2); front.emissiveIntensity = t > T1 - 0.9 && Math.floor((t - T1) * 6) % 2 ? 5 : 1.2;
      cam.position.set(tall ? 2.2 - 0.4 * p : 1.95 - 0.35 * p, 1.42 - 0.08 * p, -3.7 + 0.4 * p); look.set((tall ? 3.5 : 3.2) - (tall ? 1.05 : 0.95) * ease((t - TW + 0.4) / 2), 0.86 + 0.14 * ease((t - T0) / 1.6), 0.8 - 0.55 * ease((t - TW + 0.4) / 2)); cam.lookAt(look); if (tall) fov = 44; light(1.5, 3, 15);
      stroll(peds[0], 5.7, 9 + t * 1.18, 1, dt, t, now); stroll(peds[1], 4.75, 24 - t * 1.18, -1, dt, t, now); stroll(peds[2], -9.4, 6 + t * 1.1, 1, dt, t, now, 1.1); meet(24 - t * 8, dt); ahead.g.position.set(0.1, 0, 34); 
    } else if (t < T2) {
      // 2. at the wheel, seen through the windscreen, then the drive with the camera beside and behind
      if (shot < 1) { shot = 1; cue('drive'); front.emissiveIntensity = 1.8; g.clip = 'f_sit'; g.clipAt = 0; g.arms = ''; g.aw = 0; g.go = g.walk = 0; g.root.children.forEach((c) => { if (c !== g.spin) c.visible = false; }); mine.shell.add(g.root); g.root.position.set(SEAT.x, SEAT.y, SEAT.z); g.spin.rotation.set(-0.12, 0, 0); g.custom = driving; }
      const L = T2 - T1, u = (t - T1) / L;
      // speeds up over the first quarter, holds, slows over the last fifth
      const A = 0.28, B = 0.24, top = 1 / (1 - A / 2 - B / 2), at = (n: number) => (n <= 0 ? 0 : n < A ? (top * n * n) / (2 * A) : n < 1 - B ? top * (n - A / 2) : 1 - (top * (1 - Math.min(1, n)) ** 2) / (2 * B)), sp = u < A ? u / A : u > 1 - B ? (1 - u) / B : 1; prog = at(u);
      // where the road takes it: out from the kerb, a little wander, back in. The car points along that line and the front wheels lead it round
      const side = (n: number) => 0.3 - 0.55 * ease((at(n) * D) / 24) + 0.45 * ease((at(n) * D - (D - 26)) / 26), H = 0.012, head = (n: number) => Math.atan2(side(n + H) - side(n - H), Math.max(0.6, (at(n + H) - at(n - H)) * D)), run = Math.max(0.6, (at(u + H) - at(u - H)) * D);
      const steer = Math.max(-0.42, Math.min(0.42, Math.atan((2.45 * (head(u + H) - head(u - H))) / run) * 2.2)), push = ease(u / 0.05) * (1 - ease((u - A + 0.06) / 0.08)), stop = ease((u - 1 + B) / 0.06) * (1 - ease((u - 0.95) / 0.05));
      mine.g.position.set(side(u), 0, -0.2 + prog * D); mine.g.rotation.set(0, head(u), 0); roll(mine, mine.g.position.z, dt, steer);
      const z = mine.g.position.z, x = mine.g.position.x, k = ease((t - TC) / 2.6), rough = sp * 0.006;
      mine.shell.rotation.set(-0.011 * push + 0.013 * stop + Math.sin(t * 9.1) * 0.0009 * sp, 0, -head(u) * 0.12); mine.shell.position.y = (Math.sin(t * 13.7) + Math.sin(t * 22.3) * 0.6) * 0.0028 * sp;
      if (t < TC) { cam.position.set(x - 1.5 + 0.3 * (t - T1), 1.62, z + 2.95); look.set(x - (tall ? 0.42 : 0.26), 1.33, z + 0.1); fov = tall ? 38 : 28; }
      else { const off = tall ? 1.45 : 1; cam.position.set(x - (4 * (1 - k) + Math.sin(k * Math.PI) * (tall ? 2.6 : 2)) * (tall ? 1.1 : 1) - 0.3 * k, 1.0 + (tall ? 1.35 : 0.95) * k, z + (4.6 * (1 - k) - 6.6 * k) * off); look.set(x, 0.75 + 0.35 * k, z + 0.3 + 4.5 * k * k * k); fov = (tall ? 56 : 42) + 5 * sp; }
      cam.position.y += Math.sin(t * 37) * rough; cam.position.x += Math.sin(t * 29) * rough; cam.lookAt(look); light(x - 1, z + 10, 24);
      stroll(peds[0], 4.9, 46 + (t - T1) * 1.18, 1, dt, t, now); stroll(peds[1], 5.3, 84 - (t - T1) * 1.18, -1, dt, t, now); stroll(peds[2], -9.6, 66 + (t - T1) * 1.1, 1, dt, t, now, 1.1);
      meet(74 - (t - T1) * 11, dt); ahead.g.position.set(-0.1, 0, 40 + (t - T1) * 14.5); roll(ahead, ahead.g.position.z, dt);
    } else {
      // 3. out of the car, across the pavement and in at the door
      if (shot < 2) { shot = 2; cue('arrive'); scene.add(g.root); g.root.children.forEach((c) => { c.visible = true; }); g.custom = null; g.clip = ''; g.spin.rotation.set(0, Math.PI / 2, 0); g.walk = g.go = 1; mine.g.position.set(0.5, 0, D - 3.4); mine.g.rotation.set(0, 0, 0); mine.shell.rotation.set(0, 0, 0); mine.shell.position.y = 0; mine.blur.opacity = 0; mine.hubs[0].rotation.y = mine.hubs[1].rotation.y = 0; front.emissiveIntensity = 0.3; coming.forEach((c, i) => c.g.position.set(-4, 0, D - 24 - i * 25)); ahead.g.position.set(0.2, 0, D + 40); }
      const q = t - T2, open = ease((q - 0.7) / 0.9); prog = 1; g.root.position.set(2.7 + q * 1.24, 0.14, SZ); step(g, dt * 1.24);
      doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (0.57 + 1.06 * open); }); stroll(peds[0], 4.4, D + 15 - q * 1.18, -1, dt, t, now); stroll(peds[2], 5.5, D - 9 + q * 1.1, 1, dt, t, now, 1.1); peds[1].root.visible = false;
      const f = ease(q / 3.2); cam.position.set(tall ? -5.4 + 1.4 * f : -4.2 + 1.3 * f, 1.55, SZ - 2.6 + 1.5 * f); look.set(6.2, tall ? 2.35 : 1.95, SZ + 0.1); cam.lookAt(look); fov = tall ? 52 : 36; light(3, SZ, 15);
    }
    dome.position.set(cam.position.x, 0, cam.position.z);
    for (const c of cars) { const d = Math.abs(c.g.position.z - cam.position.z), near = d < 32; c.g.visible = d < 125; if (c.fine[0]?.visible !== near) for (const o of c.fine) o.visible = near; } riders.forEach((q) => { q.root.visible = Math.abs(q.root.parent!.parent!.position.z - cam.position.z) < 42; });
    if (cam.fov !== fov) cam.fov = fov; cam.updateProjectionMatrix(); settle(g, t, Math.min(1, dt * 10), false, now); r.render(scene, cam);
  }
  function tick(now: number) {
    if (done) return; raf = requestAnimationFrame(tick); if (t0 < 0) t0 = now; const t = (now - t0) / 1000, dt = Math.min(0.05, Math.max(0, t - lastT));
    // a phone that cannot keep up draws fewer pixels rather than dropping frames (a screen held to 30 a second, as in low-power mode, is not that)
    if (t - lastT > 0.038) slow++; if (++seen >= 40) { if (slow > 18 && dpr > 0.8) { dpr = Math.max(0.8, dpr - 0.3); r.setPixelRatio(dpr); W = 0; if (dpr < 1.05) sun.shadow.mapSize.set(1024, 1024); } slow = seen = 0; }
    lastT = t; if (t >= T3) { done = true; cue('end'); return; } draw(t, dt, now);
  }
  if (hold === undefined) raf = requestAnimationFrame(tick); else for (let t = Math.max(0, hold - (hold < T1 ? hold : 0.8)); t <= hold + 1e-6; t += 1 / 30) { lastT = t; draw(t, 1 / 30, 1e6 + t * 1000); }
  if (hold !== undefined) canvas.dataset.load = `${r.info.render.calls} draws, ${r.info.render.triangles} triangles`;
  return {
    at: () => prog,
    stop() { done = true; cancelAnimationFrame(raf); for (const q of [g, ...peds, ...riders]) { q.root.removeFromParent(); dispose(q.root); } own.forEach((x) => x.dispose()); r.dispose(); },
  };
}
