/**
 * The twin in 3D: a sculpted, lifelike woman on a turntable. The figure is "Sports_Female_02" from the Microsoft Rocketbox
 * avatar library (MIT licence, see model/LICENSE.txt). Her skin tone and the colours of her clothes are repainted on her
 * own textures from the answers; sleeves, a tunic and a hijab are added for the outfits that need them.
 * Loaded only when the page needs it.
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ExtrudeGeometry, Matrix4, Shape, MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, Raycaster, CylinderGeometry, Float32BufferAttribute, DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry, OctahedronGeometry,
  Mesh, MeshStandardMaterial, Texture, PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Quaternion, Scene, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector2, Vector3, WebGLRenderer, type Bone, type Material, type Object3D, type SkinnedMesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as copy } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Pose, Who } from './figure';

export interface Actor extends Who { pose?: Pose; dim?: boolean }

const SKIN: Record<string, string> = { s1: '#EBC7A8', s2: '#DDAE84', s3: '#C48E60', s4: '#A46F45', s5: '#7C5030', s6: '#523320' };
/** What she wears for each "colours you actually wear" answer: [top, bottom]. */
const TINT: Record<string, [string, string]> = {
  neutrals: ['#D9D4CA', '#2A2A30'], pastels: ['#E9BFCB', '#8FA3BF'], bold: ['#D9245F', '#2B38B8'],
  earthy: ['#A5683C', '#47522F'], prints: ['print', '#2A2A30'], mix: ['#E0A21A', '#0F7F7A'],
};
const PLAIN: [string, string] = ['#EDEAE3', '#2A2A30'], MOTHER: [string, string] = ['#0F6E66', '#C9B48E'];
const HEIGHT = 1.72, SIZE = 1024;
/** How far down the arm the sleeve goes, whether the neckline is closed, and whether a long tunic hangs over the trousers. */
const CUT: Record<Who['look'], { sleeve: number; neck: boolean; tunic: number }> = {
  studio: { sleeve: 0, neck: false, tunic: 0 }, athleisure: { sleeve: 0.34, neck: false, tunic: 0 }, classic: { sleeve: 0.56, neck: true, tunic: 0 },
  covered: { sleeve: 1, neck: true, tunic: 0.56 }, mother: { sleeve: 0.56, neck: true, tunic: 0.5 }, man: { sleeve: 0.34, neck: true, tunic: 0 },
};

// ---------------- the model and its pictures, fetched once ----------------
type RGB = [number, number, number];
interface Kit {
  scene: Group; scale: number; lift: number; head: Vector3;
  body: ImageData; face: ImageData; baseBody: RGB; baseFace: RGB;
  hair: Texture; strands: Texture; lashes: Texture;
  bare: Map<BufferGeometry, BufferGeometry>;
  arms: Record<'L' | 'R', Reach>;
  rest: Map<string, Quaternion>; side: Record<'L' | 'R', number>; hang: Record<'L' | 'R', number>;
}
/** One arm as the model was made, and the hand closed round a bar in front of her: what reaching for the trolley needs. */
interface Reach {
  S: Vector3; L1: number; L2: number; up: Vector3; fore: Vector3; lat: Vector3; out: number;
  qU: Quaternion; qF: Quaternion; qC: Quaternion; wH: Quaternion; lH: Quaternion;
  fingers: { name: string; local: Quaternion; grip: Quaternion }[];
}
let kit: Kit | null = null, loading: Promise<void> | null = null;
const file = (name: string) => new URL(`./model/${name}`, import.meta.url).href;
const picture = (name: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(name)); i.src = file(name); });
function sheet() { const c = document.createElement('canvas'); c.width = c.height = SIZE; return c; }
function pixels(i: HTMLImageElement) { const x = sheet().getContext('2d', { willReadFrequently: true })!; x.drawImage(i, 0, 0, SIZE, SIZE); return x.getImageData(0, 0, SIZE, SIZE); }
function texture(c: HTMLCanvasElement | HTMLImageElement, colour = true): Texture { const t = new Texture(c); t.needsUpdate = true; if (colour) t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t; }
function average(d: ImageData, x0: number, y0: number, x1: number, y1: number): RGB {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const i = (y * SIZE + x) * 4; r += d.data[i]; g += d.data[i + 1]; b += d.data[i + 2]; n++; }
  return [r / n, g / n, b / n];
}
const ARMS = ['Bip01_L_UpperArm', 'Bip01_L_Forearm', 'Bip01_R_UpperArm', 'Bip01_R_Forearm', 'Bip01_L_Thigh', 'Bip01_L_Calf', 'Bip01_R_Thigh', 'Bip01_R_Calf', 'Bip01_Head'];

/** Fetch the figure. Everything else in this file needs it. */
export function ready(): Promise<void> {
  return (loading ??= (async () => {
    const [gltf, body, face, hairC, hairA] = await Promise.all([new GLTFLoader().loadAsync(file('she.glb')), picture('body.jpg'), picture('head.jpg'), picture('hair.jpg'), picture('hair-a.jpg')]);
    const scene = gltf.scene as Group; scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(scene), scale = HEIGHT / (box.max.y - box.min.y), lift = -box.min.y * scale;
    const bone = (n: string) => scene.getObjectByName(n) as Bone, rest = new Map<string, Quaternion>(), at = (n: string) => bone(n).getWorldPosition(new Vector3());
    for (const n of ARMS) { rest.set(n, bone(n).getWorldQuaternion(new Quaternion())); rest.set(`${n}^`, bone(n).parent!.getWorldQuaternion(new Quaternion())); }
    const side = { L: Math.sign(at('Bip01_L_UpperArm').x) || 1, R: Math.sign(at('Bip01_R_UpperArm').x) || -1 };
    const slope = (s: 'L' | 'R') => { const d = at(`Bip01_${s}_Forearm`).sub(at(`Bip01_${s}_UpperArm`)); return Math.atan2(d.x, -d.y); };
    // the strands of hair and the lashes share one picture: keep a copy with only the lashes, for under a hijab
    const a = pixels(hairA), only = sheet(), ox = only.getContext('2d')!; ox.fillStyle = '#000'; ox.fillRect(0, 0, SIZE, SIZE); ox.drawImage(hairA, 0, 880, 260, 144, 0, 880, 260, 144);
    const all = sheet(); all.getContext('2d')!.putImageData(a, 0, 0);
    const bd = pixels(body), fd = pixels(face);
    // her own hair is a ponytail. For the other styles, a copy of her shape with the tail tucked away inside the head.
    const bare = new Map<BufferGeometry, BufferGeometry>(), tuck = at('Bip01_Head');
    scene.traverse((n) => {
      const m = n as SkinnedMesh; if (!m.isSkinnedMesh) return;
      if ((m.material as Material).name !== 'head') return;
      const g = m.geometry.clone(), p = g.attributes.position, uv = g.attributes.uv, tail: number[] = [], inv = m.matrixWorld.clone().invert(), to = tuck.clone().add(new Vector3(0, 6, 2)).applyMatrix4(inv);
      for (let v = 0; v < p.count; v++) {
        const u = uv.getX(v), w = uv.getY(v); if (u < 0.39 || w > 0.365) continue;
        const i = (Math.min(SIZE - 1, Math.round((1 - w) * SIZE)) * SIZE + Math.min(SIZE - 1, Math.round(u * SIZE))) * 4; if (fd.data[i] + fd.data[i + 1] + fd.data[i + 2] < 230) tail.push(v);
      }
      tail.forEach((v) => p.setXYZ(v, to.x, to.y, to.z)); bare.set(m.geometry, g);
    });
    // each hand, turned palm-down with the fingers closed round a bar that runs across in front of her
    const arms = {} as Record<'L' | 'R', Reach>, CURL = [0.95, 1.95, 2.7];
    for (const sd of ['L', 'R'] as const) {
      const nm = (x: string) => `Bip01_${sd}_${x}`, wq = (x: string) => bone(nm(x)).getWorldQuaternion(new Quaternion());
      const pU = at(nm('UpperArm')), pF = at(nm('Forearm')), pH = at(nm('Hand')), out = Math.sign(pU.x) || 1;
      const f = at(nm('Finger2')).sub(pH).normalize(), lat = at(nm('Finger4')).sub(at(nm('Finger1'))); lat.addScaledVector(f, -lat.dot(f)).normalize();
      const basis = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(lat, new Vector3().crossVectors(f, lat), f));
      const f2 = new Vector3(0, -0.28, 0.96).normalize(), s2 = new Vector3(out, 0, 0);
      const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(s2, new Vector3().crossVectors(f2, s2), f2)).multiply(basis.invert());
      const wH = turn.clone().multiply(wq('Hand')), world = new Map<string, Quaternion>([[nm('Hand'), wH]]);
      const found: { name: string; depth: number; parent: string; local: Quaternion; rest: Quaternion }[] = [];
      scene.traverse((b) => { const m = /_([LR])_Finger([1-4])(\d?)$/.exec(b.name); if (m && m[1] === sd) found.push({ name: b.name, depth: m[3] ? +m[3] : 0, parent: b.parent!.name, local: b.quaternion.clone(), rest: b.getWorldQuaternion(new Quaternion()) }); });
      found.sort((a, b) => a.depth - b.depth);
      const fingers = found.map((x) => { const w = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), CURL[x.depth] ?? 2.7).multiply(turn).multiply(x.rest); world.set(x.name, w); return { name: x.name, local: x.local, grip: world.get(x.parent)!.clone().invert().multiply(w) }; });
      arms[sd] = {
        S: pU.clone().multiplyScalar(scale).add(new Vector3(0, lift, 0)), L1: pU.distanceTo(pF) * scale, L2: pF.distanceTo(pH) * scale,
        up: pF.clone().sub(pU).normalize(), fore: pH.clone().sub(pF).normalize(), lat, out,
        qU: wq('UpperArm'), qF: wq('Forearm'), qC: bone(nm('UpperArm')).parent!.getWorldQuaternion(new Quaternion()), wH, lH: bone(nm('Hand')).quaternion.clone(), fingers,
      };
    }
    kit = {
      arms,
      scene, scale, lift: -box.min.y * scale, head: at('Bip01_Head').multiplyScalar(scale).add(new Vector3(0, -box.min.y * scale, 0)),
      body: bd, face: fd, baseBody: average(bd, 150, 350, 300, 450), baseFace: average(fd, 440, 340, 600, 420),
      bare, hair: texture(hairC), strands: texture(all, false), lashes: texture(only, false), rest, side, hang: { L: slope('L'), R: slope('R') },
    };
  })());
}

