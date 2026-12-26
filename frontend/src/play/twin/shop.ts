/**
 * The shop she walks through: a real boutique, not a stage set. Oak floor, plaster walls, brass rails, warm lamps. What is
 * on show is cut from the figures themselves (`Stock`): the tees, the trousers, the trainers and the dressed forms have the
 * folds, laces and seams of the real scans, so nothing in here is a flat cut-out.
 */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector3, type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** One thing to put on show, standing (or, for clothes, hanging) at the origin. */
export interface Piece { g: BufferGeometry; m: Material }
export interface Stock { shoe: Piece; tee: Piece; trousers: Piece; forms: Piece[][] }
/** The season's colours: what is on the shelves. */
export const RANGE = ['#E8517F', '#2C5E9E', '#F3B544', '#1F8A78', '#F0ECE3', '#D8643C', '#F2A6BC', '#3A3D49', '#7E6BB0', '#A9C4B0'];

function canvas(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): CanvasTexture { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }
const dice = (n: number) => { let s = n; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** Boards of oak, each cut from a different part of the tree. They run along the v axis. */
export function oak(w: number, h: number, boards: number, base: [number, number, number], seed = 7): CanvasTexture {
  const t = canvas(w, h, (x) => {
    const r = dice(seed), bw = w / boards;
    for (let b = 0; b < boards; b++) {
      let y = -r() * h * 0.5; const X = b * bw; x.save(); x.beginPath(); x.rect(X, 0, bw, h); x.clip();
      while (y < h) {
        const len = h * (0.35 + r() * 0.4), k = 0.86 + r() * 0.26, warm = (r() - 0.5) * 10; x.fillStyle = `rgb(${base[0] * k + warm},${base[1] * k},${base[2] * k - warm})`; x.fillRect(X, y, bw, len);
        const lean = (r() - 0.5) * 6, ring = r() * 9;
        for (let i = 0; i < bw / 1.3; i++) { const gx = X + i * 1.3 + r(), a = 0.03 + 0.09 * r() * (0.5 + 0.5 * Math.sin(i * 0.45 + ring)); x.strokeStyle = r() > 0.35 ? `rgba(70,40,18,${a})` : `rgba(255,232,196,${a})`; x.lineWidth = 0.5 + r() * 1.2; x.beginPath(); x.moveTo(gx, y); x.bezierCurveTo(gx + lean, y + len * 0.3, gx - lean, y + len * 0.7, gx + lean * 0.4, y + len); x.stroke(); }
        x.fillStyle = 'rgba(40,22,10,.55)'; x.fillRect(X, y, bw, 1.6); y += len;
      }
      x.restore(); x.fillStyle = 'rgba(40,22,10,.5)'; x.fillRect(X, 0, 1.4, h);
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping; return t;
}
/** Hand-finished plaster: nearly one colour, never quite. */
export function plaster(base: string, seed = 3): CanvasTexture {
  const t = canvas(256, 256, (x) => { const r = dice(seed); x.fillStyle = base; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1), a = r() * 0.05; g.addColorStop(0, r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(96,70,52,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(r() * 256, r() * 256); x.rotate(r() * 6); x.scale(20 + r() * 60, 8 + r() * 26); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); } });
  t.wrapS = t.wrapT = RepeatWrapping; return t;
}
/** The light a lamp in the ceiling throws down a wall. */
function scallop(): CanvasTexture { return canvas(128, 256, (x) => { const g = x.createRadialGradient(64, 10, 4, 64, 60, 190); g.addColorStop(0, 'rgba(255,226,184,.95)'); g.addColorStop(0.35, 'rgba(255,214,166,.42)'); g.addColorStop(1, 'rgba(255,206,150,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(46, 0); x.lineTo(82, 0); x.quadraticCurveTo(128, 110, 128, 256); x.lineTo(0, 256); x.quadraticCurveTo(0, 110, 46, 0); x.fill(); }); }
/** Contact shadow: a soft dark patch under things. */
export function smudge(): CanvasTexture { return canvas(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(0.5, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }); }

export interface Shop { way: Group; seams: Mesh[]; units: Group[]; glow: MeshStandardMaterial; scroll(walked: number, turn: number): void }
const at = (g: BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
/** Many of one piece, each with its own place, turn, size and colour. */
export function many(p: Piece, list: { x: number; y: number; z: number; turn?: number; tilt?: number; s?: number; c: string }[]): InstancedMesh {
  const o = new InstancedMesh(p.g, p.m, list.length), M = new Matrix4(), q = new Quaternion(), c = new Color();
  list.forEach((e, i) => { M.compose(new Vector3(e.x, e.y, e.z), q.setFromEuler(new Euler(e.tilt ?? 0, e.turn ?? 0, 0, 'YXZ')), new Vector3().setScalar(e.s ?? 1)); o.setMatrixAt(i, M); o.setColorAt(i, c.set(e.c)); }); o.receiveShadow = true; o.computeBoundingSphere(); return o;
}
export function shop(stock: Stock): Shop {
  const way = new Group(), brass = new MeshStandardMaterial({ color: '#B8935A', metalness: 0.95, roughness: 0.32 }), black = new MeshStandardMaterial({ color: '#1B1A1C', roughness: 0.55, metalness: 0.3 });
  const woodT = oak(512, 512, 3, [196, 150, 104], 11), wood = new MeshStandardMaterial({ map: woodT, roughness: 0.55 }), wall = new MeshStandardMaterial({ map: plaster('#EFE5D8'), color: '#DCCDBB', roughness: 0.95 }), stone = new MeshStandardMaterial({ map: plaster('#DDD2C4', 9), color: '#D3C6B6', roughness: 0.85 });
  const glow = new MeshStandardMaterial({ color: '#FFE3BC', emissive: '#FFD9A6', emissiveIntensity: 1.1, roughness: 0.5 });
  const floorT = oak(1024, 1024, 12, [176, 132, 92], 5); floorT.repeat.set(4, 16 / 3);
  const floor = new Mesh(new PlaneGeometry(12, 16), new MeshStandardMaterial({ color: '#E9DDCF', map: floorT, roughness: 0.42, metalness: 0.02 })); floor.rotation.x = -Math.PI / 2; floor.position.set(-3.6, 0, 0); floor.receiveShadow = true; way.add(floor);
  const roof = new Mesh(new BoxGeometry(12, 0.04, 16), new MeshStandardMaterial({ color: '#E9E1D6', roughness: 1 })); roof.position.set(-3.6, 3.02, 0); way.add(roof);
  // the far end of the shop, with the name on it: there when she stops and turns to you
  const endM = new MeshStandardMaterial({ color: '#D9C9B6', map: plaster('#EFE5D8', 21), roughness: 0.95, transparent: true }), end = new Mesh(new PlaneGeometry(9, 3.04), endM); end.position.set(-3.1, 1.52, -3.72); way.add(end);
  const nameM = new MeshStandardMaterial({ color: '#A67C45', metalness: 0.7, roughness: 0.4, transparent: true, alphaMap: canvas(512, 96, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 512, 96); x.fillStyle = '#fff'; x.font = '800 66px "Archivo Variable", Archivo, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SHE  ROX', 256, 52); }) }), name = new Mesh(new PlaneGeometry(1.5, 0.28), nameM); name.position.set(-0.35, 2.12, -3.7); way.add(name);
  // overhead: a black track with lamps aimed at the shelves, and round paper-white lights down the middle
  const lampM = new MeshBasicMaterial({ color: '#FFF1DA', toneMapped: false }), track = mergeGeometries([at(new BoxGeometry(0.03, 0.03, 0.9), 0.62, 2.985, 0), at(new CylinderGeometry(0.035, 0.035, 0.13, 14).rotateZ(-0.7), 0.67, 2.9, 0), at(new CylinderGeometry(0.006, 0.006, 0.5, 6), -0.42, 2.76, 0)]);
  const bulbs = mergeGeometries([at(new CylinderGeometry(0.029, 0.029, 0.006, 14).rotateZ(-0.7), 0.71, 2.848, 0), at(new CylinderGeometry(0.2, 0.2, 0.05, 32), -0.42, 2.5, 0)]);
  const seams = Array.from({ length: 10 }, () => { const m = new Mesh(track, black); m.add(new Mesh(bulbs, lampM)); way.add(m); return m; });
  const spill = new MeshBasicMaterial({ map: scallop(), transparent: true, opacity: 0.55, depthWrite: false }), dark = new MeshBasicMaterial({ map: smudge(), transparent: true, depthWrite: false });
  const shade = (w: number, d: number, x: number, z: number) => { const m = new Mesh(new PlaneGeometry(w, d), dark); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.004, z); return m; };
  const soft = new MeshStandardMaterial({ roughness: 0.95 }), foldG = new RoundedBoxGeometry(0.27, 0.036, 0.21, 3, 0.016), cartonG = new BoxGeometry(0.2, 0.105, 0.32), fold = { g: foldG, m: soft }, carton = { g: cartonG, m: new MeshStandardMaterial({ roughness: 0.8 }) };
  const bagG = mergeGeometries([at(new RoundedBoxGeometry(0.1, 0.24, 0.3, 3, 0.03), 0, 0.12, 0), at(new TorusGeometry(0.075, 0.008, 8, 20, Math.PI).rotateY(Math.PI / 2), 0, 0.23, 0)].map((g) => (g.index ? g.toNonIndexed() : g))), bag = { g: bagG, m: new MeshStandardMaterial({ roughness: 0.6 }) };
  const units = Array.from({ length: 6 }, (_, u) => {
    const g = new Group(), W: BufferGeometry[] = [], B: BufferGeometry[] = [], S: BufferGeometry[] = [], L: BufferGeometry[] = [], col = (i: number) => RANGE[(u * 3 + i) % RANGE.length];
    // the wall, a stone pier between the bays, an oak skirting
    const back = new Mesh(new PlaneGeometry(1.5, 3), u % 3 === 0 ? wood : wall); back.rotation.y = -Math.PI / 2; back.position.set(0.3, 1.5, 0); back.receiveShadow = true;
    S.push(at(new BoxGeometry(0.2, 3, 0.09), 0.24, 1.5, -0.75)); W.push(at(new BoxGeometry(0.025, 0.1, 1.42), 0.29, 0.05, 0));
    const lit = new Mesh(new PlaneGeometry(1.35, 2.3), spill); lit.rotation.y = -Math.PI / 2; lit.position.set(0.292, 1.72, 0);
    if (u % 3 === 0) {
      // trainers on oak shelves, their boxes underneath
      const shoes: Parameters<typeof many>[1] = [], boxes: Parameters<typeof many>[1] = [];
      [0.52, 0.88, 1.24, 1.6].forEach((y, b) => {
        W.push(at(new BoxGeometry(0.27, 0.03, 1.38), 0.155, y, 0)); L.push(at(new BoxGeometry(0.01, 0.008, 1.3), 0.275, y - 0.02, 0));
        for (let i = 0; i < 4; i++) shoes.push({ x: 0.14 + (i % 2) * 0.02, y: y + 0.016, z: -0.5 + i * 0.335, turn: Math.PI * (i % 2 ? 1 : 0) + 0.12 * ((i * 7 + b) % 3 - 1), s: 1, c: col(b * 4 + i) });
      });
      for (let i = 0; i < 4; i++) for (let j = 0; j < (i % 2 ? 2 : 3); j++) boxes.push({ x: 0.15 + ((i + j) % 2) * 0.012, y: 0.054 + j * 0.108, z: -0.52 + i * 0.345, turn: 0.04 * ((i * 5 + j) % 3 - 1), c: ['#EFE8DD', '#F2A6BC', '#3A3634'][(i + j) % 3] });
      g.add(many(stock.shoe, shoes), many(carton, boxes));
    } else if (u % 3 === 1) {
      // brass rails: tees over trousers, the end one of each turned to face you
      for (const y of [1.88, 0.98]) { B.push(at(new CylinderGeometry(0.011, 0.011, 1.36, 14).rotateX(Math.PI / 2), 0.05, y, 0)); for (const z of [-0.62, 0.62]) B.push(at(new CylinderGeometry(0.009, 0.009, 0.25, 10).rotateZ(Math.PI / 2), 0.175, y, z)); }
      const tees = Array.from({ length: 9 }, (_, i) => ({ x: 0.05, y: 1.82, z: -0.6 + i * 0.075, turn: 0.1 * ((i * 5) % 3 - 1), c: col(i >> 1) })), legs = Array.from({ length: 8 }, (_, i) => ({ x: 0.05, y: 0.92, z: -0.02 + i * 0.085, turn: 0.08 * ((i * 7) % 3 - 1), s: 0.86, c: col((i >> 1) + 4) }));
      g.add(many(stock.tee, [...tees, { x: -0.03, y: 1.82, z: 0.4, turn: -Math.PI / 2 + 0.12, c: col(6) }]), many(stock.trousers, [...legs, { x: -0.02, y: 0.92, z: -0.4, turn: -Math.PI / 2 - 0.1, s: 0.86, c: col(8) }]));
      for (const e of [...tees, { x: -0.03, y: 1.82, z: 0.4 }, ...legs, { x: -0.02, y: 0.92, z: -0.4 }]) B.push(at(new CylinderGeometry(0.003, 0.003, 0.07, 6), e.x, e.y + 0.03, e.z));
    } else {
      // a dressed form on a plinth beside a table of folded tops, bags on the shelf above
      const f = new Group(); for (const p of stock.forms[(u / 3) | 0]) { const m = new Mesh(p.g, p.m); m.castShadow = true; f.add(m); } f.position.set(-0.02, 0.1, -0.4); f.rotation.y = -Math.PI / 2 + 0.35; f.scale.setScalar(0.98); g.add(f, shade(0.9, 0.9, -0.02, -0.4));
      S.push(at(new CylinderGeometry(0.3, 0.3, 0.1, 40), -0.02, 0.05, -0.4));
      W.push(at(new RoundedBoxGeometry(0.44, 0.04, 0.78, 2, 0.008), 0.05, 0.76, 0.32)); for (const x of [-0.13, 0.23]) for (const z of [-0.03, 0.67]) B.push(at(new CylinderGeometry(0.011, 0.011, 0.74, 10), x, 0.37, z));
      const tops: Parameters<typeof many>[1] = []; for (let k = 0; k < 3; k++) for (let j = 0; j < 4 + ((u + k) % 3); j++) tops.push({ x: 0.05 + ((j * 7 + k) % 3 - 1) * 0.006, y: 0.8 + j * 0.036, z: 0.07 + k * 0.25, turn: 0.05 * ((j * 3 + k) % 3 - 1), c: col(j + k * 2) });
      W.push(at(new BoxGeometry(0.25, 0.03, 0.78), 0.17, 1.42, 0.32)); L.push(at(new BoxGeometry(0.01, 0.008, 0.72), 0.27, 1.4, 0.32));
      g.add(many(fold, tops), many(bag, [{ x: 0.15, y: 1.436, z: 0.13, c: col(4) }, { x: 0.16, y: 1.436, z: 0.5, turn: 0.15, c: col(5) }]), shade(0.9, 1.2, 0.05, 0.32));
    }
    const join = (list: BufferGeometry[]) => mergeGeometries(list.map((q) => (q.index ? q.toNonIndexed() : q)));
    const frame = new Mesh(join(W), wood), piers = new Mesh(join(S), stone); frame.castShadow = frame.receiveShadow = piers.receiveShadow = true; g.add(frame, piers, back, lit, shade(0.7, 1.7, 0.2, 0)); if (B.length) { const m = new Mesh(join(B), brass); m.castShadow = true; g.add(m); } if (L.length) g.add(new Mesh(join(L), glow));
    g.children.unshift(...g.children.splice(g.children.indexOf(frame), 1));   // what a tap is measured against comes first
    g.position.x = 1.18; way.add(g); return g;
  });
  return { way, seams, units, glow, scroll(walked, turn) { floorT.offset.y = -((walked / 3) % 1); const o = Math.max(0, Math.min(1, (0.78 - turn) / 0.22)); end.visible = name.visible = o > 0.01; endM.opacity = nameM.opacity = o; } };
}

