/**
 * Retro pop / chime sound effects, synthesised with WebAudio (no audio files, 0 KB to download).
 * Muted by default (spec): the speaker toggle on the landing page / HUD turns them on.
 */
import { store } from './state';

type Kind = 'tap' | 'nope' | 'smash' | 'flag' | 'reveal' | 'start' | 'pop' | 'jump' | 'coin' | 'hover' | 'whoosh' | 'open' | 'close' | 'turn' | 'cash' | 'out';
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

/** A breath of air: noise swept through a filter. For things that move. */
function swish(at: number, dur: number, from: number, to: number, vol = 0.05) {
  const c = ctx!, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.Q.value = 1.4;
  f.frequency.setValueAtTime(from, c.currentTime + at); f.frequency.exponentialRampToValueAtTime(to, c.currentTime + at + dur); g.gain.value = vol;
  s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + at);
}
let lastHover = 0;
export function sfx(kind: Kind) {
  if (!store.prefs.sound) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    switch (kind) {
      // soft and short: a studio, not an arcade
      case 'tap': tone(540, 0, 0.05, 'sine', 0.07, 180); tone(1620, 0, 0.02, 'triangle', 0.02); break;
      case 'hover': { const now = performance.now(); if (now - lastHover < 70) break; lastHover = now; tone(1500, 0, 0.025, 'sine', 0.012); break; }
      case 'cash': { const now = performance.now(); if (now - lastHover < 90) break; lastHover = now; tone(2093, 0, 0.03, 'sine', 0.014); tone(2637, 0.035, 0.04, 'sine', 0.012); break; }
      case 'coin': tone(988, 0, 0.09, 'triangle', 0.05); tone(1319, 0.075, 0.42, 'triangle', 0.055); tone(2637, 0.075, 0.3, 'sine', 0.014); break;
      case 'out': tone(700, 0, 0.1, 'sine', 0.04, -300); break;
      case 'whoosh': swish(0, 0.26, 500, 2600, 0.05); break;
      case 'turn': swish(0, 0.42, 1800, 420, 0.035); break;
      case 'open': swish(0, 0.18, 400, 1800, 0.03); tone(440, 0.02, 0.1, 'sine', 0.04, 220); break;
      case 'close': swish(0, 0.16, 1800, 400, 0.025); tone(660, 0, 0.09, 'sine', 0.035, -220); break;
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