// ---------------- repainting her textures ----------------
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const PRINT: RGB[] = [rgb('#E0A21A'), rgb('#D9245F'), rgb('#0F7F7A')];
const painted = new Map<string, Texture>();
function keep(key: string, make: () => HTMLCanvasElement): Texture {
  const had = painted.get(key); if (had) { painted.delete(key); painted.set(key, had); return had; }
  const t = texture(make()); painted.set(key, t);
  if (painted.size > 28) { const [old, gone] = painted.entries().next().value as [string, Texture]; painted.delete(old); gone.dispose(); }
  return t;
}
/** Her body: skin in the tone picked, the top and trousers in the colours picked, sleeves painted down the arm. */
function bodySheet(skin: string, top: string, bottom: string, sleeve: number, neck: boolean): HTMLCanvasElement {
  const k = kit!, src = k.body.data, out = new ImageData(new Uint8ClampedArray(src), SIZE, SIZE), o = out.data;
  const tone = rgb(skin), ratio = tone.map((v, i) => v / k.baseBody[i]), baseLum = (k.baseBody[0] + k.baseBody[1] + k.baseBody[2]) / 765;
  const print = top === 'print', tc = print ? PRINT[0] : rgb(top), bc = rgb(bottom);
  const leftCut = 432 - sleeve * 424, rightCut = 592 + sleeve * 424;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, r = src[i], g = src[i + 1], b = src[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = (r + g + b) / 765, sat = mx ? (mx - mn) / mx : 0;
    const cloth = print ? PRINT[((x + y) >> 5) % 3] : tc;
    if (sat > 0.2 && r > g && g > b * 0.9 && lum > 0.2 && !(y > 860)) {
      // skin: an arm, the chest above the top, or a hand
      const arm = y > 232 && y < 566, covered = arm && ((x < 432 && x > leftCut) || (x > 592 && x < rightCut) || (neck && x >= 432 && x <= 592));
      if (covered) { const f = Math.min(1.15, Math.max(0.55, lum / baseLum)) * 0.92; o[i] = cloth[0] * f; o[i + 1] = cloth[1] * f; o[i + 2] = cloth[2] * f; }
      else { o[i] = r * ratio[0]; o[i + 1] = g * ratio[1]; o[i + 2] = b * ratio[2]; }
    } else if (sat < 0.2 && lum > 0.22 && x > 335 && x < 695 && y < 835) {
      const f = Math.min(1.15, Math.max(0.5, lum / 0.6)) * 0.92; o[i] = cloth[0] * f; o[i + 1] = cloth[1] * f; o[i + 2] = cloth[2] * f;
    } else if (lum < 0.27 && y > 520 && y < 1000 && (x < 340 || x > 690)) {
      const f = Math.min(1.2, Math.max(0.5, lum / 0.085)); o[i] = bc[0] * f; o[i + 1] = bc[1] * f; o[i + 2] = bc[2] * f;
    }
  }
  const c = sheet(); c.getContext('2d')!.putImageData(out, 0, 0); return c;
}
/** Her face and neck in the tone picked. Hair, eyes and lips keep their own colour. */
function faceSheet(skin: string): HTMLCanvasElement {
  const k = kit!, src = k.face.data, out = new ImageData(new Uint8ClampedArray(src), SIZE, SIZE), o = out.data, ratio = rgb(skin).map((v, i) => v / k.baseFace[i]);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (x < 372 && y > 636) continue; // the eye and mouth
    const i = (y * SIZE + x) * 4, r = src[i], g = src[i + 1], b = src[i + 2], lum = (r + g + b) / 765;
    if (!(r > g && g >= b) || lum < 0.26) continue;
    const w = Math.min(1, (lum - 0.26) / 0.16);
    o[i] = r * (1 + (ratio[0] - 1) * w); o[i + 1] = g * (1 + (ratio[1] - 1) * w); o[i + 2] = b * (1 + (ratio[2] - 1) * w);
  }
  const c = sheet(); c.getContext('2d')!.putImageData(out, 0, 0); return c;
}

// ---------------- one figure ----------------
function put<T extends Object3D>(o: T, x = 0, y = 0, z = 0): T { o.position.set(x, y, z); return o; }
function part(g: BufferGeometry, m: Material, x = 0, y = 0, z = 0) { const o = put(new Mesh(g, m), x, y, z); o.castShadow = true; o.userData.own = true; return o; }
interface Rig { root: Group; spin: Group; chest: Group; bones: Record<string, Bone>; pose: Pose; a: number[]; go: number; walk: number; gs: Record<'L' | 'R', number>; hold: number; stride: number; waveUntil: number; look: number; nod: number; glance: number; yaw: number; yawNow: number; push: number; vel: number; spun: number; hopAt: number; x: number; z: number }

const HAIR = '#15110F';
/** The cloth round her head and shoulders. */
function hijab(colour: string): Group {
  const g = put(new Group(), 0, 1.612, -0.05), f = new MeshStandardMaterial({ color: colour, roughness: 0.92, side: DoubleSide });
  const wrap = part(new SphereGeometry(0.1, 40, 28, Math.PI * 0.5 + 0.5, Math.PI * 2 - 1.0, 0, Math.PI), f); wrap.scale.set(0.98, 1.3, 1.24);
  const top = part(new SphereGeometry(0.1005, 36, 16, 0, Math.PI * 2, 0, 0.95), f); top.scale.set(0.98, 1.3, 1.24); top.rotation.x = -0.3;
  const chin = part(new SphereGeometry(0.092, 30, 14, 0, Math.PI * 2, 2.15, 1.0), f, 0, -0.02, 0.02); chin.scale.set(0.98, 1.2, 1.16);
  const drape = part(new LatheGeometry([new Vector2(0.066, 0.0), new Vector2(0.09, -0.05), new Vector2(0.15, -0.12), new Vector2(0.196, -0.19), new Vector2(0.208, -0.26), new Vector2(0.204, -0.33)], 40), f, 0, -0.085, 0.012); drape.scale.z = 0.82;
  g.add(wrap, top, chin, drape); return g;
}
/** A long top that hangs from under the bust to the thigh or knee. */
function tunic(colour: string, to: number): Mesh {
  const m = new MeshStandardMaterial({ color: colour, roughness: 0.9, side: DoubleSide }), at: [number, number][] = [[1.25, 0.136], [1.14, 0.132], [1.02, 0.158], [0.93, 0.184], [0.75, 0.2], [0.4, 0.228]];
  const wide = (y: number) => { for (let i = 1; i < at.length; i++) if (y >= at[i][0]) { const [y0, r0] = at[i - 1], [y1, r1] = at[i]; return r0 + ((r1 - r0) * (y0 - y)) / (y0 - y1); } return at[at.length - 1][1]; };
  const pts: Vector2[] = []; for (let y = to; y <= 1.251; y += 0.03) pts.push(new Vector2(wide(y), y));
  const t = part(new LatheGeometry(pts, 44), m, 0, 0, -0.022); t.scale.set(1, 1, 0.76); return t;
}
/** Hair she does not have of her own: a bun, a low knot, a braid over the shoulder, or worn down. */
function extra(kind: Who['hair']): Group | null {
  const g = new Group(), m = new MeshStandardMaterial({ color: HAIR, roughness: 0.42 });
  const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const o = part(new SphereGeometry(r, 24, 18), m, x, y, z); o.scale.set(sx, sy, sz); g.add(o); };
  if (kind === 'bun') blob(0.05, 0, 1.69, -0.135);
  else if (kind === 'low') blob(0.045, 0, 1.565, -0.15, 1.05, 0.95, 0.9);
  else if (kind === 'braid') for (let i = 0; i < 9; i++) { const f = i / 8; blob(0.027 - f * 0.009, 0.004 * (i % 2 ? 1 : -1), 1.57 - f * 0.3, -0.15 - Math.sin(f * 2.4) * 0.03, 1, 1.25, 0.9); }
  else if (kind === 'open') { blob(0.1, 0, 1.47, -0.115, 1.0, 1.75, 0.5); for (const s of [-1, 1]) blob(0.045, s * 0.082, 1.5, -0.05, 0.6, 2.6, 0.8); }
  else if (kind === 'bob') { blob(0.098, 0, 1.585, -0.07, 1.0, 0.95, 0.8); }
  else return null;
  return g;
}

