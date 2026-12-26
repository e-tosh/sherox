/**
 * Recorded movement. Every walk, wait, wave, talk, dance and cheer here is a real person's performance, captured on the same
 * skeleton the two figures are built on (Microsoft Rocketbox, MIT), cut down to the bones that show and packed into one small file.
 * This file only reads and blends poses; model3d.ts puts them on a figure and handles what a recording cannot know (the trolley).
 */
import { Quaternion, Vector3 } from 'three';

interface Clip { at: number; n: number; sec: number; top?: number; loop?: 1; dist?: number }
interface Book { bones: string[]; clips: Record<string, Clip> }
/** One instant of a figure: a turn for each bone, and where the hips are (metres: sideways, height off the floor, forwards). */
export interface Shape3 { q: Float32Array; x: number; y: number; z: number }

let book: Book | null = null, data: Int16Array = new Int16Array(0);
export let BONES: string[] = [];
const file = (name: string) => new URL(`./model/${name}`, import.meta.url).href;
export async function loadMoves(at = file('moves.json'), from = file('moves.bin')): Promise<void> {
  const [b, d] = await Promise.all([fetch(at).then((r) => r.json() as Promise<Book>), fetch(from).then((r) => r.arrayBuffer())]);
  book = b; data = new Int16Array(d); BONES = b.bones;
}
export const clip = (name: string): Clip | undefined => book?.clips[name];
export const blank = (): Shape3 => ({ q: new Float32Array(BONES.length * 4), x: 0, y: 0, z: 0 });
export function same(from: Shape3, to: Shape3) { to.q.set(from.q); to.x = from.x; to.y = from.y; to.z = from.z; }

const qa = new Quaternion(), qb = new Quaternion();
/** The pose of a recording at a moment (seconds). Looping ones go round; the others hold their last instant. */
export function sample(name: string, sec: number, out: Shape3) {
  const c = book!.clips[name], R = BONES.length * 3 + 3; let f = (sec / c.sec) * (c.loop ? c.n : c.n - 1);
  if (c.loop) f = ((f % c.n) + c.n) % c.n; else f = Math.min(c.n - 1, Math.max(0, f));
  const i = Math.floor(f), j = c.loop ? (i + 1) % c.n : Math.min(c.n - 1, i + 1), k = f - i, a = c.at + i * R, b = c.at + j * R;
  for (let n = 0; n < BONES.length; n++) {
    let x = data[a + n * 3] / 32767, y = data[a + n * 3 + 1] / 32767, z = data[a + n * 3 + 2] / 32767; qa.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)));
    x = data[b + n * 3] / 32767; y = data[b + n * 3 + 1] / 32767; z = data[b + n * 3 + 2] / 32767; qb.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)));
    qa.slerp(qb, k).toArray(out.q, n * 4);
  }
  const p = a + BONES.length * 3, q = b + BONES.length * 3;
  out.x = (data[p] + (data[q] - data[p]) * k) / 1e4; out.y = (data[p + 1] + (data[q + 1] - data[p + 1]) * k) / 1e4; out.z = (data[p + 2] + (data[q + 2] - data[p + 2]) * k) / 1e4;
}
/** Carry `a` towards `b` by `w`; `only` limits it to some bones (the arms and head, say), and then the hips stay where they are. */
export function mix(a: Shape3, b: Shape3, w: number, only?: (bone: string) => number) {
  if (w <= 0) return;
  for (let n = 0; n < BONES.length; n++) { const k = only ? w * only(BONES[n]) : w; if (k > 0) qa.fromArray(a.q, n * 4).slerp(qb.fromArray(b.q, n * 4), k).toArray(a.q, n * 4); }
  if (!only) { a.x += (b.x - a.x) * w; a.y += (b.y - a.y) * w; a.z += (b.z - a.z) * w; }
}
/** From the ribs up: what she does with her arms and head while her legs carry on with something else. */
const UPPER = /Clavicle|UpperArm|Forearm|Hand|Finger|Neck|Head/;
export const upper = (b: string) => (UPPER.test(b) ? 1 : b === 'Bip01_Spine2' ? 0.6 : b === 'Bip01_Spine1' ? 0.3 : 0);

const S = new Vector3(), E = new Vector3(), W = new Vector3(), dir = new Vector3(), pole = new Vector3(), up = new Vector3(), fore = new Vector3(), t1 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion();
interface Joint { getWorldPosition(v: Vector3): Vector3; getWorldQuaternion(q: Quaternion): Quaternion; quaternion: Quaternion; parent: unknown }
/**
 * Put a wrist on a point (in the space of `room`) from whatever pose the arm is in: the elbow keeps to the side it is already on,
 * the shoulder and forearm turn only as far as they must. `hold` is the hand's own turn there, if it is gripping something.
 */
export function wristTo(room: { worldToLocal(v: Vector3): Vector3; getWorldQuaternion(q: Quaternion): Quaternion }, U: Joint, F: Joint, H: Joint, P: Vector3, g: number, out: number, hold?: Quaternion, wide = 0.35) {
  room.worldToLocal(U.getWorldPosition(S)); room.worldToLocal(F.getWorldPosition(E)); room.worldToLocal(H.getWorldPosition(W));
  const L1 = S.distanceTo(E), L2 = E.distanceTo(W); dir.copy(P).sub(S); const d = Math.min(dir.length(), (L1 + L2) * 0.992); dir.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  pole.copy(E).sub(S).multiplyScalar(1.2 / L1).add(t1.set(out * wide, -1, -0.45)); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  up.copy(dir).multiplyScalar(a).addScaledVector(pole, h); fore.copy(dir).multiplyScalar(d).sub(up).normalize(); up.normalize();
  const inv = room.getWorldQuaternion(q3).invert().clone(), qU = U.getWorldQuaternion(new Quaternion()).premultiply(inv), qF = F.getWorldQuaternion(new Quaternion()).premultiply(inv), qH = H.getWorldQuaternion(new Quaternion()).premultiply(inv);
  const qP = (U.parent as Joint).getWorldQuaternion(new Quaternion()).premultiply(inv);
  const nU = q1.setFromUnitVectors(t1.copy(E).sub(S).normalize(), up).multiply(qU).clone();
  const nF = q2.setFromUnitVectors(t1.copy(W).sub(E).normalize(), fore).multiply(qF).clone();
  if (hold) { // the forearm rolls part of the way with the hand, so the wrist does not wring
    const rel = nF.clone().multiply(qF.clone().invert().multiply(qH)), diff = hold.clone().multiply(rel.invert()); if (diff.w < 0) diff.set(-diff.x, -diff.y, -diff.z, -diff.w);
    const along = diff.x * fore.x + diff.y * fore.y + diff.z * fore.z, roll = 2 * Math.atan2(along, diff.w); nF.premultiply(q1.setFromAxisAngle(fore, roll * 0.5));
  }
  U.quaternion.slerp(q1.copy(qP).invert().multiply(nU), g); F.quaternion.slerp(q1.copy(nU).invert().multiply(nF), g);
  if (hold) H.quaternion.slerp(q1.copy(nF).invert().multiply(hold), g);
}
