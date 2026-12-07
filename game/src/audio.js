// Synthesised sound: no audio files, everything is a WebAudio oscillator.
// The game is silent until the first key or click (browsers require a gesture
// before audio may start), and M toggles mute. All calls are safe no-ops
// when audio is unavailable.

export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    hum: null,
    humGain: null,
  };
  return audio;
}

function ensureContext(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    return audio.ctx;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio.ctx = new Ctx();
    return audio.ctx;
  } catch {
    return null;
  }
}

/** Call from a user gesture so the browser unlocks audio. */
export function unlockAudio(audio) {
  ensureContext(audio);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.humGain) audio.humGain.gain.value = 0;
}

function blip(audio, { freq = 440, end = null, type = 'sine', dur = 0.12, vol = 0.12, when = 0 }) {
  if (audio.muted) return;
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (end !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, end), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch {
    // Sound is garnish; a failure here must never break the game.
  }
}

/** A soft engine hum whose volume follows thrust; call every frame. */
export function engineHum(audio, thrusting) {
  if (audio.muted) {
    if (audio.humGain) audio.humGain.gain.value = 0;
    return;
  }
  const ctx = ensureContext(audio);
  if (!ctx) return;
  try {
    if (!audio.hum) {
      audio.hum = ctx.createOscillator();
      audio.hum.type = 'sawtooth';
      audio.hum.frequency.value = 52;
      audio.humGain = ctx.createGain();
      audio.humGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      audio.hum.connect(filter).connect(audio.humGain).connect(ctx.destination);
      audio.hum.start();
    }
    const target = thrusting ? 0.045 : 0;
    audio.humGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  } catch {
    // Ignore: sound is garnish.
  }
}

export function playSurveyed(audio) {
  blip(audio, { freq: 523, dur: 0.14, vol: 0.14 });
  blip(audio, { freq: 659, dur: 0.14, vol: 0.14, when: 0.11 });
  blip(audio, { freq: 784, dur: 0.28, vol: 0.16, when: 0.22 });
}

export function playPickup(audio) {
  blip(audio, { freq: 880, end: 1320, type: 'triangle', dur: 0.12, vol: 0.12 });
}

export function playDamage(audio) {
  blip(audio, { freq: 140, end: 55, type: 'square', dur: 0.25, vol: 0.16 });
}

export function playScanTick(audio) {
  blip(audio, { freq: 1200, dur: 0.04, vol: 0.05, type: 'sine' });
}

export function playGameOver(audio) {
  blip(audio, { freq: 330, end: 110, type: 'triangle', dur: 0.7, vol: 0.16 });
}

export function playVictory(audio) {
  [523, 659, 784, 1047].forEach((freq, i) => {
    blip(audio, { freq, dur: 0.3, vol: 0.14, when: i * 0.13 });
  });
}