function build(w: Who): Rig {
  const k = kit!, cut = CUT[w.look] ?? CUT.athleisure, [top, bottom] = w.look === 'mother' ? MOTHER : TINT[w.tint ?? ''] ?? PLAIN;
  const skin = SKIN[w.skin ?? ''] ?? SKIN.s3, veiled = w.hair === 'hijab', plain = top === 'print' ? '#D9245F' : top;
  const own = w.hair === 'ponytail' || w.hair === 'braid';
  const root = new Group(), spin = new Group(), chest = new Group(), she = copy(k.scene) as Group; root.add(spin); spin.add(chest); chest.add(she);
  she.scale.setScalar(k.scale); she.position.y = k.lift;
  const mats: Record<string, Material> = {
    body: new MeshStandardMaterial({ map: keep(`b|${skin}|${top}|${bottom}|${cut.sleeve}|${cut.neck}`, () => bodySheet(skin, top, bottom, cut.sleeve, cut.neck)), roughness: 0.78 }),
    head: new MeshStandardMaterial({ map: keep(`f|${skin}`, () => faceSheet(skin)), roughness: 0.62 }),
    opacity: new MeshStandardMaterial({ map: k.hair, alphaMap: own ? k.strands : k.lashes, alphaTest: 0.3, side: DoubleSide, roughness: 0.6 }),
  };
  const bones: Record<string, Bone> = {};
  she.traverse((n) => {
    const m = n as SkinnedMesh;
    if (m.isSkinnedMesh) { m.material = Array.isArray(m.material) ? m.material.map((x) => mats[x.name] ?? mats.body) : mats[(m.material as Material).name] ?? mats.body; m.castShadow = true; m.frustumCulled = false; if (!own) m.geometry = k.bare.get(m.geometry) ?? m.geometry; }
    if (ARMS.includes(n.name) || /_(Hand|Finger\d+)$/.test(n.name)) bones[n.name] = n as Bone;
  });
  if (veiled) chest.add(hijab(plain)); else { const e = extra(w.hair); if (e) chest.add(e); }
  if (cut.tunic) chest.add(tunic(plain, cut.tunic));
  return { root, spin, chest, bones, pose: 'idle', a: [...POSE.idle], go: 0, walk: 0, gs: { L: 0, R: 0 }, hold: 0, stride: 0, waveUntil: -1e9, look: 0, nod: 0, glance: -1e9, yaw: 0, yawNow: 0, push: 0, vel: 0, spun: 0, hopAt: -1e9, x: 0, z: 0 };
}
/** Where the arms should be, as angles from hanging straight down: [left shoulder, right shoulder, left elbow, right elbow]. */
const POSE: Record<Pose, number[]> = { idle: [-0.17, 0.17, -0.08, 0.08], wave: [-2.5, 0.17, -0.6, 0.08], cheer: [-2.55, 2.55, -0.32, 0.32] };
const Z = new Vector3(0, 0, 1), qa = new Quaternion(), qb = new Quaternion(), qw = new Quaternion();
/** Turn one arm in the plane she faces: shoulder first, then the elbow on top of it. */
const X = new Vector3(1, 0, 0), qx = new Quaternion(), STEP = 3.9;
/** Turn one arm out to the side in the plane she faces: shoulder first, then the elbow on top of it. */
function arm(r: Rig, s: 'L' | 'R', shoulder: number, elbow: number) {
  const k = kit!, U = r.bones[`Bip01_${s}_UpperArm`], F = r.bones[`Bip01_${s}_Forearm`]; if (!U || !F) return;
  const by = shoulder - k.hang[s];
  qw.copy(qa.setFromAxisAngle(Z, by)).multiply(k.rest.get(U.name)!);
  U.quaternion.copy(qb.copy(k.rest.get(`${U.name}^`)!).invert()).multiply(qw);
  F.quaternion.copy(qw.invert()).multiply(qa.setFromAxisAngle(Z, by + elbow)).multiply(k.rest.get(F.name)!);
}
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3();
const qU = new Quaternion(), qF = new Quaternion(), qd = new Quaternion(), qi = new Quaternion(), HOLD = new Vector3(0, 1.03, 0.3);
/**
 * One hand takes hold of the trolley's handle (H, its middle, in her own space): the shoulder and elbow are worked out so the
 * wrist lands just behind and above the bar, the hand turns palm-down and the fingers close round it. g: 0 not at all, 1 fully.
 */
function grasp(r: Rig, s: 'L' | 'R', g: number, H: Vector3) {
  const A = kit!.arms[s], U = r.bones[`Bip01_${s}_UpperArm`], F = r.bones[`Bip01_${s}_Forearm`], Hd = r.bones[`Bip01_${s}_Hand`]; if (!U || !F || !Hd) return;
  if (g < 0.002) { Hd.quaternion.copy(A.lH); for (const x of A.fingers) r.bones[x.name]?.quaternion.copy(x.local); return; }
  const dir = v2.copy(v1.set(A.out * 0.118, H.y + 0.046, H.z - 0.082)).sub(A.S); let d = dir.length(); dir.divideScalar(d); d = Math.min(d, (A.L1 + A.L2) * 0.995);
  const a = (A.L1 * A.L1 - A.L2 * A.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A.L1 * A.L1 - a * a));
  const pole = v3.set(A.out * 0.5, -1, -0.3); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  const up = v4.copy(dir).multiplyScalar(a).addScaledVector(pole, h), fore = v5.copy(dir).multiplyScalar(d).sub(up).normalize(); up.normalize();
  qU.setFromUnitVectors(A.up, up).multiply(A.qU); qd.setFromUnitVectors(A.fore, fore);
  // the forearm takes part of the turn of the wrist, so the wrist does not pinch
  const cur = v6.copy(A.lat).applyQuaternion(qd); cur.addScaledVector(fore, -cur.dot(fore)).normalize();
  const want = v3.set(A.out, 0, 0); want.addScaledVector(fore, -want.dot(fore)).normalize();
  const twist = Math.atan2(fore.dot(v1.crossVectors(cur, want)), cur.dot(want));
  qF.setFromAxisAngle(fore, twist * 0.55).multiply(qd).multiply(A.qF);
  U.quaternion.slerp(qi.copy(A.qC).invert().multiply(qU), g);
  F.quaternion.slerp(qi.copy(qU).invert().multiply(qF), g);
  Hd.quaternion.copy(A.lH).slerp(qi.copy(qF).invert().multiply(A.wH), g);
  for (const x of A.fingers) { const b = r.bones[x.name]; if (b) b.quaternion.copy(x.local).slerp(x.grip, g); }
}
/** One leg of a walk: the thigh swings, the knee bends as the foot comes through. */
function leg(r: Rig, s: 'L' | 'R', phase: number, w: number) {
  const k = kit!, T = r.bones[`Bip01_${s}_Thigh`], C = r.bones[`Bip01_${s}_Calf`]; if (!T || !C) return;
  const swing = Math.sin(phase) * 0.38 * w, knee = (0.05 + 0.62 * Math.max(0, Math.cos(phase))) * w;
  qw.copy(qx.setFromAxisAngle(X, -swing)).multiply(k.rest.get(T.name)!);
  T.quaternion.copy(qb.copy(k.rest.get(`${T.name}^`)!).invert()).multiply(qw);
  C.quaternion.copy(qw.invert()).multiply(qx.setFromAxisAngle(X, knee - swing)).multiply(k.rest.get(C.name)!);
}
const Y = new Vector3(0, 1, 0);
function settle(r: Rig, t: number, f: number, frozen = false, now = 0, bar = HOLD) {
  const k = kit!, pose: Pose = now < r.waveUntil ? 'wave' : r.pose, to = POSE[pose]; for (let i = 0; i < 4; i++) r.a[i] += (to[i] - r.a[i]) * f;
  r.walk += (r.go - r.walk) * f * 0.45;
  // "left" here is the left of the picture, whichever of her arms that is. She can wave with it and keep the other hand on the trolley.
  const left: 'L' | 'R' = k.side.L < 0 ? 'L' : 'R', right: 'L' | 'R' = left === 'L' ? 'R' : 'L', on = r.hold && pose !== 'cheer' ? 1 : 0;
  r.gs[left] += ((pose === 'wave' ? 0 : on) - r.gs[left]) * f * 0.6; r.gs[right] += (on - r.gs[right]) * f * 0.6;
  arm(r, left, r.a[0], r.a[2] + (pose === 'wave' ? Math.sin(t * 7) * 0.22 : 0)); arm(r, right, r.a[1], r.a[3]);
  grasp(r, left, r.gs[left], bar); grasp(r, right, r.gs[right], bar);
  const w = frozen ? 0 : r.walk; leg(r, 'L', r.stride, w); leg(r, 'R', r.stride + Math.PI, w);
  // her head: she looks about as she walks, and at the shelf and then the trolley when something is picked
  const H = r.bones.Bip01_Head; if (!H) return;
  const since = (now - r.glance) / 1000, picking = since < 1.1, wantLook = !r.hold || frozen ? 0 : picking ? (since < 0.45 ? 0.7 : 0.05) : -0.3 + Math.sin(t * 0.55) * 0.22, wantNod = picking && since >= 0.45 ? 0.3 : 0;
  r.look += (wantLook - r.look) * Math.min(1, f * 0.7); r.nod += (wantNod - r.nod) * Math.min(1, f * 0.7);
  qw.copy(qa.setFromAxisAngle(Y, r.look)).multiply(qx.setFromAxisAngle(X, r.nod)).multiply(k.rest.get(H.name)!);
  H.quaternion.copy(qb.copy(k.rest.get(`${H.name}^`)!).invert()).multiply(qw);
}
function fade(o: Object3D, opacity: number) { o.traverse((n) => { const m = (n as Mesh).material as MeshStandardMaterial | MeshStandardMaterial[] | undefined; for (const x of m ? (Array.isArray(m) ? m : [m]) : []) { x.transparent = true; x.opacity = opacity; } }); }
/** Free what belongs to this one figure. Her shape and her painted textures are shared, so they stay. */
function dispose(o: Object3D) { o.traverse((n) => { const m = n as Mesh; if (m.userData.own) m.geometry?.dispose(); const mat = m.material as Material | Material[] | undefined; for (const x of mat ? (Array.isArray(mat) ? mat : [mat]) : []) x.dispose(); }); }

