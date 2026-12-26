/**
 * The twin in 3D: a sculpted, lifelike woman on a turntable. The figure is "Sports_Female_02" from the Microsoft Rocketbox
 * avatar library (MIT licence, see model/LICENSE.txt). Her skin tone and the colours of her clothes are repainted on her
 * own textures from the answers; sleeves, a tunic and a hijab are added for the outfits that need them.
 * Loaded only when the page needs it.
 */
import { CatmullRomCurve3, TubeGeometry,
  ACESFilmicToneMapping, AdditiveBlending, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ExtrudeGeometry, Matrix4, Shape, MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, Raycaster, CylinderGeometry, Float32BufferAttribute, DirectionalLight, DoubleSide, Group, HemisphereLight,
  Mesh, MeshStandardMaterial, Texture, PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Quaternion, Scene, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector2, Vector3, WebGLRenderer, type Bone, type Material, type Object3D, SkinnedMesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as copy } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Pose, Who } from './figure';
import { RANGE, shop, type Piece, type Stock } from './shop';
import { blank, BONES, clip, loadMoves, mix, same, sample, upper, wristTo, type Shape3 } from './motion';

export interface Actor extends Who { pose?: Pose; dim?: boolean }

const SKIN: Record<string, string> = { s1: '#EBC7A8', s2: '#DDAE84', s3: '#C48E60', s4: '#A46F45', s5: '#7C5030', s6: '#523320', form: '#E9E2D6' };
/** What she wears for each "colours you actually wear" answer: [top, bottom]. */
const TINT: Record<string, [string, string]> = {
  neutrals: ['#D9D4CA', '#2A2A30'], pastels: ['#E9BFCB', '#8FA3BF'], bold: ['#D9245F', '#2B38B8'],
  earthy: ['#A5683C', '#47522F'], prints: ['print', '#2A2A30'], mix: ['#E0A21A', '#0F7F7A'],
};
const PLAIN: [string, string] = ['#EDEAE3', '#2A2A30'], MOTHER: [string, string] = ['#0F6E66', '#C9B48E'], MAN: [string, string] = ['#F1EEE8', '#2B2D36'];
const HEIGHT = 1.72, SIZE = 1024;
/** How far down the arm the sleeve goes, whether the neckline is closed, and whether a long tunic hangs over the trousers. */
const CUT: Record<Who['look'], { sleeve: number; neck: boolean; tunic: number }> = {
  studio: { sleeve: 0, neck: false, tunic: 0 }, athleisure: { sleeve: 0.34, neck: false, tunic: 0 }, classic: { sleeve: 0.56, neck: true, tunic: 0 },
  covered: { sleeve: 1, neck: true, tunic: 0.56 }, mother: { sleeve: 0.56, neck: true, tunic: 0.5 }, man: { sleeve: 0.34, neck: true, tunic: 0 },
};

// ---------------- the model and its pictures, fetched once ----------------
type RGB = [number, number, number];
interface Frame {
  /** Each bone as she was made, and how high the ankle and the ball of the foot are when she stands on it. */
  stand: Record<string, Quaternion>; sole: Record<string, number>;
  scale: number; lift: number; head: Vector3; tall: number; leg: number;
  arms: Record<'L' | 'R', Reach>;
  rest: Map<string, Quaternion>; side: Record<'L' | 'R', number>; hang: Record<'L' | 'R', number>;
}
interface Kit extends Frame {
  scene: Group; man: boolean;
  body: ImageData; face: ImageData; baseBody: RGB; baseFace: RGB;
  hair: Texture | null; strands: Texture | null; lashes: Texture | null;
  /** The fine shape of the surface (folds of cloth, the planes of the face), for the light to catch. Missing if they could not be fetched. */
  bumpBody: Texture | null; bumpHead: Texture | null;
  bare: Map<BufferGeometry, BufferGeometry>;
  /** The man: for each dot of his two pictures, how high up him it sits (metres) and how far down an arm (0 shoulder to 1 hand, -1 not an arm). */
  wear?: { body: Float32Array; arm: Float32Array; head: Float32Array };
  /** Loose clothes that sit over the body and move with it: for each of its shapes, the garments cut from it. */
  shells: Map<BufferGeometry, Record<string, BufferGeometry>>;
}
/** One arm as the model was made, and the hand closed round a bar in front of her: what reaching for the trolley needs. */
interface Reach {
  S: Vector3; L1: number; L2: number; up: Vector3; fore: Vector3; lat: Vector3; out: number;
  qU: Quaternion; qF: Quaternion; qC: Quaternion; wH: Quaternion; lH: Quaternion;
  fingers: { name: string; local: Quaternion; grip: Quaternion }[];
}
let kit: Kit | null = null, loading: Promise<void> | null = null, him: Kit | null = null, loadingHim: Promise<void> | null = null;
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
const FACE = /^Bip01_([LR]MouthCorner|[LR](Inner|Outer)Eyebrow|MMiddleEyebrow|[LR]EyeBlinkTop|[LR]Cheek|MJaw|MBottomLip|[LR]MouthBottom)$/;

/** What any of the figures needs worked out once from its skeleton: its size, how each bone was made, and how each hand takes hold of a bar. */
function skeleton(scene: Group, tall: number): Frame {
  const box = new Box3().setFromObject(scene), scale = tall / (box.max.y - box.min.y), lift = -box.min.y * scale;
  const bone = (n: string) => scene.getObjectByName(n) as Bone, rest = new Map<string, Quaternion>(), at = (n: string) => bone(n).getWorldPosition(new Vector3());
  scene.traverse((n) => { if (((n as Bone).isBone || n.name === 'Bip01') && n.parent) { rest.set(n.name, n.getWorldQuaternion(new Quaternion())); rest.set(`${n.name}^`, n.parent.getWorldQuaternion(new Quaternion())); } });
  const side = { L: Math.sign(at('Bip01_L_UpperArm').x) || 1, R: Math.sign(at('Bip01_R_UpperArm').x) || -1 };
  const slope = (s: 'L' | 'R') => { const d = at(`Bip01_${s}_Forearm`).sub(at(`Bip01_${s}_UpperArm`)); return Math.atan2(d.x, -d.y); };
  // each hand, turned palm-down with the fingers closed round a bar that runs across in front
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
  const stand: Record<string, Quaternion> = {}; scene.traverse((n) => { if (((n as Bone).isBone || n.name === 'Bip01') && !FACE.test(n.name)) stand[n.name] = n.quaternion.clone(); });
  const sole = Object.fromEntries(['Foot', 'Toe0'].map((j) => [j, scene.getObjectByName(`Bip01_L_${j}`) ? at(`Bip01_L_${j}`).y * scale + lift : 9]));
  return { stand, sole, scale, lift, tall, head: at('Bip01_Head').multiplyScalar(scale).add(new Vector3(0, lift, 0)), leg: (at('Bip01_L_Thigh').y - at('Bip01_L_Foot').y) * scale, arms, rest, side, hang: { L: slope('L'), R: slope('R') } };
}
/** Fetch the woman. Everything else in this file needs her. */
export function ready(): Promise<void> {
  return (loading ??= (async () => {
    const fine = (name: string) => picture(name).then((i) => texture(i, false)).catch(() => null);
    const [gltf, body, face, hairC, hairA, bumpBody, bumpHead] = await Promise.all([new GLTFLoader().loadAsync(file('she.glb')), picture('body.jpg'), picture('head.jpg'), picture('hair.jpg'), picture('hair-a.jpg'), fine('body-n.jpg'), fine('head-n.jpg'), loadMoves()]);
    const scene = gltf.scene as Group; scene.updateMatrixWorld(true);
    const at = (n: string) => (scene.getObjectByName(n) as Bone).getWorldPosition(new Vector3());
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
    kit = {
      ...skeleton(scene, HEIGHT), scene, man: false, bumpBody, bumpHead,
      body: bd, face: fd, baseBody: average(bd, 150, 350, 300, 450), baseFace: average(fd, 440, 340, 600, 420),
      bare, hair: texture(hairC), strands: texture(all, false), lashes: texture(only, false), shells: new Map(),
    };
    // an oversized, boxy tee: off the shoulder to the elbow, hanging straight from the chest to the hip
    garment(kit, 'boxy', (h, a, x) => (a >= 0 ? (a < 0.4 ? 0.016 + 0.03 * Math.min(1, a / 0.25) : -1) : h > 0.9 && h < 1.435 ? 0.007 + 0.006 * ease((h - 1.3) / 0.1) + 0.05 * ease((1.27 - h) / 0.22) * (0.35 + 0.65 * Math.min(1, Math.abs(x) / 0.1)) : -1));
  })());
}
/** Fetch the man ("Sports_Male_01" from the same library). Only the men's side quest needs him, so he is fetched only then. */
export function readyMan(): Promise<void> {
  return (loadingHim ??= (async () => {
    await ready();
    const fine = (name: string) => picture(name).then((i) => texture(i, false)).catch(() => null);
    const [gltf, body, face, bumpBody, bumpHead] = await Promise.all([new GLTFLoader().loadAsync(file('he.glb')), picture('he-body.jpg'), picture('he-head.jpg'), fine('he-body-n.jpg'), fine('he-head-n.jpg')]);
    const scene = gltf.scene as Group;
    // a broader frame: shoulders set wider, hips a touch narrower
    for (const s of ['L', 'R']) { scene.getObjectByName(`Bip01_${s}_UpperArm`)?.position.multiplyScalar(1.14); scene.getObjectByName(`Bip01_${s}_Thigh`)?.position.multiplyScalar(0.94); }
    scene.updateMatrixWorld(true);
    const f = skeleton(scene, 1.8), bd = pixels(body), fd = pixels(face);
    him = { ...f, scene, man: true, bumpBody, bumpHead, body: bd, face: fd, baseBody: average(bd, 430, 190, 600, 320), baseFace: average(fd, 450, 160, 590, 225), bare: new Map(), hair: null, strands: null, lashes: null, wear: wearMap(scene, f), shells: new Map() };
    // loose joggers over his legs, a tee with a little room in it, and trainers in place of his bare feet
    garment(him, 'tee', (h, a, x) => (a >= 0 ? (a < 0.37 ? 0.012 + 0.012 * ease(a / 0.3) : -1) : h > 0.93 && h < (Math.abs(x) < 0.12 ? 1.41 : 1.47) ? 0.008 + 0.012 * ease((h - 1.16) / 0.14) * (1 - ease((h - 1.4) / 0.06)) + 0.018 * ease((1.14 - h) / 0.14) : -1));
    barefoot(him);
    garment(him, 'joggers', (h, a) => (a < 0 && h > 0.1 && h < 1.03 ? 0.011 + 0.01 * Math.exp(-(((h - 0.17) / 0.06) ** 2)) + 0.005 * Math.exp(-(((h - 0.55) / 0.07) ** 2)) + 0.012 * ease((h - 0.1) / 0.12) * (1 - 0.75 * ease((h - 0.74) / 0.16)) : -1));
  })());
}
/**
 * The man comes with nothing on but trunks, so his clothes are painted by where each part of him is, not by where it lies in the
 * picture: every triangle of his shape is drawn into the picture's own layout carrying its height and how far down an arm it is.
 */
