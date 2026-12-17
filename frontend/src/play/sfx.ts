/**
 * Retro pop / chime sound effects, synthesised with WebAudio (no audio files, 0 KB to download).
 * Muted by default (spec): the speaker toggle on the landing page / HUD turns them on.
 */
import { store } from './state';

type Kind = 'tap' | 'nope' | 'smash' | 'flag' | 'reveal' | 'start' | 'pop' | 'jump';
let ctx: AudioContext | null = null;

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'square', vol = 0.05, slide = 0) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + at);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), c.currentTime + at + dur);
  g.gain.setValueAtTime(vol, c.currentTime + at);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + at); o.stop(c.currentTime + at + dur + 0.02);
}
function noise(at: number, dur: number, vol = 0.08) {
  const c = ctx!, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = vol;
  s.connect(g).connect(c.destination); s.start(c.currentTime + at);
}

export function sfx(kind: Kind) {
  if (!store.prefs.sound) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    switch (kind) {
      case 'tap': tone(660, 0, 0.06, 'square', 0.035); break;
      case 'nope': tone(180, 0, 0.12, 'square', 0.04, -60); break;
      case 'smash': noise(0, 0.18, 0.12); tone(140, 0, 0.16, 'square', 0.06, -80); tone(880, 0.12, 0.08, 'square', 0.03); break;
      case 'flag': tone(784, 0, 0.07, 'square', 0.04); tone(1046, 0.07, 0.1, 'square', 0.04); break;
      case 'pop': tone(880, 0, 0.06, 'square', 0.04); tone(1320, 0.06, 0.12, 'square', 0.04); break;
      case 'jump': tone(380, 0, 0.14, 'square', 0.035, 420); break;
      case 'start': [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.09, 'square', 0.04)); break;
      case 'reveal': [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.14, 'triangle', 0.06)); break;
    }
  } catch { /* audio not available */ }
}

/** One soft syllable while she talks. */
export function voice(freq: number) {
  if (!store.prefs.sound) return;
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); tone(freq, 0, 0.045, 'triangle', 0.05); } catch { /* audio not available */ }
}