function studio(r: WebGLRenderer, s: Scene, shadows: boolean) {
  r.outputColorSpace = SRGBColorSpace; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const pm = new PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.5; pm.dispose();
  const key = put(new DirectionalLight(0xffffff, 2.4), 1.6, 3.6, 2.8); key.target.position.set(0, 0.9, 0); s.add(key, key.target);
  if (shadows) { r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap; key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0006; const c = key.shadow.camera; c.left = -1.8; c.right = 1.8; c.top = 2.4; c.bottom = -0.4; c.near = 0.5; c.far = 9; }
  s.add(put(new DirectionalLight(0xffa3d4, 1.9), -2.4, 2.4, -3), put(new DirectionalLight(0x86b6ff, 0.9), 3, 1.6, -2), new HemisphereLight(0xffffff, 0x241a2e, 0.55));
}
// ---------------- her shopping trolley ----------------
const UP = new Vector3(0, 1, 0);
function rod(a: [number, number, number], b: [number, number, number], rad = 0.005): BufferGeometry {
  const A = new Vector3(...a), d = new Vector3(...b).sub(A), len = d.length(), g = new CylinderGeometry(rad, rad, len, 8);
  g.translate(0, len / 2, 0); g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate(A.x, A.y, A.z); return g;
}
/** A wire trolley: chrome basket, a pink handle, four wheels. What she picks lands in `bag`. */
function trolley(): { cart: Group; bag: Group; handle: MeshStandardMaterial } {
  const cart = new Group(), bag = new Group(), T = 0.8, B = 0.5, tw = 0.16, tl = 0.25, bw = 0.125, bl = 0.19, wire: BufferGeometry[] = [];
  const top: [number, number, number][] = [[-tw, T, -tl], [tw, T, -tl], [tw, T, tl], [-tw, T, tl]], bot: [number, number, number][] = [[-bw, B, -bl], [bw, B, -bl], [bw, B, bl * 0.9], [-bw, B, bl * 0.9]];
  const mix = (a: [number, number, number], b: [number, number, number], f: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4; wire.push(rod(top[i], top[j], 0.008), rod(bot[i], bot[j], 0.006), rod(top[i], bot[i], 0.006), rod(mix(top[i], bot[i], 0.5), mix(top[j], bot[j], 0.5), 0.0035));
    const n = i % 2 ? 6 : 4; for (let k = 1; k < n; k++) wire.push(rod(mix(top[i], top[j], k / n), mix(bot[i], bot[j], k / n), 0.0035));
  }
  for (let k = 1; k < 4; k++) wire.push(rod(mix(bot[0], bot[1], k / 4), mix(bot[3], bot[2], k / 4), 0.0035));
  // the frame underneath and the uprights to the handle
  const base: [number, number, number][] = [[-0.13, 0.1, -0.22], [0.13, 0.1, -0.22], [0.11, 0.1, 0.2], [-0.11, 0.1, 0.2]];
  for (let i = 0; i < 4; i++) wire.push(rod(base[i], base[(i + 1) % 4], 0.008));
  for (const sx of [-1, 1]) wire.push(rod([sx * 0.13, 0.1, -0.22], [sx * bw, B, -bl], 0.008), rod([sx * tw, T, -tl], [sx * tw, 0.97, -tl - 0.07], 0.008), rod([sx * 0.11, 0.1, 0.2], [sx * bw, B, bl * 0.9], 0.006));
  const chrome = new MeshStandardMaterial({ color: '#C4C5CB', metalness: 1, roughness: 0.26 }), frame = new Mesh(mergeGeometries(wire), chrome); frame.castShadow = true;
  const handle = new MeshStandardMaterial({ color: '#F2A6BC', emissive: '#F2A6BC', emissiveIntensity: 0.35, roughness: 0.5 });
  const grip = new Mesh(rod([-tw - 0.01, 0.97, -tl - 0.07], [tw + 0.01, 0.97, -tl - 0.07], 0.013), handle); grip.castShadow = true;
  const tyre = new MeshStandardMaterial({ color: '#18181B', roughness: 0.6 }), wheels = base.map(([x, , z]) => { const w = new Mesh(new CylinderGeometry(0.042, 0.042, 0.022, 20), tyre); w.rotation.z = Math.PI / 2; w.position.set(x, 0.042, z); w.castShadow = true; return w; });
  cart.add(frame, grip, ...wheels, bag); return { cart, bag, handle };
}
/** What lands in the trolley: a carrier bag, a shoe box, a bottle, a folded top. */
let goods: BufferGeometry[] | null = null;
function products(): BufferGeometry[] {
  if (goods) return goods;
  const loop = new TorusGeometry(0.02, 0.0035, 6, 14, Math.PI); loop.translate(0, 0.044, 0);
  const cap = new CylinderGeometry(0.012, 0.012, 0.022, 14); cap.translate(0, 0.053, 0);
  return (goods = [mergeGeometries([new BoxGeometry(0.076, 0.088, 0.04), loop]), new BoxGeometry(0.1, 0.046, 0.07), mergeGeometries([new CylinderGeometry(0.023, 0.023, 0.086, 14), cap]), new BoxGeometry(0.09, 0.03, 0.08)]);
}
function dot(): Texture { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d')!, g = x.createRadialGradient(24, 24, 0, 24, 24, 24); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 48, 48); return new CanvasTexture(c); }
/** Little lights that fly out when something lands, and when you touch things. */
function sparks(n = 132) {
  const pos = new Float32Array(n * 3).fill(-99), vel = new Float32Array(n * 3), hue = new Float32Array(n * 3).fill(1), life = new Float32Array(n), geo = new BufferGeometry(), tones = VIVID.map((c) => new Color(c)); geo.setAttribute('position', new BufferAttribute(pos, 3)); geo.setAttribute('color', new BufferAttribute(hue, 3));
  const mat = new PointsMaterial({ vertexColors: true, size: 0.06, map: dot(), transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true });
  const points = new Points(geo, mat); points.frustumCulled = false; let next = 0, alive = 0;
  return {
    points, mat,
    burst(at: Vector3, many: number, power = 1) { for (let k = 0; k < many; k++) { const i = next++ % n, a = Math.random() * Math.PI * 2, up = 0.5 + Math.random() * 1.3, out = (0.25 + Math.random() * 0.7) * power; pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z; vel[i * 3] = Math.cos(a) * out; vel[i * 3 + 1] = up * power; vel[i * 3 + 2] = Math.sin(a) * out; life[i] = 0.4 + Math.random() * 0.6; const c = tones[(i + many) % 6]; hue[i * 3] = c.r; hue[i * 3 + 1] = c.g; hue[i * 3 + 2] = c.b; } geo.attributes.color.needsUpdate = true; alive = 1; },
    step(dt: number) { if (!alive) return false; alive = 0; for (let i = 0; i < n; i++) { if (life[i] <= 0) continue; life[i] -= dt; if (life[i] <= 0) { pos[i * 3 + 1] = -99; continue; } alive = 1; vel[i * 3 + 1] -= 2.6 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; } geo.attributes.position.needsUpdate = true; return true; },
  };
}
/** The way into the next part of the shop: a lit frame across the aisle and a tall banner with the part's name. */
function archway(glow: Material) {
  const g = new Group(), dark = new MeshStandardMaterial({ color: '#17171A', roughness: 0.5, metalness: 0.4 });
  const posts = mergeGeometries([new BoxGeometry(0.05, 2.2, 0.05).translate(-0.82, 1.1, 0), new BoxGeometry(0.05, 2.2, 0.05).translate(0.92, 1.1, 0), new BoxGeometry(1.79, 0.05, 0.05).translate(0.05, 2.2, 0)]);
  const lines = mergeGeometries([new BoxGeometry(0.012, 2.16, 0.012).translate(-0.82, 1.08, 0.032), new BoxGeometry(0.012, 2.16, 0.012).translate(0.92, 1.08, 0.032), new BoxGeometry(1.74, 0.012, 0.012).translate(0.05, 2.166, 0.032), new BoxGeometry(1.74, 0.006, 0.05).translate(0.05, 0.004, 0)]);
  const c = document.createElement('canvas'); c.width = 256; c.height = 896; const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
  const sign = new Mesh(new PlaneGeometry(0.4, 1.4), new MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false })); sign.position.set(0.62, 1.06, 0);
  g.add(new Mesh(posts, dark), new Mesh(lines, glow), sign); g.visible = false;
  const write = (word: string, colour: string) => {
    const x = c.getContext('2d')!; x.clearRect(0, 0, 256, 896); x.fillStyle = 'rgba(12,12,14,.9)'; x.beginPath(); x.roundRect(4, 4, 248, 888, 26); x.fill(); x.strokeStyle = colour; x.lineWidth = 5; x.stroke();
    x.save(); x.translate(128, 448); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = colour;
    let size = 150; do { x.font = `900 ${size}px "Archivo Variable", "Arial Black", Arial, sans-serif`; size -= 8; } while (x.measureText(word).width > 700 && size > 40);
    x.fillText(word, 0, 8); x.restore();
    x.fillStyle = '#F3F1EC'; x.font = '700 22px Archivo, Arial, sans-serif'; x.textAlign = 'center'; x.fillText('N E X T', 128, 52); tex.needsUpdate = true;
  };
  return { arch: g, sign, write };
}
/** The shop's colours: what is on the shelves, and the two-colour wall of each bay. */
const VIVID = ['#FF4F9A', '#8B5CFF', '#19C6B4', '#FFB020', '#2F7BFF', '#FF6B4A', '#F2A6BC', '#F4F2EE'];
const BAY: [string, string][] = [['#FF5FA2', '#FF9E6D'], ['#6D4CFF', '#D06BFF'], ['#0FA99B', '#7BE495'], ['#FF8A1F', '#FFD23F'], ['#2563FF', '#5FD4FF'], ['#FF3D77', '#A21CAF']];
const WORDS = ['NEW IN', 'MOVE', 'GLOW', 'RUN', 'FLEX', 'PLAY'];
/** Flat shapes of what hangs and stands in the shop, in metres. Clothes hang from y = 0; the shoe stands on it. */
const CUTS: Record<string, number[][]> = {
  tee: [[-0.07, 0], [-0.03, -0.035], [0.03, -0.035], [0.07, 0], [0.22, -0.07], [0.18, -0.17], [0.13, -0.13], [0.14, -0.44], [-0.14, -0.44], [-0.13, -0.13], [-0.18, -0.17], [-0.22, -0.07]],
  tank: [[-0.1, 0], [-0.065, 0], [-0.03, -0.07], [0.03, -0.07], [0.065, 0], [0.1, 0], [0.13, -0.16], [0.15, -0.42], [-0.15, -0.42], [-0.13, -0.16]],
  hoodie: [[-0.08, 0], [-0.03, -0.04], [0.03, -0.04], [0.08, 0], [0.2, -0.06], [0.27, -0.4], [0.2, -0.42], [0.15, -0.16], [0.15, -0.48], [-0.15, -0.48], [-0.15, -0.16], [-0.2, -0.42], [-0.27, -0.4], [-0.2, -0.06]],
  bra: [[-0.11, 0], [-0.075, 0], [-0.04, -0.09], [0.04, -0.09], [0.075, 0], [0.11, 0], [0.13, -0.12], [0.12, -0.24], [-0.12, -0.24], [-0.13, -0.12]],
  leggings: [[-0.13, 0], [0.13, 0], [0.14, -0.25], [0.11, -0.72], [0.04, -0.72], [0.012, -0.28], [-0.012, -0.28], [-0.04, -0.72], [-0.11, -0.72], [-0.14, -0.25]],
  shoe: [[-0.13, 0], [0.13, 0], [0.136, 0.03], [0.085, 0.052], [0.01, 0.076], [-0.02, 0.106], [-0.11, 0.112], [-0.136, 0.06]],
};
/** A flat shape given a little thickness, turned so its face looks into the aisle. */
function outline(pts: number[][], depth: number): BufferGeometry {
  const sh = new Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); sh.closePath();
  const g = new ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); return g;
}
/** Give a shape its colour (or two, bottom to top), ready to be joined with others into one mesh. */
function dye(g: BufferGeometry, a: Color, b?: Color): BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g, p = o.attributes.position, n = p.count, c = new Float32Array(n * 3); o.computeBoundingBox();
  const lo = o.boundingBox!.min.y, span = o.boundingBox!.max.y - lo || 1;
  for (let i = 0; i < n; i++) { const f = b ? (p.getY(i) - lo) / span : 0; c[i * 3] = a.r + ((b?.r ?? a.r) - a.r) * f; c[i * 3 + 1] = a.g + ((b?.g ?? a.g) - a.g) * f; c[i * 3 + 2] = a.b + ((b?.b ?? a.b) - a.b) * f; }
  o.setAttribute('color', new Float32BufferAttribute(c, 3)); return o;
}
/**
 * The shop she walks through. Along the far side, six bays drift past: a wall of trainers, rails of tops and leggings,
 * a dress form beside a table of folded tops. Each bay has its own two-colour wall, a neon word and a pool of light on the floor.
 */