/** Cut a garment out of a figure's own shape: the parts `loose` keeps (it is told the height, how far down an arm, and how far off-centre; it answers how far off the body the cloth sits, in metres), pushed out from the skin. */
/** The round neck of his tee: a yoke that closes the cut edge of the shirt, with a ribbed band along the top. Measured from the base of his neck. */
function collar(colour: string): Mesh {
  const N = 48, F = [[-0.036, 0.086], [-0.05, 0.1], [-0.078, 0.122], [-0.114, 0.127]], S = [[-0.002, 0.092], [-0.012, 0.106], [-0.021, 0.122], [-0.034, 0.126]], B = [[0.012, 0.074], [-0.006, 0.084], [-0.03, 0.094], [-0.062, 0.095]], P: number[] = [], I: number[] = [], rim: Vector3[] = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), E = c > 0 ? F : B, w = c * c, y = E[j][0] * w + S[j][0] * (1 - w), p = new Vector3(s * S[j][1], y, c * E[j][1]); P.push(p.x, p.y, p.z); if (!j) rim.push(p); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + ((i + 1) % N); I.push(a, a + N, b, b, a + N, b + N); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new MeshStandardMaterial({ color: colour, roughness: 0.94, side: DoubleSide }), o = new Mesh(g, m), band = new Mesh(new TubeGeometry(new CatmullRomCurve3(rim, true), 64, 0.0065, 8, true), m); o.castShadow = band.castShadow = true; o.add(band); return o;
}
function garment(k: Kit, name: string, loose: (h: number, arm: number, x: number) => number) {
  const P = new Vector3(), N = new Vector3(), scene = k.scene;
  const limb = (['L', 'R'] as const).map((sd) => { const S = (scene.getObjectByName(`Bip01_${sd}_UpperArm`) as Bone).getWorldPosition(new Vector3()), d = (scene.getObjectByName(`Bip01_${sd}_Hand`) as Bone).getWorldPosition(new Vector3()).sub(S), len = d.length(); return { sd, S, d: d.normalize(), len }; });
  scene.traverse((n) => {
    const m = n as SkinnedMesh; if (!m.isSkinnedMesh || !m.geometry.index) return;
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index!, bones = m.skeleton.bones, by = new Float32Array(pos.count), unit = k.scale * new Vector3().setFromMatrixColumn(m.matrixWorld, 0).length();
    for (let v = 0; v < pos.count; v++) {
      P.fromBufferAttribute(pos, v).applyMatrix4(m.matrixWorld); const h = P.y * k.scale + k.lift, x = P.x * k.scale;
      let bi = si.getX(v), bw = sw.getX(v); if (sw.getY(v) > bw) { bi = si.getY(v); bw = sw.getY(v); } if (sw.getZ(v) > bw) { bi = si.getZ(v); bw = sw.getZ(v); } if (sw.getW(v) > bw) bi = si.getW(v);
      const bn = bones[bi]?.name ?? '', q = /_([LR])_(UpperArm|Forearm|Hand|Finger)/.exec(bn), l = q && limb.find((y) => y.sd === q[1]);
      by[v] = /Head|Neck|Eye|Mouth|Jaw|Brow|Cheek|Nose|lip|Tongue|Masseter|Caninus/i.test(bn) ? -1 : loose(h, l ? Math.max(0, Math.min(1, P.sub(l.S).dot(l.d) / l.len)) : -1, x);
    }
    const keep: number[] = [];
    for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2); if (by[a] >= 0 && by[b] >= 0 && by[c] >= 0) keep.push(a, b, c); }
    if (!keep.length) return;
    const out = g.clone(), op = out.attributes.position; out.setIndex(keep); out.clearGroups();
    for (let v = 0; v < pos.count; v++) if (by[v] > 0) { N.fromBufferAttribute(nor, v); op.setXYZ(v, op.getX(v) + (N.x * by[v]) / unit, op.getY(v) + (N.y * by[v]) / unit, op.getZ(v) + (N.z * by[v]) / unit); }
    k.shells.set(g, { ...(k.shells.get(g) ?? {}), [name]: out });
  });
}
function wearMap(scene: Group, f: Frame): { body: Float32Array; arm: Float32Array; head: Float32Array } {
  const body = new Float32Array(SIZE * SIZE).fill(-1), arm = new Float32Array(SIZE * SIZE).fill(-1), head = new Float32Array(SIZE * SIZE).fill(-1), P = new Vector3();
  const limb = (['L', 'R'] as const).map((sd) => { const S = (scene.getObjectByName(`Bip01_${sd}_UpperArm`) as Bone).getWorldPosition(new Vector3()), d = (scene.getObjectByName(`Bip01_${sd}_Hand`) as Bone).getWorldPosition(new Vector3()).sub(S), len = d.length(); return { sd, S, d: d.normalize(), len }; });
  scene.traverse((n) => {
    const m = n as SkinnedMesh; if (!m.isSkinnedMesh) return;
    const isHead = /head/.test((m.material as Material).name), H = isHead ? head : body, g = m.geometry, pos = g.attributes.position, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index, bones = m.skeleton.bones;
    const hv = new Float32Array(pos.count), av = new Float32Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      P.fromBufferAttribute(pos, v).applyMatrix4(m.matrixWorld); hv[v] = P.y * f.scale + f.lift;
      let bi = si.getX(v), bw = sw.getX(v); if (sw.getY(v) > bw) { bi = si.getY(v); bw = sw.getY(v); } if (sw.getZ(v) > bw) { bi = si.getZ(v); bw = sw.getZ(v); } if (sw.getW(v) > bw) bi = si.getW(v);
      const k = /_([LR])_(UpperArm|Forearm|Hand|Finger)/.exec(bones[bi]?.name ?? ''), l = k && limb.find((x) => x.sd === k[1]);
      av[v] = l ? Math.max(0, Math.min(1, P.sub(l.S).dot(l.d) / l.len)) : -1;
    }
    const n3 = ix ? ix.count : pos.count;
    for (let t = 0; t < n3; t += 3) {
      const a = ix ? ix.getX(t) : t, b = ix ? ix.getX(t + 1) : t + 1, c = ix ? ix.getX(t + 2) : t + 2;
      const ax = uv.getX(a) * SIZE, ay = (1 - uv.getY(a)) * SIZE, bx = uv.getX(b) * SIZE, by = (1 - uv.getY(b)) * SIZE, cx = uv.getX(c) * SIZE, cy = (1 - uv.getY(c)) * SIZE;
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1), x1 = Math.min(SIZE - 1, Math.ceil(Math.max(ax, bx, cx)) + 1), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1), y1 = Math.min(SIZE - 1, Math.ceil(Math.max(ay, by, cy)) + 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const wa = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / den, wb = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / den, wc = 1 - wa - wb;
        if (wa < -0.35 || wb < -0.35 || wc < -0.35) continue;      // a little over the edge, so the seams are covered too
        const inside = wa >= 0 && wb >= 0 && wc >= 0, i = y * SIZE + x; if (!inside && H[i] >= 0) continue;
        H[i] = Math.max(0, hv[a] * wa + hv[b] * wb + hv[c] * wc);
        if (!isHead) { const top = wa >= wb && wa >= wc ? a : wb >= wc ? b : c; arm[i] = av[a] >= 0 && av[b] >= 0 && av[c] >= 0 ? Math.max(0, Math.min(1, av[a] * wa + av[b] * wb + av[c] * wc)) : av[top]; }
      }
    }
  });
  return { body, arm, head };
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
  // her chest was photographed darker than her arms and neck: it has its own starting tone, so the two meet without a line
  const cb = [0, 0, 0, 0]; for (let y = 440; y < 552; y += 3) for (let x = 448; x < 584; x += 3) { const i = (y * SIZE + x) * 4; if (src[i] > src[i + 2] * 1.35 && src[i] > 120) { cb[0] += src[i]; cb[1] += src[i + 1]; cb[2] += src[i + 2]; cb[3]++; } }
  const chestR = tone.map((v, i) => (cb[3] ? v / (cb[i] / cb[3]) : ratio[i]) * 0.97);
  const leftCut = 432 - sleeve * 424, rightCut = 592 + sleeve * 424;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, r = src[i], g = src[i + 1], b = src[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = (r + g + b) / 765, sat = mx ? (mx - mn) / mx : 0;
    const cloth = print ? PRINT[((x + y) >> 5) % 3] : tc;
    if (sat > 0.2 && r > g && g > b * 0.9 && lum > 0.2 && !(y > 860)) {
      // skin: an arm, the chest above the top, or a hand
      const arm = y > 232 && y < 566, covered = arm && ((x < 432 && x > leftCut) || (x > 592 && x < rightCut) || (neck && x >= 432 && x <= 592));
      if (covered) { const f = Math.min(1.15, Math.max(0.55, lum / baseLum)) * 0.92; o[i] = cloth[0] * f; o[i + 1] = cloth[1] * f; o[i + 2] = cloth[2] * f; }
      else { const q = arm && x > 436 && x < 588 ? chestR : ratio; o[i] = r * q[0]; o[i + 1] = g * q[1]; o[i + 2] = b * q[2]; }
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
    if ((x < 270 && y > 628 + x * 0.55) || (x < 372 && y > 845)) continue; // the eye and mouth, which lie beside the neck
    const i = (y * SIZE + x) * 4, r = src[i], g = src[i + 1], b = src[i + 2], lum = (r + g + b) / 765;
    if (!(r > g && g >= b) || lum < 0.26) continue;
    const w = Math.min(1, (lum - 0.26) / 0.16);
    o[i] = r * (1 + (ratio[0] - 1) * w); o[i + 1] = g * (1 + (ratio[1] - 1) * w); o[i + 2] = b * (1 + (ratio[2] - 1) * w);
  }
  const c = sheet(); c.getContext('2d')!.putImageData(out, 0, 0); return c;
}

/** His body: skin in the tone picked, a close-cut tee, joggers and trainers painted on by height. */
function manBody(skin: string, top: string, bottom: string): HTMLCanvasElement {
  const k = him!, src = k.body.data, W = k.wear!, out = new ImageData(new Uint8ClampedArray(src), SIZE, SIZE), o = out.data;
  const ratio = rgb(skin).map((v, i) => v / k.baseBody[i]), baseLum = (k.baseBody[0] + k.baseBody[1] + k.baseBody[2]) / 765, tc = rgb(top), bc = rgb(bottom), shoe: RGB = [44, 44, 50], sole: RGB = [240, 238, 232];
  for (let p = 0; p < SIZE * SIZE; p++) {
    const h = W.body[p]; if (h < 0) continue;
    const i = p * 4, r = src[i], g = src[i + 1], b = src[i + 2], lum = (r + g + b) / 765, fleshy = r > g && g > b * 0.9 && lum > 0.3, a = W.arm[p];
    const c = a >= 0 ? (a < 0.33 ? tc : null) : h < 0.03 ? sole : h < 0.1 ? shoe : h < 1.0 ? bc : tc;
    if (c) { const f = fleshy ? 0.66 + 0.36 * Math.min(1.15, Math.max(0.5, lum / baseLum)) : 0.92; o[i] = c[0] * f; o[i + 1] = c[1] * f; o[i + 2] = c[2] * f; }
    else { o[i] = r * ratio[0]; o[i + 1] = g * ratio[1]; o[i + 2] = b * ratio[2]; }
  }
  const c = sheet(); c.getContext('2d')!.putImageData(out, 0, 0); return c;
}
/** His face and neck in the tone picked, the collar of his tee below, and his hair made dark. */
function manFace(skin: string, top: string): HTMLCanvasElement {
  const k = him!, src = k.face.data, W = k.wear!, out = new ImageData(new Uint8ClampedArray(src), SIZE, SIZE), o = out.data, ratio = rgb(skin).map((v, i) => v / k.baseFace[i]), tc = rgb(top), baseLum = (k.baseFace[0] + k.baseFace[1] + k.baseFace[2]) / 765;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if ((x < 270 && y > 628 + x * 0.55) || (x < 372 && y > 845)) continue; // the eye and mouth
    const p = y * SIZE + x, i = p * 4, r = src[i], g = src[i + 1], b = src[i + 2], lum = (r + g + b) / 765, h = W.head[p];
    if (h >= 0 && h < 1.465) { const f = 0.66 + 0.36 * Math.min(1.15, Math.max(0.5, lum / baseLum)); o[i] = tc[0] * f; o[i + 1] = tc[1] * f; o[i + 2] = tc[2] * f; continue; }
    if (!(r > g && g >= b) || lum < 0.1) continue;
    const w = Math.min(1, Math.max(0, (lum - 0.4) / 0.16)), dark = (1 - w) * (y < 520 ? 0.62 : 0.2);   // hair and brows go near black, stubble a little
    o[i] = r * (1 + (ratio[0] - 1) * w) * (1 - dark); o[i + 1] = g * (1 + (ratio[1] - 1) * w) * (1 - dark * 1.04); o[i + 2] = b * (1 + (ratio[2] - 1) * w) * (1 - dark * 1.08);
  }
  const c = sheet(); c.getContext('2d')!.putImageData(out, 0, 0); return c;
}

