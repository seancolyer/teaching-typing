// Tiny synthesized sound effects (no audio files needed).

let ctx = null;
let enabled = true;

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'sine', vol = 0.15, slide = 0 } = {}) {
  if (!enabled) return;
  const a = ac();
  const t = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  setEnabled(on) { enabled = on; },
  unlock() { try { ac(); } catch { /* no audio */ } },
  key() { tone(880 + Math.random() * 120, 0, 0.05, { type: 'triangle', vol: 0.06 }); },
  boop() { tone(220, 0, 0.18, { type: 'sine', vol: 0.12, slide: 0.8 }); },
  step() { tone(330, 0, 0.06, { type: 'triangle', vol: 0.05 }); },
  word() { [660, 880].forEach((f, i) => tone(f, i * 0.06, 0.12, { type: 'triangle', vol: 0.1 })); },
  combo() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.05, 0.2, { type: 'triangle', vol: 0.1 })); },
  friend() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, { type: 'triangle', vol: 0.12 })); },
  sparkle() { [1319, 1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.07, 0.25, { type: 'sine', vol: 0.08 })); },
  talk() { tone(500 + Math.random() * 200, 0, 0.05, { type: 'square', vol: 0.03 }); },
};

export function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[^\p{L}\p{N}\s.,!?'"-]/gu, ''));
  u.rate = 0.95;
  u.pitch = 1.1;
  speechSynthesis.speak(u);
}