function aisle(): { way: Group; seams: Mesh[]; units: Group[]; glow: MeshStandardMaterial; signs: MeshBasicMaterial[] } {
  const way = new Group(), matte = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), chrome = new MeshStandardMaterial({ color: '#D5D6DB', metalness: 1, roughness: 0.25 });
  const glow = new MeshStandardMaterial({ color: '#F2A6BC', emissive: '#F2A6BC', emissiveIntensity: 1.4, roughness: 0.4 });
  const floor = new Mesh(new BoxGeometry(3.6, 0.04, 9), new MeshStandardMaterial({ color: '#17171D', roughness: 0.2, metalness: 0.55 })); floor.position.set(0.35, -0.021, 0); floor.receiveShadow = true; way.add(floor);
  const seamG = new BoxGeometry(3.6, 0.004, 0.012), seamM = new MeshStandardMaterial({ color: '#32323A', roughness: 0.5 });
  const dash = new BoxGeometry(0.03, 0.004, 0.34); dash.translate(-0.98, 0.002, 0.45);
  const seams = Array.from({ length: 10 }, () => { const m = new Mesh(seamG, seamM); m.position.set(0.35, 0.002, 0); m.add(new Mesh(dash, glow)); way.add(m); return m; });
  const white = new Color('#F4F2EE'), ink = new Color('#15151A'), pool = dot(), signs: MeshBasicMaterial[] = [];
  const units = Array.from({ length: 6 }, (_, u) => {
    const g = new Group(), M: BufferGeometry[] = [], C: BufferGeometry[] = [], G: BufferGeometry[] = [], [lo, hi] = BAY[u];
    const col = (i: number) => new Color(VIVID[(u * 2 + i) % 6]);
    const add = (geo: BufferGeometry, x: number, y: number, z: number, a: Color, b?: Color) => { const o = dye(geo, a, b); o.translate(x, y, z); M.push(o); };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, a: Color, b?: Color) => add(new BoxGeometry(w, h, d), x, y, z, a, b);
    const metal = (geo: BufferGeometry, x: number, y: number, z: number) => { geo.translate(x, y, z); C.push(geo); };
    const led = (len: number, x: number, y: number, z: number) => G.push(new BoxGeometry(0.012, 0.012, len).translate(x, y, z));
    // the wall of the bay, the dark post between bays, the plaque its neon word sits on
    box(0.04, 2.7, 1.5, 0.3, 1.35, 0, new Color(lo), new Color(hi)); box(0.08, 2.7, 0.06, 0.26, 1.35, -0.75, ink); box(0.02, 0.3, 1.0, 0.272, 1.98, 0, ink); led(1.4, 0.27, 0.05, 0);
    if (u % 3 === 0) {
      // a wall of trainers, boxes stacked beneath
      [0.5, 0.86, 1.22, 1.58].forEach((y, b) => {
        box(0.24, 0.024, 1.3, 0.15, y, 0, white); led(1.26, 0.035, y - 0.02, 0);
        for (let i = 0; i < 3; i++) { const z = -0.44 + i * 0.44, k = b * 3 + i; box(0.088, 0.026, 0.28, 0.14, y + 0.025, z, white); add(outline(CUTS.shoe, 0.082), 0.14, y + 0.038, z, col(k), col(k + 1)); box(0.09, 0.014, 0.1, 0.14, y + 0.098, z - 0.02, white); }
      });
      for (let i = 0; i < 4; i++) for (let j = 0; j < (i % 2 ? 2 : 3); j++) { box(0.2, 0.1, 0.3, 0.14, 0.06 + j * 0.112, -0.5 + i * 0.34, col(i + j)); box(0.21, 0.022, 0.31, 0.14, 0.117 + j * 0.112, -0.5 + i * 0.34, white); }
    } else if (u % 3 === 1) {
      // two rails: tops above, leggings below
      for (const y of [1.72, 1.02]) { metal(new CylinderGeometry(0.012, 0.012, 1.34, 10).rotateX(Math.PI / 2), 0.1, y, 0); for (const z of [-0.66, 0.66]) metal(new BoxGeometry(0.2, 0.014, 0.014), 0.19, y, z); }
      const tops = ['tee', 'tank', 'hoodie', 'bra', 'tee', 'tank'];
      tops.forEach((kind, i) => { const z = -0.55 + i * 0.22, x = 0.1 - (i % 2) * 0.035; add(outline(CUTS[kind], 0.024), x, 1.69, z, col(i), kind === 'hoodie' ? col(i + 1) : undefined); metal(new CylinderGeometry(0.004, 0.004, 0.05, 6), x, 1.712, z); });
      for (let i = 0; i < 5; i++) { const z = -0.52 + i * 0.26, x = 0.1 - (i % 2) * 0.035; add(outline(CUTS.leggings, 0.024), x, 0.99, z, col(i + 3), i % 2 ? col(i + 4) : undefined); metal(new CylinderGeometry(0.004, 0.004, 0.05, 6), x, 1.012, z); }
    } else {
      // a dress form, a table of folded tops, bags on the shelf above
      const form = new LatheGeometry([[0, 0], [0.15, 0], [0.165, 0.08], [0.13, 0.26], [0.155, 0.44], [0.15, 0.54], [0.07, 0.62], [0.05, 0.68], [0, 0.68]].map(([x, y]) => new Vector2(x, y)), 20); form.scale(0.72, 1, 1);
      add(form, 0.06, 0.92, -0.45, col(1), col(0)); metal(new CylinderGeometry(0.012, 0.012, 0.92, 8), 0.06, 0.46, -0.45); metal(new CylinderGeometry(0.14, 0.14, 0.016, 24), 0.06, 0.008, -0.45); metal(new CylinderGeometry(0.035, 0.045, 0.03, 14), 0.06, 1.615, -0.45);
      box(0.42, 0.035, 0.84, 0.04, 0.74, 0.28, white); for (const x of [-0.14, 0.22]) for (const z of [-0.1, 0.66]) metal(new BoxGeometry(0.02, 0.72, 0.02), x, 0.36, z);
      for (let k = 0; k < 3; k++) for (let j = 0; j < 4 + ((u + k) % 3); j++) box(0.27, 0.034, 0.2, 0.04 + ((j * 7 + k) % 3 - 1) * 0.008, 0.775 + j * 0.036, 0.02 + k * 0.26, col(j + k * 2));
      box(0.22, 0.024, 0.84, 0.16, 1.36, 0.28, white); led(0.8, 0.045, 1.34, 0.28);
      for (let k = 0; k < 2; k++) { const z = 0.08 + k * 0.42; box(0.1, 0.25, 0.3, 0.15, 1.497, z, col(k + 4), col(k + 5)); add(new TorusGeometry(0.075, 0.008, 6, 16, Math.PI).rotateY(Math.PI / 2), 0.15, 1.62, z, white); }
    }
    g.add(new Mesh(mergeGeometries(M), matte), new Mesh(mergeGeometries(C.length ? C : [new BoxGeometry(0.001, 0.001, 0.001)]), chrome), new Mesh(mergeGeometries(G), glow));
    // the neon word, and the light it throws on the floor
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!; x.font = '900 82px "Archivo Variable", "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = hi; x.shadowBlur = 28; x.fillStyle = hi; x.fillText(WORDS[u], 256, 68); x.shadowBlur = 10; x.fillStyle = '#fff'; x.fillText(WORDS[u], 256, 68);
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
    const sm = new MeshBasicMaterial({ map: tex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), sign = new Mesh(new PlaneGeometry(0.92, 0.23), sm); sign.position.set(0.258, 1.98, 0); sign.rotation.y = -Math.PI / 2; signs.push(sm);
    const lit = new Mesh(new PlaneGeometry(1.7, 1.7), new MeshBasicMaterial({ map: pool, color: hi, transparent: true, opacity: 0.42, blending: AdditiveBlending, depthWrite: false, toneMapped: false })); lit.rotation.x = -Math.PI / 2; lit.position.set(-0.45, 0.005, 0);
    g.add(sign, lit); g.position.x = 1.18; way.add(g); return g;
  });
  return { way, seams, units, glow, signs };
}