// ---------------- one figure ----------------
function put<T extends Object3D>(o: T, x = 0, y = 0, z = 0): T { o.position.set(x, y, z); return o; }
function part(g: BufferGeometry, m: Material, x = 0, y = 0, z = 0) { const o = put(new Mesh(g, m), x, y, z); o.castShadow = true; o.userData.own = true; return o; }
export interface Rig {
  /** The pose being put together, and a spare to blend from. */
  P: Shape3; T: Shape3; she: Group;
  /** The pose she was in when the recording changed, when that was, and how much of `arms` is showing. */
  F: Shape3; was: string; wasAt: number; aw: number; armsWas: string;
  /** The recording she is in when nothing else is going on ('' is her usual wait), one for her arms and head only, and where in it she starts. */
  clip: string; clipAt: number; arms: string; seed: number;
  tk: number; waveAt: number;
  k: Kit; wv: number; talking: boolean; talkUntil: number; askAt: number; asking: number; mouth: number; yesAt: number; tilt: number; custom: ((r: Rig, t: number) => void) | null; move: string; moveAt: number; moveFor: number; joy: number; joyTo: number; cheerUntil: number; face: Map<string, Vector3>; prop: Mesh | null; root: Group; spin: Group; chest: Group; bones: Record<string, Bone>; pose: Pose; a: number[]; go: number; walk: number; gs: Record<'L' | 'R', number>; hold: number; stride: number; waveUntil: number; look: number; nod: number; glance: number; yaw: number; yawNow: number; push: number; vel: number; spun: number; hopAt: number; x: number; z: number }

/** His feet are bare as he comes; the part inside the shoes is left out. */
function barefoot(k: Kit) {
  k.scene.updateMatrixWorld(true);
  k.scene.traverse((n) => { const m = n as SkinnedMesh; if (!m.isSkinnedMesh) return; const g = m.geometry, p = g.attributes.position, h = (i: number) => v1.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y * k.scale + k.lift, old = g.getIndex()!, keepI: number[] = [];
    for (let i = 0; i < old.count; i += 3) { const a = old.getX(i), b = old.getX(i + 1), c = old.getX(i + 2); if (Math.max(h(a), h(b), h(c)) > 0.085) keepI.push(a, b, c); }
    if (keepI.length < old.count) { const cut = g.clone(); cut.setIndex(keepI); k.bare.set(g, cut); } });
}
/** One of her trainers on its own, cut from her shape with its real laces and sole, standing at the origin with its ankle over it. */
const shoes: Partial<Record<'L' | 'R', { g: BufferGeometry; turn: number }>> = {};
let shoeMap: Texture | null = null;
function trainer(s: 'L' | 'R', colour: string): Mesh {
  const k = kit!;
  if (!shoes[s]) {
    k.scene.updateMatrixWorld(true); const at = (n: string) => k.scene.getObjectByName(n)!.getWorldPosition(new Vector3()).multiplyScalar(k.scale), foot = at(`Bip01_${s}_Foot`), toe = at(`Bip01_${s}_Toe0`), pos: number[] = [], uvs: number[] = [], nor: number[] = [];
    k.scene.traverse((n) => { const m = n as SkinnedMesh; if (!m.isSkinnedMesh || (m.material as Material).name !== 'body') return; const g = m.geometry, p = g.attributes.position, uv = g.attributes.uv, nn = g.attributes.normal, ix = g.getIndex()!, N = new Matrix4().extractRotation(m.matrixWorld);
      for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((j) => ix.getX(i + j)), on = t.every((q) => { const u = uv.getX(q), y = 1 - uv.getY(q); return y < 0.31 && ((u > 0.135 && u < 0.336) || (u > 0.664 && u < 0.865)); }); if (!on) continue;
        const w = t.map((q) => new Vector3().fromBufferAttribute(p, q).applyMatrix4(m.matrixWorld).multiplyScalar(k.scale)); if (Math.sign(w[0].x) !== Math.sign(foot.x) || w[0].y + k.lift > 0.25) continue;
        t.forEach((q, j) => { pos.push(w[j].x - foot.x, w[j].y + k.lift, w[j].z - foot.z); uvs.push(uv.getX(q), uv.getY(q)); v2.fromBufferAttribute(nn, q).applyMatrix4(N).normalize(); nor.push(v2.x, v2.y, v2.z); }); } });
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uvs, 2)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); shoes[s] = { g, turn: Math.atan2(toe.x - foot.x, toe.z - foot.z) };
    shoeMap ??= (() => { const c = sheet(); c.getContext('2d')!.putImageData(k.body, 0, 0); return texture(c); })();
  }
  const o = shoes[s]!, m = new Mesh(o.g, new MeshStandardMaterial({ map: shoeMap, color: colour, roughness: 0.7, side: DoubleSide })); m.castShadow = true; m.userData.turn = o.turn; return m;
}
const HAIR = '#15110F';
export const BUMP = new Vector2(1, 1);
/** The cloth round her head. */
function hood(colour: string): Group {
  const head = new Group(), f = new MeshStandardMaterial({ color: colour, roughness: 0.92, side: DoubleSide });
  // the hood: a shell round her head with an oval left open for the whole face, brow to under the chin
  const ball = new SphereGeometry(1, 72, 52), at = ball.getAttribute('position'), old = ball.getIndex()!, keepI: number[] = [];
  const open = (i: number) => { const x = at.getX(i), y = at.getY(i), z = at.getZ(i); return z > 0 && (x / HOOD[0]) ** 2 + ((y - HOOD[2]) / HOOD[1]) ** 2 < 1; };
  for (let i = 0; i < old.count; i += 3) { const p = old.getX(i), q = old.getX(i + 1), r = old.getX(i + 2); if (!(open(p) && open(q) && open(r))) keepI.push(p, q, r); }
  // the points left inside the opening are drawn out to its edge, so the edge is a clean oval and not a staircase
  for (let i = 0; i < at.count; i++) if (open(i)) { const x = at.getX(i) / HOOD[0], y = (at.getY(i) - HOOD[2]) / HOOD[1], d = Math.hypot(x, y) || 1, nx = (x / d) * HOOD[0], ny = (y / d) * HOOD[1] + HOOD[2]; at.setXYZ(i, nx, ny, Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny))); }
  ball.setIndex(keepI); ball.computeVertexNormals();
  const hood = new Mesh(ball, f); hood.scale.set(HOOD[3], HOOD[4], HOOD[5]); hood.position.set(0, HOOD[6], HOOD[7]); hood.castShadow = true; hood.userData.own = true; head.add(hood); return head;
}
/** The hood's opening (half-width, half-height, centre) on a ball of 1, then the hood's size and where it sits. */
export const HOOD = [0.74, 0.52, -0.31, 0.098, 0.126, 0.126, 1.612, -0.045];
const ramp = (x: number, lo: number, hi: number) => ease((x - lo) / (hi - lo));
type Pull = (x: number, y: number, z: number) => [string, number][];
/**
 * Cloth that hangs on her: a shape made round her as she stands, each point tied to the bones near it, so it swings with her legs
 * and gives with her shoulders instead of standing stiff while she moves inside it.
 */
