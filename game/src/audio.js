// Procedural WebAudio: no audio files, no network. M toggles mute.
let ctx = null;
let muted = false;
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }
function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure(); if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator(), g = ac.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.1, delay = 0, low = 800) {
  if (muted) return;
  const ac = ensure(); if (!ac) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = low;
  const g = ac.createGain(); g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t);
}
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { noise(0.12, 0.04, 0, 500); tone(220, 0.1, 'sine', 0.04, 180); },
  sword: () => { noise(0.14, 0.12, 0, 3200); tone(880, 0.12, 'square', 0.05, 220); },
  bow: () => { tone(1200, 0.16, 'sine', 0.07, 300); noise(0.08, 0.05, 0, 4000); },
  fire: () => { noise(0.35, 0.14, 0, 900); tone(160, 0.3, 'sawtooth', 0.06, 60); },
  wave: () => { noise(0.3, 0.1, 0, 700); tone(340, 0.28, 'sine', 0.07, 140); },
  heal: () => { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.1); },
  hurt: () => tone(180, 0.16, 'square', 0.08, 90),
  miss: () => tone(500, 0.14, 'sine', 0.05, 900),
  die: () => { tone(320, 0.4, 'triangle', 0.1, 60); noise(0.3, 0.08, 0, 600); },
  turn: () => { tone(392, 0.14, 'triangle', 0.08); tone(587, 0.2, 'triangle', 0.08, null, 0.12); },
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.16)),
};