/** Where the nth thing sits in the basket. */
function slot(i: number): [number, number, number, number] { const layer = Math.floor(i / 9), k = i % 9; return [(k % 3 - 1) * 0.088 + (layer % 2 ? 0.02 : 0), 0.545 + layer * 0.074, (Math.floor(k / 3) - 1) * 0.118 - 0.01, ((i * 37) % 9 - 4) * 0.05]; }

const FOV = 24, TAN = Math.tan((FOV * Math.PI) / 360);

// ---------------- the stage on the page ----------------
export interface Stage {
  set(people: Actor[], label: string): void; spin(i: number): void;
  /** Show the trolley with this many things in it, or put it away (null). */
  cart(n: number | null): void;
  /** One more thing lands in the trolley. */
  drop(colour: string): void;
  /** Where the trolley is on the screen, for things flying into it. */
  point(): { x: number; y: number } | null;
  /** A quick look at her from behind; she turns back on her own. */
  flip(): boolean;
  /** The colour of the light round the turntable; null for the usual pink. */
  tint(colour: string | null): void;
  /** Walking (true) or stopped at the trolley, turned to you, so you can see what you are choosing for her (false). */
  pace(walking: boolean): void;
  /** A small push, so she leans towards what you are pointing at. */
  nudge(by: number): void;
  /** Something you are pointing at floats over the trolley in its colour until you pick it or point elsewhere (null). */
  peek(colour: string | null): void;
  /** The next part of the shop: its gateway comes down the aisle and she picks up her pace to it. */
  gate(word: string): void;
  /** Called when she, the trolley or a shelf is tapped. */
  onTap(fn: (what: 'her' | 'cart' | 'shelf') => void): void;
  /** The goal of this stop: a lit marker comes down the aisle and waits beside the trolley until the next one (false: none). */
  target(on: boolean): void;
  /** A mission is done: lights go up all round her and she waves. */
  win(): void;
  /** She acts out a line: a wave, a rattle of the trolley, a puff of lights over her head, or a look at the trolley. */
  react(how: 'wave' | 'rattle' | 'spark' | 'nod'): void;
}
export function mount(host: HTMLElement): Stage {
  const canvas = document.createElement('canvas'); canvas.className = 'stage';
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let dpr = Math.min(devicePixelRatio || 1, 1.75), slow = 0, frames = 0; r.setPixelRatio(dpr);
  const scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 0.1, 40); studio(r, scene, true);
  // the turntable
  const table = new Group(); scene.add(table);
  const disc = new Mesh(new CylinderGeometry(1, 1, 0.05, 72), new MeshStandardMaterial({ color: '#101012', roughness: 0.34, metalness: 0.35 })); disc.position.y = -0.026; disc.receiveShadow = true;
  const rim = new Mesh(new TorusGeometry(1, 0.006, 8, 120), new MeshStandardMaterial({ color: '#F2A6BC', emissive: '#F2A6BC', emissiveIntensity: 0.9, roughness: 0.4 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.001;
  table.add(disc, rim);
  let rigs: Rig[] = [], key = '', W = 0, H = 0, still = matchMedia('(prefers-reduced-motion: reduce)').matches, last = performance.now(), dirty = true, seen = true;
  let tall = 2, look = 0.95, dist = 6;
  // the trolley beside her
  const { cart, bag, handle } = trolley(); cart.visible = false; cart.scale.setScalar(1.06); scene.add(cart);
  const { way, seams, units, glow, signs } = aisle(); way.visible = false; scene.add(way); let walked = 0;
  const shelf = new Vector3(), grab = new Vector3(), spot = new Vector3();
  const fx = sparks(); scene.add(fx.points);
  const ring = new Mesh(new TorusGeometry(0.2, 0.007, 6, 48), new MeshBasicMaterial({ color: '#F2A6BC', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.82; cart.add(ring);
  const ghost = new Mesh(products()[0], new MeshStandardMaterial({ color: '#F2A6BC', emissive: '#F2A6BC', emissiveIntensity: 0.55, roughness: 0.45 })); ghost.position.set(0, 1.2, 0.02); ghost.scale.setScalar(0); cart.add(ghost);
  const { arch, sign, write } = archway(glow); way.add(arch);
  // the goal of the stop she is walking to: a turning gem on a beam of light, with a ring on the floor under it
  const lamp = new MeshBasicMaterial({ color: '#F2A6BC', transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false, side: DoubleSide });
  const gem = new Mesh(new OctahedronGeometry(0.09, 0), new MeshStandardMaterial({ color: '#FFFFFF', emissive: '#F2A6BC', emissiveIntensity: 1.7, roughness: 0.2, metalness: 0.3, flatShading: true }));
  const beam = new Mesh(new CylinderGeometry(0.014, 0.06, 1.46, 12, 1, true), lamp); beam.position.y = -0.84;
  const halo = new Mesh(new TorusGeometry(0.17, 0.008, 6, 44), lamp); halo.rotation.x = Math.PI / 2; halo.position.y = -1.57;
  const beacon = new Group(); beacon.add(gem, beam, halo); beacon.visible = false; way.add(beacon);
  let aimAt = 1e9, aim = 0, aimNow = 0, winAt = -1e9, winK = -1;
  let ringAt = -1e9, peeking = 0, gateAt = 1e9, gateWord = '', passed = true, boost = 0, accent = '#F2A6BC', tapped: ((what: 'her' | 'cart' | 'shelf') => void) | null = null;
  let carting = false, walking = true, zoom = 0, shook = -1e9, face = 0, faceNow = 0, back = 0;
  const things: { m: Mesh; born: number; landed?: boolean }[] = [];
  const add = (colour: string, now: number) => {
    if (colour.toUpperCase() === '#F2A6BC') colour = VIVID[things.length % 6];   // nothing of its own: the shop's colours in turn
    if (things.length >= 27) { const old = things.shift()!; bag.remove(old.m); (old.m.material as Material).dispose(); things.forEach((x, i) => { const [sx, sy, sz, sr] = slot(i); (x.m.userData.to as Vector3).set(sx, sy, sz); x.m.rotation.y = sr; }); }
    const m = new Mesh(products()[things.length % 4], new MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.1, roughness: 0.6 })), [x, y, z, rot] = slot(things.length); m.position.set(x, y, z); m.rotation.y = rot; m.castShadow = true; m.userData.to = new Vector3(x, y, z);
    // it comes off the shelf she is passing
    way.updateMatrixWorld(true); bag.updateMatrixWorld(true); m.userData.from = bag.worldToLocal((aimNow > 0.5 ? shelf.copy(beacon.position) : shelf.set(1.1, 1.3, 0.75)).applyMatrix4(way.matrixWorld)).clone();
    bag.add(m); things.push({ m, born: now, landed: now < 0 });
  };

  function frame() {
    if (!W || !H) return;
    const n = Math.max(1, rigs.length), gap = n > 3 ? 0.5 : 0.6, up = rigs.some((g) => g.pose !== 'idle');
    const bust = H < 250, trolleyOut = carting && rigs.length === 1 && !bust, wide = trolleyOut ? 1.86 : (n - 1) * gap + (bust ? 0.7 : 0.98);
    cart.visible = way.visible = trolleyOut; table.visible = !trolleyOut;
    if (rigs.length === 1) {
      const g = rigs[0]; g.go = trolleyOut && walking ? 1 : 0; g.hold = trolleyOut ? 1 : 0; g.yaw = trolleyOut ? (walking ? 0.9 : 0.42) : -0.32; g.x = trolleyOut ? -0.38 : 0; g.z = trolleyOut ? -0.2 : 0; g.root.position.x = g.x; g.root.position.z = g.z;
      if (trolleyOut) { if (cart.parent !== g.spin) g.spin.add(cart); cart.position.set(0, 0, 0.66); way.position.set(g.x, 0, g.z); } else if (cart.parent !== scene) scene.add(cart);
    } else if (cart.parent !== scene) scene.add(cart);
    tall = bust ? 0.86 : up ? 2.2 : 1.98; look = bust ? 1.36 : up ? 1.02 : 0.9;
    dist = Math.max(tall / 2 / TAN, wide / 2 / TAN / (W / H)) * 1.04;
    cam.aspect = W / H; cam.position.set(0, look + dist * 0.045, dist); cam.lookAt(0, look, 0); cam.updateProjectionMatrix();
    table.scale.set((n - 1) * gap * 0.5 + 0.46, 1, 0.46 + (n > 1 ? 0.1 : 0)); dirty = true;
  }
  const measure = () => { const w = host.clientWidth, h = host.clientHeight; if (w === W && h === H) return; W = w; H = h; if (W && H) { r.setSize(W, H, false); frame(); } };
  new ResizeObserver(measure).observe(host);
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(host);

  // drag her round; she swings back to a three-quarter view on her own
  let held = -1, px = 0;
  let downX = 0, downY = 0, downAt = 0; const ray = new Raycaster(), box = new Box3(), ndc = new Vector2();
  canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; downAt = performance.now(); held = e.pointerId; px = e.clientX; canvas.setPointerCapture(held); canvas.classList.add('held'); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== held) return; const d = (e.clientX - px) * 0.012; px = e.clientX; rigs.forEach((g) => { g.push += d; g.vel = d * 60; }); dirty = true; });
  /** A tap, not a drag: she waves, the trolley rattles and opens its list, a shelf jumps. */
  function tap(e: PointerEvent) {
    const q = canvas.getBoundingClientRect(), now = performance.now(); ndc.set(((e.clientX - q.left) / q.width) * 2 - 1, 1 - ((e.clientY - q.top) / q.height) * 2); ray.setFromCamera(ndc, cam);
    let best = 1e9, what = '' as 'her' | 'cart' | 'shelf' | '', who = -1, unit: Group | null = null;
    const hit = (b: Box3) => { const p = ray.ray.intersectBox(b, spot); return p ? p.distanceTo(ray.ray.origin) : 1e9; };
    rigs.forEach((g, i) => { g.root.getWorldPosition(v1); const d = Math.min(hit(box.setFromCenterAndSize(v2.set(v1.x, 0.9, v1.z), v3.set(0.44, 1.8, 0.44))), hit(box.setFromCenterAndSize(v2.set(v1.x, 1.42, v1.z), v3.set(0.5, 0.7, 0.5))) - 1); if (d < best) { best = d; what = 'her'; who = i; } });
    if (cart.visible) {
      const d = hit(box.setFromObject(bag.parent!.children[0])); if (d < best) { best = d; what = 'cart'; }
      for (const u of units) { const du = hit(box.setFromObject(u.children[0])); if (du < best) { best = du; what = 'shelf'; unit = u; } }
    }
    if (!what) return;
    if (what === 'her') { const g = rigs[who]; g.waveUntil = now + 1500; if (!still) g.hopAt = now; }
    else if (what === 'cart') { shook = now; ringAt = now; for (const x of things) x.m.userData.pop = now; fx.burst(spot.set(0, 0.9, 0).applyMatrix4(cart.matrixWorld), 14, 0.7); }
    else if (unit) { (unit as Group).userData.hit = now; ray.ray.intersectBox(box.setFromObject((unit as Group).children[0]), spot); fx.burst(spot, 10, 0.6); }
    dirty = true; tapped?.(what);
  }
  const drop = (e: PointerEvent) => { if (e.type === 'pointerup' && e.pointerId === held && Math.hypot(e.clientX - downX, e.clientY - downY) < 8 && performance.now() - downAt < 400) tap(e); held = -1; canvas.classList.remove('held'); }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

  function tick(now: number) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!seen || !W || !rigs.length || document.hidden) return;
    if (still && !dirty) return;
    const t = now / 1000;
    // a phone that cannot keep up draws fewer pixels rather than dropping frames
    if (dt > 0.026) slow++; if (++frames >= 90) { if (slow > 40 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); r.setPixelRatio(dpr); r.setSize(W, H, false); } slow = frames = 0; }
    zoom *= 0.93; if (!still) { cam.position.set(Math.sin(t * 0.23) * 0.035, look + dist * 0.045, dist * (1 - zoom * 0.045)); cam.lookAt(0, look, 0); }
    if (face && now > back) face = 0;
    faceNow += (face - faceNow) * (still ? 1 : Math.min(1, dt * 7));
    if (cart.visible) {
      const sh = (now - shook) / 520; cart.rotation.z = sh < 1 ? Math.sin(sh * Math.PI * 3) * 0.035 * (1 - sh) : 0;
      for (const x of things) {
        const a = Math.min(1, (now - x.born) / 560), e = still ? 1 : a * a * (3 - 2 * a), pop = (now - ((x.m.userData.pop as number) ?? -1e9)) / 420;
        x.m.position.lerpVectors(x.m.userData.from as Vector3, x.m.userData.to as Vector3, e); x.m.position.y += Math.sin(e * Math.PI) * 0.24 + (pop < 1 && !still ? Math.sin(pop * Math.PI) * 0.07 : 0); x.m.scale.setScalar(0.5 + 0.5 * e); x.m.rotation.x = (1 - e) * 5;
        if (a >= 1 && !x.landed) { x.landed = true; ringAt = now; if (!still) fx.burst(spot.set(0, 0.86, 0).applyMatrix4(cart.matrixWorld), 22); }
      }
      const rg = (now - ringAt) / 480; ring.visible = rg < 1 && !still; if (ring.visible) { ring.scale.setScalar(0.55 + rg * 1.25); (ring.material as MeshBasicMaterial).opacity = (1 - rg) * 0.9; }
      // what you are pointing at hangs over the trolley, turning
      const gs = ghost.scale.x + (peeking - ghost.scale.x) * (still ? 1 : Math.min(1, dt * 10)); ghost.scale.setScalar(gs); ghost.visible = gs > 0.02; ghost.rotation.y = t * 1.8; ghost.position.y = 1.2 + Math.sin(t * 2.6) * 0.018;
      // the shop drifts past her as she walks; it waits while she turns to be looked at
      const g = rigs[0]; if (g) { way.rotation.y = g.yawNow + g.push; if (!still && !face) walked += dt * 0.78 * g.walk * (1 + boost); }
      boost *= Math.exp(-dt * 0.9);
      seams.forEach((m, i) => { m.position.z = 4.5 - ((i * 0.9 + walked) % 9); });
      units.forEach((u, i) => { u.position.z = 4.5 - ((i * 1.5 + walked) % 9); const k = (now - ((u.userData.hit as number) ?? -1e9)) / 520; u.position.y = k < 1 && !still ? Math.sin(k * Math.PI * 2) * 0.05 * (1 - k) : 0; });
      if (!still) signs.forEach((m, i) => { const f = Math.sin(t * 2.2 + i * 1.9); m.opacity = 0.82 + 0.18 * f - (Math.sin(t * 0.7 + i * 4.1) > 0.985 ? 0.5 : 0); });
      // the gateway to the next part of the shop comes down the aisle; lights fly as she goes through
      const gz = gateAt - walked; arch.visible = gz > -4.4 && gz < 4.6; arch.position.z = gz; sign.rotation.y = -way.rotation.y;
      if (!passed && gz < 0.05) { passed = true; if (!still) for (let i = 0; i < 5; i++) fx.burst(spot.set(-0.7 + i * 0.36, 2.1, 0).applyMatrix4(arch.matrixWorld), 7, 0.55); }
      // the goal marker rides down the aisle to her, then keeps pace beside the trolley
      aimNow += (aim - aimNow) * (still ? 1 : Math.min(1, dt * 7)); beacon.visible = aimNow > 0.03;
      if (beacon.visible) { beacon.position.set(0.56, 1.6 + (still ? 0 : Math.sin(t * 2.4) * 0.03), Math.max(0.8, aimAt - walked)); beacon.scale.setScalar(aimNow); gem.rotation.y = t * 1.7; halo.scale.setScalar(1 + (still ? 0 : Math.sin(t * 3.1) * 0.12)); }
    } else beacon.visible = false;
    if (now - winAt < 1150 && !still) { const k = Math.floor((now - winAt) / 130); if (k !== winK) { winK = k; fx.burst(spot.set(Math.sin(k * 2.4) * 0.85, 1.1 + ((k * 37) % 10) * 0.1, Math.cos(k * 1.7) * 0.5), 13, 0.95); dirty = true; } }
    if (fx.step(dt)) dirty = true;
    rigs.forEach((g, i) => {
      if (!still) g.stride += dt * STEP * (1 + boost * 0.55);
      if (held < 0) { g.push += g.vel * dt; g.vel *= 0.92; g.vel -= g.push * 3.2 * dt * 60 * 0.016; g.push *= 0.985; }
      const hop = (now - g.hopAt) / 640, turn = hop < 1 && !cart.visible ? (1 - Math.pow(1 - hop, 3)) * Math.PI * 2 : 0;
      g.spin.rotation.y = g.yawNow + g.push + turn + faceNow + (still || g.walk > 0.5 ? 0 : Math.sin(t * 0.6 + i * 1.7) * 0.09);
      g.root.position.y = (hop < 1 ? Math.sin(hop * Math.PI) * 0.05 : 0) - (still ? 0 : Math.abs(Math.sin(g.stride)) * 0.014 * g.walk);
      g.chest.scale.y = still ? 1 : 1 + Math.sin(t * 1.7 + i) * 0.004;
      g.yawNow += (g.yaw - g.yawNow) * (still ? 1 : Math.min(1, dt * 4)); settle(g, t, still ? 1 : Math.min(1, dt * 9), still, now, i === 0 && cart.visible ? grab.set(0, 0.97 * cart.scale.y, cart.position.z - 0.32 * cart.scale.z) : HOLD);
    });
    r.render(scene, cam); dirty = false;
  }
  requestAnimationFrame(tick);
  host.replaceChildren(canvas);

  return {
    set(people, label) {
      const k = JSON.stringify(people.map((p) => [p.look, p.hair, p.skin, p.tint, p.dim]));
      if (!canvas.isConnected) host.replaceChildren(canvas);
      canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label || 'Twin');
      if (k !== key) {
        key = k; const old = rigs; scene.add(cart); old.forEach((g) => { scene.remove(g.root); dispose(g.root); });
        const n = people.length, gap = n > 3 ? 0.5 : 0.6;
        rigs = people.map((p, i) => {
          const g = build(p), off = i - (n - 1) / 2; g.x = off * gap; g.z = -Math.abs(off) * 0.1; g.root.position.set(g.x, 0, g.z);
          g.yaw = g.yawNow = n > 1 ? -off * 0.22 : -0.32; if (old[i]) { g.push = old[i].push; g.a = old[i].a; g.walk = old[i].walk; g.gs = old[i].gs; g.stride = old[i].stride; g.look = old[i].look; if (n === 1 && old.length === 1) g.yawNow = old[i].yawNow; }
          if (p.dim) fade(g.root, 0.4); scene.add(g.root); return g;
        });
      }
      people.forEach((p, i) => { rigs[i].pose = p.pose ?? 'idle'; });
      measure(); frame();
    },
    spin(i) { const g = rigs[i]; if (g && !still) g.hopAt = performance.now(); dirty = true; },
    cart(n) {
      carting = n !== null; const want = Math.min(n ?? 0, 27);
      while (things.length > want) { const x = things.pop()!; bag.remove(x.m); (x.m.material as Material).dispose(); }
      frame();
      while (things.length < want) add('#F2A6BC', -1e9);
    },
    drop(colour) { const now = performance.now(); add(colour, now); shook = now + 480; zoom = 1; if (rigs[0]) rigs[0].glance = now; if (aimNow > 0.5 && !still) { way.updateMatrixWorld(true); fx.burst(spot.copy(beacon.position).applyMatrix4(way.matrixWorld), 12, 0.6); aimNow = 1.5; } dirty = true; },
    pace(on) { if (walking === on) return; walking = on; frame(); },
    point() {
      if (!cart.visible || !W) return null;
      const v = new Vector3(0, 0.86, 0).applyMatrix4(cart.matrixWorld).project(cam), q = canvas.getBoundingClientRect();
      return { x: q.left + ((v.x + 1) / 2) * q.width, y: q.top + ((1 - v.y) / 2) * q.height };
    },
    flip() { face = face ? 0 : Math.PI; back = performance.now() + 2800; dirty = true; return face !== 0; },
    peek(colour) { peeking = colour ? 1.5 : 0; if (colour) { if (colour.toUpperCase() === '#F2A6BC') colour = VIVID[things.length % 6]; const m = ghost.material as MeshStandardMaterial; m.color.set(colour); m.emissive.set(colour); } dirty = true; },
    gate(word) { if (!word || word === gateWord) return; const first = !gateWord; gateWord = word; if (first) return; write(word, accent); gateAt = walked + 2.4; passed = false; boost = 1.1; dirty = true; },
    onTap(fn) { tapped = fn; },
    target(on) { if (on) { if (aim && aimNow > 0.5 && !still && cart.visible) { way.updateMatrixWorld(true); fx.burst(spot.copy(beacon.position).applyMatrix4(way.matrixWorld), 9, 0.5); } aimNow = 0; aimAt = walked + (walking ? 2.3 : 0.8); } aim = on ? 1 : 0; dirty = true; },
    react(how) {
      const now = performance.now(), g = rigs[0]; if (!g) return; dirty = true; if (!still) g.hopAt = now;
      if (how === 'wave') g.waveUntil = now + 1300;
      else if (how === 'rattle' && cart.visible) { shook = now; ringAt = now; for (const x of things) x.m.userData.pop = now; }
      else if (how === 'spark' && !still) { g.root.getWorldPosition(v1); fx.burst(spot.set(v1.x, 1.95, v1.z), 18, 0.7); }
      else g.glance = now;
    },
    win() { const now = performance.now(); winAt = now; winK = -1; boost = Math.max(boost, 0.7); ringAt = now; rigs.forEach((g) => { g.waveUntil = now + 1500; if (!still) g.hopAt = now; }); dirty = true; },
    tint(colour) { accent = colour ?? '#F2A6BC'; const c = new Color(accent); (ring.material as MeshBasicMaterial).color.copy(c); (rim.material as MeshStandardMaterial).color.copy(c); (rim.material as MeshStandardMaterial).emissive.copy(c); handle.color.copy(c); handle.emissive.copy(c); glow.color.copy(c); glow.emissive.copy(c); lamp.color.copy(c); (gem.material as MeshStandardMaterial).emissive.copy(c); dirty = true; },
    nudge(by) { if (held < 0 && !still) rigs.forEach((g) => { g.vel += by; }); },
  };
}

// ---------------- a still picture of her (outfit rail, story card) ----------------
let cam2: PerspectiveCamera | null = null, r2: WebGLRenderer | null = null, s2: Scene | null = null;
export function photo(w: Who, pose: Pose, width: number, height: number, turn = -0.3): string {
  if (!r2) { r2 = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); s2 = new Scene(); cam2 = new PerspectiveCamera(FOV, 1, 0.1, 40); studio(r2, s2, false); }
  const r = r2, s = s2!, cam = cam2!, g = build(w); g.pose = pose; g.a = [...POSE[pose]]; settle(g, 0.22, 1); g.spin.rotation.y = turn;
  const tall = pose === 'idle' ? 1.98 : 2.2, look = pose === 'idle' ? 0.9 : 1.02, dist = Math.max(tall / 2 / TAN, 1.0 / 2 / TAN / (width / height)) * 1.03;
  r.setPixelRatio(1); r.setSize(width, height, false); cam.aspect = width / height; cam.position.set(0, look + dist * 0.045, dist); cam.lookAt(0, look, 0); cam.updateProjectionMatrix();
  s.add(g.root); r.render(s, cam); const url = r.domElement.toDataURL('image/png'); s.remove(g.root); dispose(g.root);
  return url;
}