function cloth(body: SkinnedMesh, g: BufferGeometry, colour: string, pull: Pull): SkinnedMesh {
  const sk = body.skeleton, p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), at = new Map(sk.bones.map((b, i) => [b.name, i])), v = new Vector3();
  const any = sk.bones.findIndex((b) => b.name === 'Bip01_Spine1'), back = new Matrix4().multiplyMatrices(sk.bones[any].matrixWorld, sk.boneInverses[any]).multiply(body.bindMatrix).invert();
  for (let i = 0; i < n; i++) {
    const ties = pull(p.getX(i), p.getY(i), p.getZ(i)).filter(([b, w]) => w > 0.001 && at.has(b)).slice(0, 4), sum = ties.reduce((a, [, w]) => a + w, 0) || 1;
    ties.forEach(([b, w], j) => { si[i * 4 + j] = at.get(b)!; sw[i * 4 + j] = w / sum; }); v.fromBufferAttribute(p, i).applyMatrix4(back); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('skinIndex', new BufferAttribute(si, 4)); g.setAttribute('skinWeight', new BufferAttribute(sw, 4)); g.computeVertexNormals();
  const m = new SkinnedMesh(g, new MeshStandardMaterial({ color: colour, roughness: 0.94, side: DoubleSide })); body.updateWorldMatrix(true, false); m.bind(sk, body.bindMatrix); m.castShadow = true; m.frustumCulled = false; m.userData.own = true; return m;
}
/** A shape drawn round her, ring by ring from the top: `at` gives the point for how far down and how far round. */
function rings(down: number, about: number, at: (v: number, a: number, o: Vector3) => void): BufferGeometry {
  const pos: number[] = [], idx: number[] = [], o = new Vector3();
  for (let i = 0; i <= down; i++) for (let j = 0; j < about; j++) { at(i / down, (j / about) * Math.PI * 2, o); pos.push(o.x, o.y, o.z); }
  for (let i = 0; i < down; i++) for (let j = 0; j < about; j++) { const a = i * about + j, b = i * about + ((j + 1) % about); idx.push(a, a + about, b, b, a + about, b + about); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
/** The scarf's loose end: round the neck, over the shoulders, longer in front, with folds that deepen towards the hem. */
function scarf(): BufferGeometry {
  return rings(26, 96, (v, a, o) => {
    const front = Math.max(0, Math.cos(a)), side = Math.abs(Math.sin(a)), len = 0.2 + 0.09 * front - 0.05 * side, r = 0.06 + 0.02 * v + 0.112 * ramp(v, 0.16, 0.86), fold = (Math.sin(a * 9 + v * 2.2) * 0.5 + Math.sin(a * 14 + 1.3) * 0.5) * 0.007 * ramp(v, 0.15, 1);
    o.set(Math.sin(a) * (r * 1.02 + fold), 1.525 - len * v * (0.6 + 0.4 * v), Math.cos(a) * (r * 0.68 + fold) - 0.034 + 0.03 * front * v);
  });
}
const drapes: Pull = (x, y) => { const up = ramp(y, 1.44, 1.53), arm = ramp(Math.abs(x), 0.1, 0.19) * 0.35; return [['Bip01_Neck', up], ['Bip01_Spine2', (1 - up) * (1 - arm)], [x > 0 ? 'Bip01_L_Clavicle' : 'Bip01_R_Clavicle', (1 - up) * arm]]; };
/** A long top's skirt: from the waist, over the hips, to the thigh or knee, in soft folds. */
function tunic(to: number): BufferGeometry {
  const at: [number, number][] = [[1.17, 0.121], [1.1, 0.137], [0.98, 0.18], [0.9, 0.2], [0.75, 0.222], [0.4, 0.255]];
  const wide = (y: number) => { for (let i = 1; i < at.length; i++) if (y >= at[i][0]) { const [y0, r0] = at[i - 1], [y1, r1] = at[i]; return r0 + ((r1 - r0) * (y0 - y)) / (y0 - y1); } return at[at.length - 1][1]; };
  return rings(34, 88, (v, a, o) => { const y = 1.17 + (to - 1.17) * v, r = wide(y), fold = (Math.sin(a * 8 + 0.6) * 0.6 + Math.sin(a * 13) * 0.4) * 0.009 * ramp(v, 0.25, 1); o.set(Math.sin(a) * (r + fold), y, Math.cos(a) * (r * 0.8 + fold) - 0.014); });
}
const hangs: Pull = (x, y) => { const leg = (1 - ramp(y, 0.64, 0.96)) * 0.92, left = ramp(x, -0.1, 0.1); return [['Bip01_Spine1', ramp(y, 1.02, 1.14)], ['Bip01_Spine', (1 - ramp(y, 1.02, 1.14)) * (1 - leg)], ['Bip01_L_Thigh', leg * left], ['Bip01_R_Thigh', leg * (1 - left)]]; };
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

export function build(w: Who): Rig {
  const man = w.look === 'man' && !!him, k = man ? him! : kit!, cut = CUT[w.look] ?? CUT.athleisure, [top, bottom] = w.look === 'mother' ? MOTHER : man ? MAN : TINT[w.tint ?? ''] ?? PLAIN;
  const skin = SKIN[w.skin ?? ''] ?? SKIN.s3, veiled = w.hair === 'hijab', plain = top === 'print' ? '#D9245F' : top;
  const own = w.hair === 'ponytail' || w.hair === 'braid';
  const root = new Group(), spin = new Group(), chest = new Group(), she = copy(k.scene) as Group; root.add(spin); spin.add(chest); chest.add(she);
  she.scale.setScalar(k.scale); she.position.y = k.lift;
  const mats: Record<string, Material> = man ? {
    m021_body: new MeshStandardMaterial({ map: keep(`mb|${skin}|${top}|${bottom}`, () => manBody(skin, top, bottom)), roughness: 0.8, normalMap: k.bumpBody, normalScale: BUMP }),
    m021_head: new MeshStandardMaterial({ map: keep(`mf|${skin}|${top}`, () => manFace(skin, top)), roughness: 0.64, normalMap: k.bumpHead, normalScale: BUMP }),
  } : {
    body: new MeshStandardMaterial({ map: keep(`b|${skin}|${top}|${bottom}|${cut.sleeve}|${cut.neck}`, () => bodySheet(skin, top, bottom, cut.sleeve, cut.neck)), roughness: 0.78, normalMap: k.bumpBody, normalScale: BUMP }),
    head: new MeshStandardMaterial({ map: keep(`f|${skin}`, () => faceSheet(skin)), roughness: 0.62, normalMap: k.bumpHead, normalScale: BUMP }),
    opacity: new MeshStandardMaterial({ map: k.hair, alphaMap: own ? k.strands : k.lashes, alphaTest: 0.3, side: DoubleSide, roughness: 0.6 }),
  };
  const fallback = man ? mats.m021_body : mats.body, face = new Map<string, Vector3>(), shells = man ? ['tee', 'joggers'] : w.look === 'athleisure' ? ['boxy'] : [], worn: [SkinnedMesh, BufferGeometry, string][] = [];
  const bones: Record<string, Bone> = {}; let worn0: SkinnedMesh | null = null;
  she.traverse((n) => {
    const m = n as SkinnedMesh;
    if (m.isSkinnedMesh) { worn0 = m; m.material = Array.isArray(m.material) ? m.material.map((x) => mats[x.name] ?? fallback) : mats[(m.material as Material).name] ?? fallback; m.castShadow = true; m.frustumCulled = false; for (const sh of shells) { const cut = k.shells.get(m.geometry)?.[sh]; if (cut) worn.push([m, cut, sh]); } if (!own || man) m.geometry = k.bare.get(m.geometry) ?? m.geometry; }
    if ((n as Bone).isBone || n.name === 'Bip01') { bones[n.name] = n as Bone;   // the root is not one of the skin's own bones, but it carries her lean and turn
      if (FACE.test(n.name)) face.set(n.name, n.position.clone()); }
  });
  for (const [m, cut, sh] of worn) { const c = new SkinnedMesh(cut, new MeshStandardMaterial({ color: sh === 'joggers' ? bottom : plain, roughness: 0.94, side: DoubleSide })); c.userData.shell = sh; c.bind(m.skeleton, m.bindMatrix); c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); c.castShadow = true; c.frustumCulled = false; m.parent!.add(c); }
  if (man) { root.updateMatrixWorld(true); for (const s of ['L', 'R'] as const) { const t = trainer(s, '#C9CCD6'); const b = bones[`Bip01_${s}_Foot`], at = b.getWorldPosition(new Vector3()), toe = bones[`Bip01_${s}_Toe0`].getWorldPosition(new Vector3()).sub(at); t.scale.setScalar(1.17); t.rotation.y = Math.atan2(toe.x, toe.z) - (t.userData.turn as number); t.position.set(at.x, 0, at.z); chest.add(t); t.updateMatrixWorld(true); b.attach(t); } const c = collar(plain), n = bones.Bip01_Neck.getWorldPosition(new Vector3()); c.position.copy(chest.worldToLocal(n)); chest.add(c); c.updateMatrixWorld(true); bones.Bip01_Spine2.attach(c); }
  else {
    // what she wears besides her painted clothes goes on her bones, so it moves when she does: hair and hood on the head, cloth on the body
    root.updateMatrixWorld(true);
    const e = veiled ? hood(plain) : extra(w.hair); if (e) { chest.add(e); e.updateMatrixWorld(true); bones.Bip01_Head.attach(e); }
    const m = worn0; if (m) { if (veiled) chest.add(cloth(m, scarf(), plain, drapes)); if (cut.tunic) chest.add(cloth(m, tunic(cut.tunic), plain, hangs)); }
  }
  return { P: blank(), T: blank(), F: blank(), was: '', wasAt: -1e9, aw: 0, armsWas: '', she, clip: '', clipAt: 0, arms: '', seed: Math.random() * 9, tk: 0, waveAt: -1e9, k, wv: 0, talking: false, talkUntil: -1e9, askAt: -1e9, asking: 0, mouth: 0, yesAt: -1e9, tilt: 0, custom: null, move: '', moveAt: -1e9, moveFor: 0, joy: 0.3, joyTo: 0.3, cheerUntil: -1e9, face, prop: null, root, spin, chest, bones, pose: 'idle', a: [...POSE.idle], go: 0, walk: 0, gs: { L: 0, R: 0 }, hold: 0, stride: 0, waveUntil: -1e9, look: 0, nod: 0, glance: -1e9, yaw: 0, yawNow: 0, push: 0, vel: 0, spun: 0, hopAt: -1e9, x: 0, z: 0 };
}
/** Where the arms should be, as angles from hanging straight down: [left shoulder, right shoulder, left elbow, right elbow]. */
export const WAVE = [0.03, 0.065, 0.15, 0.22, 0.15, 1];
const POSE: Record<Pose, number[]> = { idle: [-0.17, 0.17, -0.08, 0.08], wave: [-0.17, 0.17, -0.08, 0.08], cheer: [-2.3, 2.3, -0.62, 0.62] };
const Z = new Vector3(0, 0, 1), qa = new Quaternion(), qb = new Quaternion(), qw = new Quaternion();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), qx = new Quaternion(), qy = new Quaternion(), SPEED = 0.96;   // metres a second down the aisle
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3(), v6 = new Vector3(), v7 = new Vector3();
const qU = new Quaternion(), qF = new Quaternion(), qd = new Quaternion(), qi = new Quaternion(), HOLD = new Vector3(0, 1.03, 0.3);
/**
 * One hand goes to a point in front of her (P, in her own space, metres): the shoulder and elbow are worked out so the wrist
 * lands there. g: 0 not at all, 1 fully. fist: how far the hand turns palm-down and closes, as round a bar. wide: how far out the elbow points.
 */
function reach(r: Rig, s: 'L' | 'R', g: number, P: Vector3, fist = 1, wide = 0.5, palm = 0) {
  const A = r.k.arms[s], U = r.bones[`Bip01_${s}_UpperArm`], F = r.bones[`Bip01_${s}_Forearm`], Hd = r.bones[`Bip01_${s}_Hand`]; if (!U || !F || !Hd) return;
  if (g < 0.002) { Hd.quaternion.copy(A.lH); for (const x of A.fingers) r.bones[x.name]?.quaternion.copy(x.local).slerp(x.grip, 0.26); return; }   // a hand at rest curls a little
  const dir = v2.copy(P).sub(A.S); let d = dir.length(); dir.divideScalar(d); d = Math.min(d, (A.L1 + A.L2) * 0.995);
  const a = (A.L1 * A.L1 - A.L2 * A.L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A.L1 * A.L1 - a * a));
  const pole = v3.set(A.out * wide, -1, -0.3); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  const up = v4.copy(dir).multiplyScalar(a).addScaledVector(pole, h), fore = v5.copy(dir).multiplyScalar(d).sub(up).normalize(); up.normalize();
  qU.setFromUnitVectors(A.up, up).multiply(A.qU); qd.setFromUnitVectors(A.fore, fore);
  // the forearm takes part of the turn of the wrist, so the wrist does not pinch
  const cur = v6.copy(A.lat).applyQuaternion(qd); cur.addScaledVector(fore, -cur.dot(fore)).normalize();
  const want = v3.set(A.out, 0, 0); want.addScaledVector(fore, -want.dot(fore)).normalize();
  const twist = Math.atan2(fore.dot(v7.crossVectors(cur, want)), cur.dot(want));
  qF.setFromAxisAngle(fore, twist * Math.min(1, 0.55 * fist + palm)).multiply(qd).multiply(A.qF);
  U.quaternion.slerp(qi.copy(A.qC).invert().multiply(qU), g);
  F.quaternion.slerp(qi.copy(qU).invert().multiply(qF), g);
  Hd.quaternion.copy(A.lH).slerp(qi.copy(qF).invert().multiply(A.wH), g * fist);
  for (const x of A.fingers) { const b = r.bones[x.name]; if (b) b.quaternion.copy(x.local).slerp(x.grip, g * fist + (1 - fist) * 0.06); }
}
/** Turn one bone by a turn given in her own space, on top of how it was made. */
function turnBone(r: Rig, name: string, q: Quaternion) {
  const b = r.bones[name], k = r.k; if (!b) return;
  qw.copy(q).multiply(k.rest.get(name)!); b.quaternion.copy(qb.copy(k.rest.get(`${name}^`)!).invert()).multiply(qw);
}
/** One leg put where it should be: the thigh forward and out to the side, the knee bent, the foot kept level (plus `toe`, toes down). */
export function legTo(r: Rig, s: 'L' | 'R', fwd: number, out: number, knee: number, toe = 0, yaw = 0) {
  const k = r.k, T = r.bones[`Bip01_${s}_Thigh`], C = r.bones[`Bip01_${s}_Calf`], Ft = r.bones[`Bip01_${s}_Foot`]; if (!T || !C) return;
  const side = qy.setFromAxisAngle(Y, yaw * k.side[s]).multiply(qi.setFromAxisAngle(Z, out * k.side[s]));
  qw.copy(side).multiply(qx.setFromAxisAngle(X, -fwd)).multiply(k.rest.get(T.name)!);
  T.quaternion.copy(qb.copy(k.rest.get(`${T.name}^`)!).invert()).multiply(qw);
  qd.copy(side).multiply(qx.setFromAxisAngle(X, knee - fwd)).multiply(k.rest.get(C.name)!);
  C.quaternion.copy(qw.invert()).multiply(qd);
  if (Ft) { qw.copy(qx.setFromAxisAngle(X, toe)).multiply(k.rest.get(Ft.name)!); Ft.quaternion.copy(qd.invert()).multiply(qw); }
}
/** Her face: the corners of the mouth lift into a smile, the brows rise with it, and she blinks. */
function expression(r: Rig, t: number, f: number) {
  r.joy += (r.joyTo - r.joy) * Math.min(1, f * 0.5); const k = r.k, j = r.joy, bl = t % 3.7 < 0.13 ? Math.sin(((t % 3.7) / 0.13) * Math.PI) : 0;
  // talking: the jaw and lower lip work in uneven syllables, the brows lift with the question
  const want = r.talking ? (0.5 + 0.5 * Math.sin(t * 21)) * (0.35 + 0.65 * Math.abs(Math.sin(t * 6.3 + 1))) : 0; r.mouth += (want - r.mouth) * Math.min(1, f * 2.2); const o = r.mouth, ask = r.asking;
  for (const [name, base] of r.face) {
    const b = r.bones[name]; if (!b) continue; const right = name[6] === 'R' ? -k.side.L : name[6] === 'L' ? k.side.L : 0;
    if (name.includes('MouthCorner')) v1.set(right * 0.0034 * j, 0.0046 * j, -0.0012 * j);
    else if (name.includes('Cheek')) v1.set(0, 0.002 * j, 0.001 * j);
    else if (name.includes('Eyebrow')) v1.set(0, 0.0022 * Math.max(0, j - 0.3) + 0.0026 * ask * (name.includes('Outer') ? 0.5 : 1), 0);
    else if (name.includes('MJaw')) v1.set(0, -0.0075 * o, 0.0012 * o);
    else if (name.includes('Bottom')) v1.set(0, -0.0052 * o, 0);
    else v1.set(0, -0.0085 * bl - 0.0012 * j, 0);
    b.position.copy(base).add(v1.applyQuaternion(qi.copy(k.rest.get(`${name}^`)!).invert()).divideScalar(k.scale));
  }
}

// ---------------- moves: what she does when an answer calls for it ----------------
function ease(x: number) { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); }
/** A hand to a point given for a woman of her height: x out to that hand's side, y up, z forward. */
function hand(r: Rig, s: 'L' | 'R', x: number, y: number, z: number, fist = 0, wide = 0.9) { const m = r.k.tall / HEIGHT; reach(r, s, 1, v1.set(r.k.arms[s].out * x * m, y * m, z * m), fist, wide); }
const bend = (r: Rig, yaw: number, roll: number, pitch = 0) => turnBone(r, 'Bip01_Spine1', qa.setFromAxisAngle(Y, yaw).multiply(qU.setFromAxisAngle(Z, roll)).multiply(qF.setFromAxisAngle(X, pitch)));
/**
 * Each move is drawn from where she is in it (u, 0 to 1), how far in she is (e, easing in and out) and the clock (t).
 * They move her chest, spine, arms and legs; the trolley stays where it is and she takes hold of it again afterwards.
 */
