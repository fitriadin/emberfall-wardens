// Emberfall Wardens — synthesized sound. No audio files: every effect and
// the quiet background arpeggio are WebAudio oscillators, started only
// after the player's first click or key press.

let ctx = null;
let muted = false;
let musicTimer = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function setMuted(value) {
  muted = value;
  if (muted) stopMusic();
}

export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.1, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.08, 'triangle', 0.07),
  move: () => { tone(300, 0.12, 'sine', 0.05, 420); },
  swing: () => noise(0.14, 0.08),
  hit: () => { noise(0.16, 0.14); tone(150, 0.18, 'square', 0.06, 80); },
  crit: () => { noise(0.2, 0.16); tone(880, 0.22, 'sawtooth', 0.07, 220); },
  miss: () => tone(520, 0.16, 'sine', 0.06, 300),
  shoot: () => tone(980, 0.14, 'triangle', 0.07, 480),
  fire: () => { noise(0.45, 0.16); tone(120, 0.45, 'sawtooth', 0.08, 55); },
  heal: () => { tone(523, 0.25, 'sine', 0.08); tone(784, 0.35, 'sine', 0.08, null, 0.12); },
  death: () => tone(320, 0.5, 'triangle', 0.1, 70),
  guard: () => tone(240, 0.2, 'square', 0.05, 240),
  turn: () => tone(440, 0.1, 'triangle', 0.05),
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.16)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, null, i * 0.2)),
};

// A slow ember-lit arpeggio in D minor, quiet enough to think over.
const SCALE = [293.66, 349.23, 440, 523.25, 587.33, 523.25, 440, 349.23];
let step = 0;
export function startMusic() {
  if (!ctx || muted || musicTimer) return;
  musicTimer = setInterval(() => {
    if (muted) return;
    tone(SCALE[step % SCALE.length], 1.4, 'sine', 0.022);
    if (step % 4 === 0) tone(146.83, 2.4, 'triangle', 0.03);
    step++;
  }, 620);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
