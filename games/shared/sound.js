// 8-bit interaction sounds synthesised with the Web Audio API: square/triangle oscillators with pitch slides
// and filtered noise bursts. No audio files, so nothing to download and no licensing to worry about.
//
//   const sfx = createSoundPlayer(SOUNDS);   // names from SOUND_LIBRARY
//   sfx.play('flip');
//
// Browsers only allow audio after a user gesture, so the AudioContext is created on the first tap or key press.
// Sound can be muted (shared by all games, remembered per browser).

const MUTE_KEY = 'playstats.muted';
const MASTER_VOLUME = 0.8;

// ---------- synth building blocks ----------

/** One oscillator note: quick attack, exponential decay, optional pitch slide from → to. */
function tone(ctx, out, t, { type = 'square', from, to = from, duration, volume = 0.3, attack = 0.004 }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + duration);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

const noiseBuffers = new WeakMap();

/** Cached half-second of white noise per audio context. */
function noiseBuffer(ctx) {
  if (!noiseBuffers.has(ctx)) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return noiseBuffers.get(ctx);
}

/** A filtered noise burst (swishes, clicks). */
function noise(ctx, out, t, { duration, volume = 0.3, filter = 'bandpass', frequency = 2000, q = 1 }) {
  const source = ctx.createBufferSource();
  const biquad = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = noiseBuffer(ctx);
  biquad.type = filter;
  biquad.frequency.value = frequency;
  biquad.Q.value = q;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.connect(biquad).connect(gain).connect(out);
  source.start(t);
  source.stop(t + duration + 0.02);
}

/** Notes played one after another (8-bit arpeggio). */
function arpeggio(ctx, out, t, frequencies, { step = 0.05, type = 'square', volume = 0.26 } = {}) {
  frequencies.forEach((frequency, i) => {
    tone(ctx, out, t + i * step, { type, from: frequency, duration: step * 1.6, volume });
  });
}

// ---------- the sounds ----------

const C5 = 523.25;

/** Three rising notes; each consecutive perfect drop (1–4) starts a minor third higher. */
export function comboFrequencies(level) {
  const root = C5 * 2 ** (((Math.min(Math.max(level, 1), 4) - 1) * 3) / 12);
  return [root, root * 2 ** (4 / 12), root * 2 ** (7 / 12)]; // major triad
}

export const SOUND_LIBRARY = {
  button: (ctx, out, t) => tone(ctx, out, t, { from: 880, to: 1320, duration: 0.06 }),

  flip: (ctx, out, t) => {
    noise(ctx, out, t, { duration: 0.06, frequency: 3200, q: 0.8, volume: 0.7 });
    tone(ctx, out, t, { type: 'triangle', from: 1400, to: 900, duration: 0.04, volume: 0.25 });
  },

  match: (ctx, out, t) => arpeggio(ctx, out, t, [659.25, 987.77], { step: 0.07, volume: 0.28 }),

  mismatch: (ctx, out, t) => tone(ctx, out, t, { from: 247, to: 196, duration: 0.16, volume: 0.2 }),

  place: (ctx, out, t) => {
    tone(ctx, out, t, { type: 'triangle', from: 220, to: 70, duration: 0.1, volume: 0.6 });
    noise(ctx, out, t, { duration: 0.04, filter: 'lowpass', frequency: 900, volume: 0.35 });
  },

  'combo-1': (ctx, out, t) => arpeggio(ctx, out, t, comboFrequencies(1)),
  'combo-2': (ctx, out, t) => arpeggio(ctx, out, t, comboFrequencies(2)),
  'combo-3': (ctx, out, t) => arpeggio(ctx, out, t, comboFrequencies(3)),
  'combo-4': (ctx, out, t) => arpeggio(ctx, out, t, comboFrequencies(4)),

  miss: (ctx, out, t) => tone(ctx, out, t, { from: 392, to: 98, duration: 0.3, volume: 0.25 }),

  buzz: (ctx, out, t) => tone(ctx, out, t, { type: 'sawtooth', from: 190, to: 260, duration: 0.12, volume: 0.16 }),

  nectar: (ctx, out, t) => arpeggio(ctx, out, t, [783.99, 1046.5], { step: 0.045, type: 'triangle', volume: 0.35 }),

  empty: (ctx, out, t) => tone(ctx, out, t, { type: 'triangle', from: 300, to: 220, duration: 0.08, volume: 0.25 }),

  queen: (ctx, out, t) => {
    tone(ctx, out, t, { type: 'sawtooth', from: 330, to: 440, duration: 0.07, volume: 0.14 });
    tone(ctx, out, t + 0.05, { type: 'triangle', from: 880, duration: 0.06, volume: 0.25 });
  },

  mark: (ctx, out, t) => noise(ctx, out, t, { duration: 0.03, frequency: 4200, q: 2, volume: 0.5 }),

  clash: (ctx, out, t) => tone(ctx, out, t, { type: 'sawtooth', from: 160, to: 120, duration: 0.18, volume: 0.15 }),

  jump: (ctx, out, t) => tone(ctx, out, t, { from: 300, to: 620, duration: 0.11, volume: 0.18 }),

  slide: (ctx, out, t) => noise(ctx, out, t, { duration: 0.16, frequency: 1500, q: 0.7, volume: 0.4 }),

  land: (ctx, out, t) => noise(ctx, out, t, { duration: 0.05, filter: 'lowpass', frequency: 500, volume: 0.45 }),

  pollen: (ctx, out, t) => tone(ctx, out, t, { type: 'triangle', from: 1175, to: 1568, duration: 0.07, volume: 0.28 }),

  crash: (ctx, out, t) => {
    noise(ctx, out, t, { duration: 0.18, filter: 'lowpass', frequency: 1200, volume: 0.7 });
    tone(ctx, out, t, { from: 330, to: 70, duration: 0.35, volume: 0.24 });
  },

  solved: (ctx, out, t) => arpeggio(ctx, out, t, [C5, C5 * 2 ** (4 / 12), C5 * 2 ** (7 / 12), C5 * 2],
    { step: 0.08, type: 'triangle', volume: 0.35 }),
};

// ---------- mute setting (shared by all games) ----------

const muteListeners = new Set();

export function isMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMuted(muted) {
  try {
    if (muted) localStorage.setItem(MUTE_KEY, '1');
    else localStorage.removeItem(MUTE_KEY);
  } catch { /* storage unavailable: setting lasts until reload */ }
  muteListeners.forEach((listener) => listener(muted));
}

export function onMuteChange(listener) {
  muteListeners.add(listener);
  return () => muteListeners.delete(listener);
}

// ---------- player ----------

export function createSoundPlayer(names) {
  for (const name of names) {
    if (!SOUND_LIBRARY[name]) throw new Error(`Unknown sound "${name}"`);
  }
  let context = null;
  let master = null;

  function unlock() {
    if (context) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    context = new AudioContextClass();
    master = context.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(context.destination);
  }

  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, unlock, { capture: true, once: true });
  }

  return {
    /** Plays a sound; does nothing if muted or audio isn't available. */
    play(name) {
      if (!context || isMuted() || !names.includes(name)) return;
      if (context.state === 'suspended') context.resume();
      SOUND_LIBRARY[name](context, master, context.currentTime);
    },
  };
}