/** Point a hand: which way its fingers go, and which way it runs from first finger to little finger. */
function point(r: Rig, s: 'L' | 'R', f: Vector3, lat: Vector3, g = 1) {
  const A = r.k.arms[s], H = r.bones[`Bip01_${s}_Hand`]; if (!H) return; f.normalize(); lat.addScaledVector(f, -lat.dot(f)).normalize();
  const of = (a: Vector3, b: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(b, new Vector3().crossVectors(a, b), a)), f0 = new Vector3(0, -0.28, 0.96).normalize();
  const want = of(f, lat).multiply(of(f0, new Vector3(A.out, 0, 0)).invert()).multiply(A.wH); r.chest.updateWorldMatrix(true, true); H.quaternion.slerp(room(r, H.parent!, new Quaternion()).invert().multiply(want), g);
}
/** Palms together, fingers up: at the heart, or overhead. */
const together = (r: Rig, y: number, z: number, wide: number) => { for (const s of ['L', 'R'] as const) { hand(r, s, 0.034, y, z, 0, wide); point(r, s, new Vector3(0, 1, 0.16), new Vector3(0, 0, 1)); } };
const MOVES: Record<string, { ms: number; do: (r: Rig, u: number, e: number, t: number) => void }> = {
  // dance: hips and shoulders to a beat, hands trading places overhead, then a full turn
  dance: { ms: 3200, do: (r, u, e, t) => {
    const b = t * 9.4, sway = Math.sin(b / 2), turn = ease((u - 0.56) / 0.3) * Math.PI * 2;
    r.chest.position.x = sway * 0.045 * e; r.chest.position.y = -Math.abs(Math.sin(b)) * 0.028 * e; r.chest.rotation.y = turn; bend(r, sway * 0.22 * e, -sway * 0.1 * e);
    hand(r, 'L', 0.2 + 0.1 * sway, 1.5 + 0.34 * sway * e, 0.16); hand(r, 'R', 0.2 - 0.1 * sway, 1.5 - 0.34 * sway * e, 0.16);
    legTo(r, 'L', 0.1 * e * Math.max(0, sway), 0.05 * e, 0.3 * e * Math.max(0, sway)); legTo(r, 'R', 0.1 * e * Math.max(0, -sway), 0.05 * e, 0.3 * e * Math.max(0, -sway));
  } },
  // yoga: the tree, palms together overhead, one foot up against the other leg
  yoga: { ms: 3400, do: (r, _u, e, t) => {
    r.chest.position.x = Math.sin(t * 1.3) * 0.006 * e; const up = 1.3 + 0.7 * e;
    together(r, up - 0.06, 0.1 - 0.06 * e, 1.2);
    legTo(r, 'L', 0, 0, 0); legTo(r, 'R', 0.86 * e, 0, 2.3 * e, 0.6 * e, 1.4 * e);
  } },
  // a run on the spot: high knees, fists pumping
  run: { ms: 2600, do: (r, _u, e, t) => {
    const q = t * 10.5, a = Math.max(0, Math.sin(q)), c = Math.max(0, -Math.sin(q));
    r.chest.position.y = Math.abs(Math.sin(q)) * 0.035 * e; bend(r, Math.sin(q) * 0.12 * e, 0, 0.1 * e);
    legTo(r, 'L', a * 0.95 * e, 0, a * 1.5 * e, 0.3 * a * e); legTo(r, 'R', c * 0.95 * e, 0, c * 1.5 * e, 0.3 * c * e);
    hand(r, 'L', 0.2, 1.13 + 0.14 * c * e, 0.16 + 0.16 * c * e, 1, 0.4); hand(r, 'R', 0.2, 1.13 + 0.14 * a * e, 0.16 + 0.16 * a * e, 1, 0.4);
  } },
  // strength: two squats, arms out in front
  squat: { ms: 3000, do: (r, u, e) => {
    const d = Math.sin(u * Math.PI * 2) ** 2 * (u < 0.98 ? 1 : 0), a = d * 1.0;
    r.chest.position.y = -r.k.leg * (1 - Math.cos(a)) * 0.98; bend(r, 0, 0, a * 0.42);
    legTo(r, 'L', a, 0.16 * e, a * 2); legTo(r, 'R', a, 0.16 * e, a * 2);
    hand(r, 'L', 0.17, 1.32 + 0.05 * d, 0.3 + 0.2 * e, 0, 0.5); hand(r, 'R', 0.17, 1.32 + 0.05 * d, 0.3 + 0.2 * e, 0, 0.5);
  } },
  // weights: two presses overhead, fists closed
  press: { ms: 3000, do: (r, u, e) => {
    const d = Math.sin(u * Math.PI * 2) ** 2, y = 1.44 + 0.52 * d * e;
    hand(r, 'L', 0.27 - 0.06 * d, y, 0.1, 1, 1.4); hand(r, 'R', 0.27 - 0.06 * d, y, 0.1, 1, 1.4);
    legTo(r, 'L', 0, 0.1 * e, 0.12 * (1 - d) * e); legTo(r, 'R', 0, 0.1 * e, 0.12 * (1 - d) * e); r.chest.position.y = -0.012 * (1 - d) * e;
  } },
  // a home workout: star jumps
  jacks: { ms: 2800, do: (r, u, e) => {
    const d = Math.sin(u * Math.PI * 3) ** 2, a = 0.35 + 2.5 * d * e;
    r.chest.position.y = Math.sin(u * Math.PI * 6) ** 2 * 0.05 * e;
    hand(r, 'L', Math.sin(a) * 0.62 + 0.1, 1.4 - Math.cos(a) * 0.6, 0.04, 0, 1.4); hand(r, 'R', Math.sin(a) * 0.62 + 0.1, 1.4 - Math.cos(a) * 0.6, 0.04, 0, 1.4);
    legTo(r, 'L', 0, 0.36 * d * e, 0.08 * e); legTo(r, 'R', 0, 0.36 * d * e, 0.08 * e);
  } },
  // Pilates: a long reach over to one side and back
  stretch: { ms: 3200, do: (r, u, e) => {
    const d = Math.sin(u * Math.PI) ** 2 * e; bend(r, 0, 0.34 * d * r.k.side.L); r.chest.position.x = -0.03 * d * r.k.side.L;
    hand(r, 'L', 0.06 - 0.2 * d, 1.5 + 0.48 * d, 0.03, 0, 1.3); hand(r, 'R', 0.2, 1.02, 0.08, 0, 1.0);
  } },
  // a sport: one big forehand
  swing: { ms: 2400, do: (r, u, e) => {
    const d = ease((u - 0.3) / 0.28), back = ease(u / 0.28) * (1 - d);
    r.chest.rotation.y = (-0.75 * back + 0.85 * d) * e * -r.k.side.R; bend(r, 0, 0, 0.12 * e);
    hand(r, 'R', 0.5 - 0.62 * d + 0.1 * back, 1.02 + 0.46 * d, -0.12 + 0.56 * d, 1, 0.8); hand(r, 'L', 0.22, 1.18, 0.24, 0, 0.7);
    legTo(r, 'L', 0.16 * e, 0.12 * e, 0.3 * e); legTo(r, 'R', -0.14 * e, 0.14 * e, 0.2 * e);
  } },
  // delight: a jump with both hands in the air
  cheer: { ms: 1700, do: (r, u, e) => {
    const j = Math.sin(Math.min(1, u * 1.25) * Math.PI); r.chest.position.y = Math.max(0, j) * 0.15 - 0.03 * e * (1 - j);
    hand(r, 'L', 0.3, 1.5 + 0.48 * e, 0.06, 0, 1.4); hand(r, 'R', 0.3, 1.5 + 0.48 * e, 0.06, 0, 1.4);
    legTo(r, 'L', 0.2 * j, 0.06, 0.6 * j, 0.5 * j); legTo(r, 'R', 0.05 * j, 0.06, 0.9 * j, 0.5 * j);
  } },
  // well done: she claps (recorded, like the dance, the run, the stretch, the cheer, the shrug and the thinking)
  clap: { ms: 3000, do: (r) => { r.nod = 0; } },
  // "who knows": shoulders up, palms out
  shrug: { ms: 1700, do: (r, _u, e) => { hand(r, 'L', 0.4, 1.1 + 0.08 * e, 0.2, 0, 0.3); hand(r, 'R', 0.4, 1.1 + 0.08 * e, 0.2, 0, 0.3); r.chest.position.y = 0.012 * e; bend(r, 0, 0.05 * e); } },
  // thinking it over: a hand to the chin, weight on one leg
  think: { ms: 2200, do: (r, _u, e) => { hand(r, 'R', -0.01, 1.4, 0.13 + 0.01 * e, 0.2, 0.15); hand(r, 'L', -0.08, 1.14, 0.17, 0, 0.5); bend(r, 0, 0.05 * e * r.k.side.L); r.chest.position.x = 0.02 * e * r.k.side.L; r.nod = 0.1 * e; } },
  // a hand on the heart: something kind was said
  heart: { ms: 2000, do: (r, _u, e) => { hand(r, 'R', 0.075, 1.27, 0.15, 0, 0.7); hand(r, 'L', 0.09, 1.23, 0.18, 0, 0.7); for (const s of ['L', 'R'] as const) point(r, s, new Vector3(-r.k.arms[s].out, 0.32, 0.12), new Vector3(0, -1, 0)); r.nod = 0.16 * e; } },
  // her phone: she takes it out and reads it (recorded; the phone itself is put in her hand by `handset`)
  phone: { ms: 3000, do: (r) => { r.nod = 0; } },
  // his: a fist pumped twice
  fist: { ms: 1800, do: (r, u, e) => { const d = Math.sin(u * Math.PI * 2) ** 2; hand(r, 'R', 0.24, 1.22 + 0.56 * d * e, 0.24 - 0.1 * d, 1, 0.7); hand(r, 'L', 0.3, 1.0, 0.1, 1, 0.9); r.chest.position.y = -0.03 * (1 - d) * e; legTo(r, 'L', 0.06 * e, 0.09, 0.16 * (1 - d) * e, 0, 0.16); legTo(r, 'R', -0.04 * e, 0.09, 0.14 * (1 - d) * e, 0, 0.16); r.nod = -0.1 * d * e; } },
  // his: both arms up and bent, showing off
  flex: { ms: 2400, do: (r, u, e, t) => { const d = 0.5 + 0.5 * Math.sin(t * 6); hand(r, 'L', 0.33 - 0.04 * d, 1.66 + 0.03 * d, 0.02, 1, 2.2); hand(r, 'R', 0.33 - 0.04 * d, 1.66 + 0.03 * d, 0.02, 1, 2.2); bend(r, Math.sin(u * Math.PI * 2) * 0.16 * e, 0, -0.06 * e); legTo(r, 'L', 0, 0.12 * e, 0.06 * e, 0, 0.2); legTo(r, 'R', 0, 0.12 * e, 0.06 * e, 0, 0.2); } },
  // his: a fist tapped on the chest, twice
  tap: { ms: 1800, do: (r, u, e) => { const d = Math.abs(Math.sin(u * Math.PI * 2)); hand(r, 'R', -0.03, 1.38, 0.2 - 0.06 * d * e, 1, 0.5); r.nod = 0.14 * e; } },
  // his: two fingers off the brow
  salute: { ms: 1700, do: (r, u, e) => { const d = ease((u - 0.45) / 0.2); hand(r, 'R', 0.13 + 0.22 * d, 1.69 - 0.06 * d, 0.12 + 0.12 * d, 0, 1.0); r.nod = -0.08 * e; r.look = 0.1 * e; } },
  // palms together: hello
  namaste: { ms: 2000, do: (r, _u, e) => { together(r, 1.21, 0.19, 1); r.nod = 0.2 * e; } },
};
/** What he does where she would do something else. */
const HIS: Record<string, string> = { heart: 'tap', namaste: 'salute' };
export type Move = 'clap' | 'fist' | 'flex' | 'tap' | 'salute' | 'dance' | 'yoga' | 'run' | 'squat' | 'press' | 'jacks' | 'stretch' | 'swing' | 'cheer' | 'shrug' | 'think' | 'heart' | 'phone' | 'namaste';

/** What each wants to do, as recorded: hers and his. `arms` ones leave the legs to whatever they were doing. */
const both = (n: string) => ({ she: `f_${n}`, he: `m_${n}` });
const TAKES: Partial<Record<string, { she: string; he: string }>> = { dance: both('dance'), run: both('run'), stretch: both('stretch'), cheer: both('cheer'), think: both('think'), clap: both('clap'), shrug: both('shrug'), phone: { she: 'f_text', he: 'f_text' } };
/** How long a move takes: as long as the person who was recorded took. */
function lasts(man: boolean, what: string): number { const t = TAKES[what], c = t && clip(man ? t.he : t.she); return c ? (c.loop ? 3400 : c.sec * 1000) : MOVES[what].ms; }
/** Put the pose on the bones, and set her down so her lower foot is on the floor (`lift`: how far off it she is meant to be). */
function wear(r: Rig, P: Shape3, lift: number) {
  for (let n = 0; n < BONES.length; n++) { const b = r.bones[BONES[n]]; if (!b) continue; b.quaternion.fromArray(P.q, n * 4); if (n === 0) b.quaternion.premultiply(qi.copy(r.k.rest.get('Bip01^')!).invert()); }
  r.chest.position.set(P.x, 0, P.z); r.chest.updateWorldMatrix(true, true); r.chest.position.y = lift - lowest(r); r.chest.updateWorldMatrix(false, true);
}
function lowest(r: Rig): number {
  let low = 9; for (const s of ['L', 'R']) for (const j of ['Foot', 'Toe0']) { const b = r.bones[`Bip01_${s}_${j}`]; if (b) low = Math.min(low, r.chest.worldToLocal(b.getWorldPosition(v1)).y - r.k.sole[j]); } return low;
}
/** What makes a man's bearing over and above his own recordings: feet planted wider, chest up, arms carried away from the ribs. */
function manly(r: Rig, walk: number, g: number) {
  const about = (n: string, ax: Vector3, a: number) => { const b = r.bones[n]; if (!b || Math.abs(a) < 1e-4) return; room(r, b.parent!, qd); b.quaternion.premultiply(qF.copy(qd).invert().multiply(qa.setFromAxisAngle(ax, a)).multiply(qd)); b.updateMatrixWorld(true); };
  about('Bip01_Spine1', X, -0.05 * g); about('Bip01_Neck', X, 0.04 * g);
  for (const s of ['L', 'R'] as const) { const o = r.k.side[s], still = 1 - Math.min(1, walk); about(`Bip01_${s}_Thigh`, Z, o * (0.05 * still + 0.018) * g); about(`Bip01_${s}_Foot`, Z, -o * (0.05 * still + 0.018) * g); about(`Bip01_${s}_UpperArm`, Z, o * 0.11 * g); about(`Bip01_${s}_Forearm`, Z, -o * 0.05 * g); }
}
/** How she stands this instant: the recordings that are playing, blended, then her hands on what she is holding, her head and her face. */
export function settle(r: Rig, t: number, f: number, frozen = false, now = 0, bar = HOLD) {
  const k = r.k, man = k.man, who = man ? 'm' : 'f', P = r.P, T = r.T, tt = frozen ? 1 : t + r.seed;
  const mv = r.move ? MOVES[r.move] : null, u = mv ? (now - r.moveAt) / r.moveFor : 1, moving = !!mv && u < 1, e = moving ? ease(Math.min((u * r.moveFor) / 380, ((1 - u) * r.moveFor) / 420)) : 0;
  if (mv && !moving) { r.move = ''; if (r.prop) r.prop.visible = false; }
  const left: 'L' | 'R' = 'R', right: 'L' | 'R' = 'L';
  r.walk += ((moving ? 0 : r.go) - r.walk) * f * 0.45; const w = frozen ? 0 : r.walk;
  // standing, or whatever longer scene she is in; walking over it by how fast she goes
  if (r.clip !== r.was) { if (r.wasAt > -1e8) same(P, r.F); r.was = r.clip; r.wasAt = r.wasAt > -1e8 ? t : -1e7; } else if (r.wasAt < -1e8) r.wasAt = -1e7;
  sample(r.clip || `${who}_idle`, r.clip ? t - r.clipAt : tt, P); const since0 = (t - r.wasAt) / 0.4; if (since0 >= 0 && since0 < 1) { same(P, T); same(r.F, P); mix(P, T, ease(since0)); }
  if (r.arms) r.armsWas = r.arms; r.aw += ((r.arms ? 1 : 0) - r.aw) * Math.min(1, f * 0.35); if (r.aw > 0.01 && r.armsWas) { sample(r.armsWas, tt, T); mix(P, T, r.aw, upper); }
  if (w > 0.01) { const c = `${who}_walk`; sample(c, (r.stride / (Math.PI * 2)) * clip(c)!.sec, T); mix(P, T, ease(w)); }
  // saying something: her arms and head talk
  r.talking = now < r.talkUntil && !moving; r.tk += ((r.talking && r.pose === 'idle' ? 1 : 0) - r.tk) * Math.min(1, f * 0.55); r.asking = r.tk;
  if (r.tk > 0.01) { sample(`${who}_talk`, 1 + Math.max(0, (now - r.askAt) / 1000), T); mix(P, T, r.tk, upper); }
  // a wave: once, then she stands a while before she does it again
  const waving = now < r.waveUntil || r.pose === 'wave', W = `${who}_wave`, wl = clip(W)!.sec; if (waving && now - r.waveAt > (r.pose === 'wave' ? wl * 1000 + 3800 : wl * 1000)) r.waveAt = now;
  const ws = (now - r.waveAt) / 1000; r.wv = frozen ? (r.pose === 'wave' ? 1 : 0) : ws < wl ? ease(Math.min(ws / 0.35, (wl - ws) / 0.45)) : 0;
  if (r.wv > 0.01) { sample(W, frozen ? wl * 0.45 : ws, T); mix(P, T, r.wv, w > 0.1 || r.hold ? upper : undefined); }
  if (r.pose === 'cheer') { sample(`${who}_cheer`, frozen ? 0.7 : (tt % clip(`${who}_cheer`)!.sec), T); mix(P, T, 1); }
  const take = moving ? TAKES[r.move] : undefined; if (take) { sample(man ? take.he : take.she, (u * r.moveFor) / 1000, T); mix(P, T, e, man && r.move === 'phone' ? upper : undefined); }   // he reads his phone standing his own way
  r.chest.rotation.set(0, 0, 0); wear(r, P, P.y);
  if (moving && !take) {
    // a move nobody recorded for us (a yoga tree, a squat): worked out, then blended in like the rest
    for (const n in k.stand) r.bones[n]?.quaternion.copy(k.stand[n]); r.chest.position.set(0, 0, 0); for (const s of ['L', 'R'] as const) hand(r, s, 0.205, 0.87, 0.05, 0, 0.35); mv!.do(r, u, 1, t);
    const turn = r.chest.rotation.y; r.chest.rotation.y = 0; T.x = r.chest.position.x; T.z = r.chest.position.z; T.y = 0;
    for (let n = 0; n < BONES.length; n++) { const b = r.bones[BONES[n]]; if (!b) continue; qa.copy(b.quaternion); if (n === 0) qa.premultiply(k.rest.get('Bip01^')!); qa.toArray(T.q, n * 4); }
    const y = r.chest.position.y; r.chest.position.y = 0; r.chest.updateWorldMatrix(true, true); const air = Math.max(0, y + lowest(r));
    mix(P, T, e); wear(r, P, P.y + air * e); r.chest.rotation.y = turn * e; r.chest.updateWorldMatrix(false, true);
  }
  if (man) manly(r, w * (moving ? 0 : 1), moving ? 1 - e : 1);
  // her hands on the trolley (or a wheel): one lets go to talk or wave; he often pushes it one-handed and lets the other arm swing
  const easy = man && !frozen && w > 0.6 && now - r.glance > 1500 && (t + r.seed) % 13 > 5.5;
  const on = r.hold && r.pose !== 'cheer' && !moving ? 1 : 0; r.gs[left] += (on * (1 - Math.max(r.tk > 0.3 && r.talking ? 1 : 0, r.wv > 0.02 ? 1 : 0, easy ? 1 : 0)) - r.gs[left]) * Math.min(1, f * 0.6); r.gs[right] += (on - r.gs[right]) * Math.min(1, f * 0.6);
  for (const s of ['L', 'R'] as const) if (r.gs[s] > 0.004) hold(r, s, ease(r.gs[s]), v4.set(k.arms[s].out * (man ? 0.165 : 0.125), bar.y + 0.046, bar.z - 0.082).clone());
  // her head: at the shelf and then the trolley when something is picked, at you when she asks, a nod to a pick; the rest is in the recording
  const since = (now - r.glance) / 1000, picking = since < 1.1, wantLook = !r.hold || frozen ? 0 : picking ? (since < 0.45 ? 0.6 : 0.05) : man ? -0.2 : -0.28, wantNod = picking && since >= 0.45 ? 0.24 : 0;
  const eye = Math.max(-0.75, Math.min(0.75, -r.yawNow * 0.75)), yes = (now - r.yesAt) / 520;
  r.look += ((moving ? 0 : wantLook * (1 - r.asking) + (r.hold ? eye * r.asking : 0)) - r.look) * Math.min(1, f * 0.5); r.nod += (wantNod + (yes < 1 && yes > 0 ? Math.sin(yes * Math.PI * 2) * 0.15 : 0) - r.nod) * Math.min(1, f * 0.8);
  r.joyTo = moving || now < r.cheerUntil || r.pose !== 'idle' ? (man ? 0.75 : 1) : r.talking ? (man ? 0.35 : 0.62) : man ? 0.12 : 0.3; expression(r, t, f);
  r.custom?.(r, t); carry(r, (r.armsWas === 'f_text' && r.aw > 0.12) || r.clip === 'f_text' || (moving && r.move === 'phone' && e > 0.6));
  for (const [n, part] of [['Bip01_Neck', 0.4], ['Bip01_Head', 0.6]] as const) { const b = r.bones[n]; if (!b) continue; room(r, b.parent!, qd); b.quaternion.premultiply(qF.copy(qd).invert().multiply(qa.setFromAxisAngle(Y, r.look * part)).multiply(qx.setFromAxisAngle(X, r.nod * part)).multiply(qd)); b.updateMatrixWorld(true); }
}
/** A real-looking phone: dark glass in a metal frame, a lit message on the front, three lenses on the back. Its screen faces +z. */
function handset(): Mesh {
  const w = 0.071, h = 0.147, d = 0.008, rr = 0.011, sh = new Shape(); sh.moveTo(-w / 2 + rr, -h / 2); sh.lineTo(w / 2 - rr, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rr); sh.lineTo(w / 2, h / 2 - rr); sh.quadraticCurveTo(w / 2, h / 2, w / 2 - rr, h / 2); sh.lineTo(-w / 2 + rr, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rr); sh.lineTo(-w / 2, -h / 2 + rr); sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rr, -h / 2);
  const g = new ExtrudeGeometry(sh, { depth: d - 0.003, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0015, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -(d - 0.003) / 2);
  const m = new Mesh(g, new MeshStandardMaterial({ color: '#23242A', metalness: 0.7, roughness: 0.32 })); m.castShadow = true; m.userData.own = true;
  const c = document.createElement('canvas'); c.width = 142; c.height = 294; const x = c.getContext('2d')!; const bg = x.createLinearGradient(0, 0, 60, 294); bg.addColorStop(0, '#2A2438'); bg.addColorStop(1, '#141218'); x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, 142, 294, 18); x.fill();
  x.fillStyle = '#F4F2EE'; x.font = '600 30px Archivo, Arial, sans-serif'; x.textAlign = 'center'; x.fillText('6:42', 71, 62); x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.roundRect(10, 96, 122, 52, 12); x.fill(); x.fillStyle = '#F2A6BC'; x.beginPath(); x.roundRect(18, 106, 30, 30, 8); x.fill(); x.fillStyle = '#F4F2EE'; x.fillRect(56, 110, 62, 7); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(56, 124, 48, 6);
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; const face = put(new Mesh(new PlaneGeometry(w - 0.004, h - 0.004), new MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.12, transparent: true })), 0, 0, d / 2 + 0.0004); face.userData.own = true;
  const lens = new CylinderGeometry(0.0055, 0.0055, 0.0025, 16); lens.rotateX(Math.PI / 2); const lm = new MeshStandardMaterial({ color: '#08080A', metalness: 0.4, roughness: 0.08 }); for (const [a, b] of [[0.02, 0.055], [0.02, 0.038], [0.006, 0.0465]]) { const l = put(new Mesh(lens, lm), a, b, -d / 2 - 0.001); l.userData.own = true; m.add(l); }
  m.add(face); return m;
}
const pa = new Vector3(), pb = new Vector3(), pc = new Vector3(), pn = new Vector3(), pu = new Vector3(), pm = new Matrix4();
/** Lay the phone in her right hand: along the fingers, its back on the palm, its screen tipped to her eyes. */
function carry(r: Rig, show: boolean) {
  if (!show) { if (r.prop) r.prop.visible = false; return; }
  if (!r.prop) { r.prop = handset(); r.chest.add(r.prop); } r.prop.visible = true;
  const at = (n: string, o: Vector3) => r.chest.worldToLocal(r.bones[n].getWorldPosition(o));
  at('Bip01_R_Hand', pa); at('Bip01_R_Finger2', pb); at('Bip01_R_Finger1', pc); at('Bip01_R_Finger4', pn); const across = pn.sub(pc).normalize(), along = pu.copy(pb).sub(pa).normalize();
  const palm = new Vector3().crossVectors(along, across).normalize(), eyes = at('Bip01_Head', new Vector3()).add(new Vector3(0, 0.06, 0.06)).sub(pb).normalize(); if (palm.dot(eyes) < 0) palm.negate();
  const mid = pb.clone().addScaledVector(along, 0.025).addScaledVector(palm, 0.021); palm.lerp(eyes, 0.35).normalize(); along.addScaledVector(palm, -along.dot(palm)).normalize();
  r.prop.position.copy(mid); r.prop.quaternion.setFromRotationMatrix(pm.makeBasis(new Vector3().crossVectors(along, palm), along, palm));
}
/** A bone's turn in her own space. */
function room(r: Rig, b: Object3D, out: Quaternion) { r.chest.getWorldQuaternion(qi).invert(); return b.getWorldQuaternion(out).premultiply(qi); }
/** She has walked this many metres: her legs go round by as much as the person recorded covered it in, so her feet do not slide. */
export function step(r: Rig, metres: number) { r.stride += (metres / clip(r.k.man ? 'm_walk' : 'f_walk')!.dist!) * Math.PI * 2; }
export const grab = (r: Rig, s: 'L' | 'R', P: Vector3) => hold(r, s, 1, P);
/** One hand closed round something at P, from wherever the arm is. */
function hold(r: Rig, s: 'L' | 'R', g: number, P: Vector3) {
  const A = r.k.arms[s], n = `Bip01_${s}_`; wristTo(r.chest, r.bones[`${n}UpperArm`], r.bones[`${n}Forearm`], r.bones[`${n}Hand`], P, g, A.out, A.wH, r.k.man ? 1.05 : 0.35);
  for (const x of A.fingers) { const b = r.bones[x.name]; if (b) b.quaternion.slerp(x.grip, g); } r.bones[`${n}UpperArm`].updateMatrixWorld(true);
}

function fade(o: Object3D, opacity: number) { o.traverse((n) => { const m = (n as Mesh).material as MeshStandardMaterial | MeshStandardMaterial[] | undefined; for (const x of m ? (Array.isArray(m) ? m : [m]) : []) { x.transparent = true; x.opacity = opacity; } }); }
/** Free what belongs to this one figure. Her shape and her painted textures are shared, so they stay. */
export function dispose(o: Object3D) { o.traverse((n) => { const m = n as Mesh; if (m.userData.own) m.geometry?.dispose(); const mat = m.material as Material | Material[] | undefined; for (const x of mat ? (Array.isArray(mat) ? mat : [mat]) : []) x.dispose(); }); }

function studio(r: WebGLRenderer, s: Scene, shadows: boolean) {
  r.outputColorSpace = SRGBColorSpace; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const pm = new PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.5; pm.dispose();
  const key = put(new DirectionalLight(0xfff6ea, 2.3), 1.6, 3.6, 2.8); key.target.position.set(0, 0.9, 0); s.add(key, key.target);
  if (shadows) { r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap; key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0006; const c = key.shadow.camera; c.left = -1.8; c.right = 1.8; c.top = 2.4; c.bottom = -0.4; c.near = 0.5; c.far = 9; }
  s.add(put(new DirectionalLight(0xfff0dc, 1.5), -2.4, 2.6, -3), put(new DirectionalLight(0xe6eeff, 0.6), 3, 1.6, -2), new HemisphereLight(0xffffff, 0x6b5a4a, 0.6));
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
let wares: BufferGeometry[] | null = null;
function products(): BufferGeometry[] {
  if (wares) return wares;
  const loop = new TorusGeometry(0.02, 0.0035, 6, 14, Math.PI); loop.translate(0, 0.044, 0);
  const cap = new CylinderGeometry(0.012, 0.012, 0.022, 14); cap.translate(0, 0.053, 0);
  return (wares = [mergeGeometries([new BoxGeometry(0.076, 0.088, 0.04), loop]), new BoxGeometry(0.1, 0.046, 0.07), mergeGeometries([new CylinderGeometry(0.023, 0.023, 0.086, 14), cap]), new BoxGeometry(0.09, 0.03, 0.08)]);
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
  const g = new Group(), dark = new MeshStandardMaterial({ color: '#2A2320', roughness: 0.6, metalness: 0.2 });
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
/** Lights for the little bursts, and colours for things that have none of their own. */
const VIVID = RANGE;
/**
 * What the shop sells and shows, cut from the figure herself: she is put in a pose, the pieces wanted are lifted off, and
 * they become plain shapes that can be repeated along a rail. Made once.
 */
let goods: Stock | null = null;
export function stock(): Stock {
  if (goods) return goods;
  const lift = (w: Who, sec: number, want: (bone: string, h: number, u: number, v: number, shell: boolean) => boolean, act?: (r: Rig) => void) => {
    const r = build(w); r.seed = 0; r.clip = 'f_idle'; settle(r, sec, 1); act?.(r); r.root.updateMatrixWorld(true); const out: Piece[] = [];
    r.root.traverse((n) => {
      const m = n as SkinnedMesh; if (!m.isSkinnedMesh || !m.geometry.index || !m.geometry.attributes.uv) return; const g = m.geometry, c = g.attributes.position.count, P = new Float32Array(c * 3), ix = g.index!, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, on = new Uint8Array(c), shell = !!m.userData.shell;
      for (let i = 0; i < c; i++) { m.getVertexPosition(i, v1).applyMatrix4(m.matrixWorld).toArray(P, i * 3); let bi = si.getX(i), bw = sw.getX(i); if (sw.getY(i) > bw) { bi = si.getY(i); bw = sw.getY(i); } if (sw.getZ(i) > bw) { bi = si.getZ(i); bw = sw.getZ(i); } if (sw.getW(i) > bw) bi = si.getW(i); on[i] = want(m.skeleton.bones[bi]?.name ?? '', v1.y, uv.getX(i), 1 - uv.getY(i), shell) ? 1 : 0; }
      const keepI: number[] = []; for (let i = 0; i < ix.count; i += 3) { const x = ix.getX(i), y = ix.getX(i + 1), z = ix.getX(i + 2); if (on[x] && on[y] && on[z]) keepI.push(x, y, z); } if (!keepI.length) return;
      // smooth across the seams of the picture: corners in the same place share one direction
      const N = new Map<string, Vector3>(), K = (i: number) => `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
      for (let i = 0; i < keepI.length; i += 3) { const [x, y, z] = [keepI[i], keepI[i + 1], keepI[i + 2]]; v1.fromArray(P, x * 3); v2.fromArray(P, y * 3).sub(v1); v3.fromArray(P, z * 3).sub(v1); v2.cross(v3); for (const q of [x, y, z]) { const k = K(q), e = N.get(k); if (e) e.add(v2); else N.set(k, v2.clone()); } }
      const map = new Map<number, number>(), pos: number[] = [], nor: number[] = [], tex: number[] = [], idx = keepI.map((q) => { let j = map.get(q); if (j === undefined) { j = pos.length / 3; map.set(q, j); pos.push(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]); const e = v3.copy(N.get(K(q))!).normalize(); nor.push(e.x, e.y, e.z); tex.push(uv.getX(q), uv.getY(q)); } return j; });
      const o = new BufferGeometry(); o.setAttribute('position', new Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new Float32BufferAttribute(tex, 2)); o.setIndex(idx); out.push({ g: o, m: Array.isArray(m.material) ? m.material[0] : m.material });
    });
    return { r, out };
  };
  // hung up: narrower front to back than when she is in it, its shoulders at the origin
  const hang = (g: BufferGeometry, thin: number, top?: number) => { g.computeBoundingBox(); const b = g.boundingBox!; g.translate(-(b.min.x + b.max.x) / 2, -(top ?? b.max.y), -(b.min.z + b.max.z) / 2); g.scale(1, 1, thin); g.computeVertexNormals(); return g; };
  const tee = lift({ look: 'athleisure', skin: 's3', hair: 'bun' }, 2, (_b, _h, _u, _v, shell) => shell).out[0], legs = lift({ look: 'studio', skin: 's3', hair: 'bun' }, 2, (b, _h, u, v) => /Thigh|Calf|Pelvis|Spine/.test(b) && v > 0.52 && (u < 0.33 || u > 0.67)).out[0];
  const grey = new MeshStandardMaterial({ map: texture(bodySheet(SKIN.form, '#E8E8E8', '#C9C9C9', 0, false)), roughness: 0.9, normalMap: kit!.bumpBody, side: DoubleSide });
  const shoe = trainer('L', '#ffffff'); shoe.geometry = shoe.geometry.clone().rotateY(-(shoe.userData.turn as number)); (shoe.material as MeshStandardMaterial).side = DoubleSide;
  // the dressed forms: no head, as forms are, with a brass cap where the neck ends
  const brass = new MeshStandardMaterial({ color: '#B8935A', metalness: 0.95, roughness: 0.3 }), form = (w: Who, sec: number): Piece[] => { const { r, out } = lift({ ...w, skin: 'form', hair: 'bun' }, sec, (b, h) => !/Head|Eye|Mouth|Jaw|Brow|Cheek|Nose|Lip|Tongue|Masseter|Caninus/i.test(b) && h < 1.5); const n = r.bones.Bip01_Neck.getWorldPosition(new Vector3()), t = r.bones.Bip01_Head.getWorldPosition(new Vector3()).lerp(n, 0.55); const cap = new SphereGeometry(0.062, 24, 14); cap.scale(1, 0.55, 1.1); cap.translate(t.x, Math.min(1.475, t.y + 0.01), t.z); return [...out, { g: cap, m: brass }]; };
  return (goods = { shoe: { g: shoe.geometry, m: shoe.material as Material }, tee: { g: hang(tee.g, 0.5), m: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, side: DoubleSide }) }, trousers: { g: hang(legs.g, 0.55), m: grey }, forms: [form({ look: 'athleisure', hair: 'bun', tint: 'bold' }, 5), form({ look: 'studio', hair: 'bun', tint: 'mix' }, 9)] });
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
  /** She lets go of the trolley and does a move (a dance, a yoga pose, a jump for joy), then carries on. */
  move(what: Move): void;
  /** She says something: her mouth moves for this long and her free hand comes up as she asks. */
  talk(ms: number): void;
  /** Where the top of her head is on the screen, for things that float up from her. */
  head(): { x: number; y: number } | null;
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
  const { way, seams, units, glow, scroll } = shop(stock()); way.visible = false; scene.add(way); let walked = 0;
  // another shopper comes down the aisle the other way now and then, so the shop is not empty
  const OTHERS: Who[] = [{ look: 'covered', hair: 'hijab', skin: 's5', tint: 'bold' }, { look: 'studio', hair: 'bun', skin: 's2', tint: 'pastels' }, { look: 'classic', hair: 'open', skin: 's4', tint: 'earthy' }];
  let other: Rig | null = null, otherZ = 9, otherN = 0, otherDue = performance.now() + 3500;
  const shelf = new Vector3(), grab = new Vector3(), spot = new Vector3();
  const fx = sparks(); scene.add(fx.points);
  const ring = new Mesh(new TorusGeometry(0.2, 0.007, 6, 48), new MeshBasicMaterial({ color: '#F2A6BC', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.82; cart.add(ring);
  const ghost = new Mesh(products()[0], new MeshStandardMaterial({ color: '#F2A6BC', emissive: '#F2A6BC', emissiveIntensity: 0.55, roughness: 0.45 })); ghost.position.set(0, 1.2, 0.02); ghost.scale.setScalar(0); cart.add(ghost);
  const { arch, sign, write } = archway(glow); way.add(arch);
  // the goal of the stop she is walking to: a swing tag, as on a new pair of leggings, turning on its string
  const card = new Shape(); card.moveTo(-0.05, -0.085); card.lineTo(0.05, -0.085); card.lineTo(0.05, 0.05); card.lineTo(0.028, 0.08); card.lineTo(-0.028, 0.08); card.lineTo(-0.05, 0.05); card.closePath();
  const gem = new Mesh(new ExtrudeGeometry(card, { depth: 0.004, bevelEnabled: false }).translate(0, 0, -0.002), new MeshStandardMaterial({ color: '#FBF6EE', roughness: 0.8, side: DoubleSide })), band = new MeshStandardMaterial({ color: '#F2A6BC', roughness: 0.7 });
  gem.add(put(new Mesh(new BoxGeometry(0.1, 0.03, 0.006), band), 0, -0.05, 0), put(new Mesh(new BoxGeometry(0.05, 0.007, 0.006), new MeshStandardMaterial({ color: '#3A3634' })), 0, 0.012, 0), put(new Mesh(new TorusGeometry(0.009, 0.002, 6, 18), new MeshStandardMaterial({ color: '#B8935A', metalness: 0.9, roughness: 0.3 })), 0, 0.058, 0), put(new Mesh(new CylinderGeometry(0.0014, 0.0014, 0.2, 5), new MeshStandardMaterial({ color: '#6B5744' })), 0, 0.16, 0)); gem.scale.setScalar(1.25); gem.castShadow = true;
  const beacon = new Group(); beacon.add(gem); beacon.visible = false; way.add(beacon);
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
    const big = Math.max(1, ...rigs.map((g) => g.k.tall / HEIGHT));   // a taller figure is framed from further back, so his head stays in
    tall = (bust ? 0.9 : up ? 2.2 : 1.98) * big; look = (bust ? 1.34 : up ? 1.02 : 0.9) * big;
    const pad = trolleyOut ? Math.min(0.3, 72 / H) : 0; dist = Math.max(tall / (1 - pad) / 2 / TAN, wide / 2 / TAN / (W / H)) * 1.04;
    if (pad) { const seenH = 2 * dist * TAN; look = Math.max(look, 1.8 * big - seenH * (0.5 - pad)); }   // the mission label sits over the top of the scene: keep the face below it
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
      const g = rigs[0]; if (g) { way.rotation.y = g.yawNow + g.push; const pace = dt * SPEED * g.walk * (1 + boost); if (!still) { step(g, pace); if (!face) walked += pace; } }
      boost *= Math.exp(-dt * 0.9);
      seams.forEach((m, i) => { m.position.z = 4.5 - ((i * 0.9 + walked) % 9); });
      units.forEach((u, i) => { u.position.z = 4.5 - ((i * 1.5 + walked) % 9); const k = (now - ((u.userData.hit as number) ?? -1e9)) / 520; u.position.y = k < 1 && !still ? Math.sin(k * Math.PI * 2) * 0.05 * (1 - k) : 0; });
      scroll(walked, Math.abs(way.rotation.y));
      // the gateway to the next part of the shop comes down the aisle; lights fly as she goes through
      const gz = gateAt - walked; arch.visible = gz > -4.4 && gz < 4.6; arch.position.z = gz; sign.rotation.y = -way.rotation.y;
      if (!passed && gz < 0.05) { passed = true; if (!still) for (let i = 0; i < 5; i++) fx.burst(spot.set(-0.7 + i * 0.36, 2.1, 0).applyMatrix4(arch.matrixWorld), 7, 0.55); }
      // the goal marker rides down the aisle to her, then keeps pace beside the trolley
      aimNow += (aim - aimNow) * (still ? 1 : Math.min(1, dt * 7)); beacon.visible = aimNow > 0.03;
      if (beacon.visible) { beacon.position.set(0.56, 1.6 + (still ? 0 : Math.sin(t * 2.4) * 0.03), Math.max(0.8, aimAt - walked)); beacon.scale.setScalar(aimNow); gem.rotation.y = -way.rotation.y + Math.sin(t * 1.3) * 0.7; gem.rotation.z = Math.sin(t * 1.9) * 0.06; }
    } else beacon.visible = false;
    if (now - winAt < 1150 && !still) { const k = Math.floor((now - winAt) / 130); if (k !== winK) { winK = k; fx.burst(spot.set(Math.sin(k * 2.4) * 0.85, 1.1 + ((k * 37) % 10) * 0.1, Math.cos(k * 1.7) * 0.5), 13, 0.95); dirty = true; } }
    if (fx.step(dt)) dirty = true;
    if (!still && cart.visible && rigs.length === 1) {
      if (!other && now > otherDue) { other = build(OTHERS[otherN++ % OTHERS.length]); other.go = 1; other.walk = 1; other.spin.rotation.y = Math.PI; otherZ = 4.6; way.add(other.root); }
      if (other) {
        otherZ -= dt * (1.12 + SPEED * (rigs[0]?.walk ?? 0)); step(other, dt * 1.12); other.root.position.set(0.9, 0, otherZ); other.look = otherZ < 1.6 && otherZ > -0.5 ? 0.5 : 0; settle(other, t, Math.min(1, dt * 9), false, now);
        if (otherZ < -4.7) { way.remove(other.root); dispose(other.root); other = null; otherDue = now + 9000 + (otherN % 3) * 3000; }
      }
    } else if (other) other.root.visible = cart.visible;
    rigs.forEach((g, i) => {
      if (held < 0) { g.push += g.vel * dt; g.vel *= 0.92; g.vel -= g.push * 3.2 * dt * 60 * 0.016; g.push *= 0.985; }
      const hop = (now - g.hopAt) / 640, turn = hop < 1 && !cart.visible ? (1 - Math.pow(1 - hop, 3)) * Math.PI * 2 : 0;
      g.spin.rotation.y = g.yawNow + g.push + turn + faceNow + (still || g.walk > 0.5 ? 0 : Math.sin(t * 0.6 + i * 1.7) * 0.09);
      g.root.position.y = hop < 1 ? Math.sin(hop * Math.PI) * 0.05 : 0;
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
          g.yaw = g.yawNow = n > 1 ? -off * 0.22 : -0.32; if (old[i]) { g.push = old[i].push; g.a = old[i].a; g.walk = old[i].walk; g.gs = old[i].gs; g.stride = old[i].stride; g.look = old[i].look; g.joy = old[i].joy; g.talkUntil = old[i].talkUntil; g.askAt = old[i].askAt; g.asking = old[i].asking; g.move = old[i].move; g.moveAt = old[i].moveAt; g.moveFor = old[i].moveFor; g.cheerUntil = old[i].cheerUntil; if (n === 1 && old.length === 1) g.yawNow = old[i].yawNow; }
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
    drop(colour) { const now = performance.now(); add(colour, now); shook = now + 480; zoom = 1; if (rigs[0]) { rigs[0].glance = now; rigs[0].yesAt = now + 620; rigs[0].cheerUntil = now + 1500; } if (aimNow > 0.5 && !still) { way.updateMatrixWorld(true); fx.burst(spot.copy(beacon.position).applyMatrix4(way.matrixWorld), 12, 0.6); aimNow = 1.5; } dirty = true; },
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
    move(what) {
      const g = rigs[0]; if (!g) return; if (g.k.man) what = (HIS[what] ?? what) as Move; const m = MOVES[what]; if (!m) return; const now = performance.now();
      if (still) { g.cheerUntil = now + 1500; dirty = true; return; }
      g.move = what; g.moveAt = now; g.moveFor = lasts(g.k.man, what); g.cheerUntil = now + g.moveFor + 900; dirty = true;
    },
    talk(ms) { const now = performance.now(); rigs.forEach((g, i) => { if (i === 0 || rigs.length < 3) { g.talkUntil = now + ms; if (i === 0) g.askAt = now; } }); dirty = true; },
    head() {
      const g = rigs[0]; if (!g || !W) return null; g.root.getWorldPosition(v1);
      const v = v2.set(v1.x, g.k.tall + 0.1, v1.z).project(cam), q = canvas.getBoundingClientRect(); return { x: q.left + ((v.x + 1) / 2) * q.width, y: q.top + ((1 - v.y) / 2) * q.height };
    },
    react(how) {
      const now = performance.now(), g = rigs[0]; if (!g) return; dirty = true; if (!still) g.hopAt = now;
      g.cheerUntil = now + 1800;
      if (how === 'wave') g.waveUntil = now + 1300;
      else if (how === 'rattle' && cart.visible) { shook = now; ringAt = now; for (const x of things) x.m.userData.pop = now; }
      else if (how === 'spark' && !still) { g.root.getWorldPosition(v1); fx.burst(spot.set(v1.x, 1.95, v1.z), 18, 0.7); }
      else g.glance = now;
    },
    win() { const now = performance.now(); winAt = now; winK = -1; boost = Math.max(boost, 0.7); ringAt = now; rigs.forEach((g) => { g.cheerUntil = now + 2600; if (!still && !g.move) { g.move = 'cheer'; g.moveAt = now; g.moveFor = lasts(g.k.man, 'cheer'); } else g.waveUntil = now + 1500; }); dirty = true; },
    tint(colour) { accent = colour ?? '#F2A6BC'; const c = new Color(accent); (ring.material as MeshBasicMaterial).color.copy(c); (rim.material as MeshStandardMaterial).color.copy(c); (rim.material as MeshStandardMaterial).emissive.copy(c); handle.color.copy(c); handle.emissive.copy(c); glow.color.copy(c); glow.emissive.copy(c); band.color.copy(c); dirty = true; },
    nudge(by) { if (held < 0 && !still) rigs.forEach((g) => { g.vel += by; }); },
  };
}

// ---------------- a still picture of her (outfit rail, story card) ----------------
let cam2: PerspectiveCamera | null = null, r2: WebGLRenderer | null = null, s2: Scene | null = null;
export function photo(w: Who, pose: Pose, width: number, height: number, turn = -0.3, act?: { move: Move; u: number; walk?: number; free?: boolean; clip?: string; sec?: number }): string {
  if (!r2) { r2 = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); s2 = new Scene(); cam2 = new PerspectiveCamera(FOV, 1, 0.1, 40); studio(r2, s2, false); }
  const r = r2, s = s2!, cam = cam2!, g = build(w); g.pose = pose; g.a = [...POSE[pose]]; g.joy = pose === 'idle' && !act ? 0.3 : 1;
  g.seed = 1; if (act?.clip) { g.clip = act.clip; settle(g, act.sec ?? 0, 1); } else if (act?.walk) { g.go = 1; g.walk = 1; g.stride = act.walk; g.hold = act.free ? 0 : 1; g.gs.L = g.gs.R = g.hold; settle(g, 0.22, 1, false, 1e7); } else if (act) { g.move = act.move; g.moveAt = 0; g.moveFor = lasts(g.k.man, act.move); settle(g, (act.u * g.moveFor) / 1000, 1, false, act.u * g.moveFor); } else settle(g, 0.22, 1);
  g.spin.rotation.y = turn;
  const big = g.k.tall / HEIGHT, tall = (pose === 'idle' ? 1.98 : 2.2) * big, look = (pose === 'idle' ? 0.9 : 1.02) * big, dist = Math.max(tall / 2 / TAN, 1.0 / 2 / TAN / (width / height)) * 1.03;
  r.setPixelRatio(1); r.setSize(width, height, false); cam.aspect = width / height; cam.position.set(0, look + dist * 0.045, dist); cam.lookAt(0, look, 0); cam.updateProjectionMatrix();
  s.add(g.root); r.render(s, cam); const url = r.domElement.toDataURL('image/png'); s.remove(g.root); dispose(g.root);
  return url;
}
