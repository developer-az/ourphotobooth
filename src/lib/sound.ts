/** Booth sounds, synthesised so there are no audio files to load or license. */
let audio: AudioContext | null = null;
/** Every sound leaves through here, so muting also silences one that is already playing. */
let master: GainNode | null = null;
let muted = false;

export const isMuted = () => muted;

export const setMuted = (value: boolean) => {
  muted = value;
  if (master) master.gain.value = value ? 0 : 1;
};

/** iOS only starts audio from inside a tap, so buttons call this first. */
export function unlockSound() {
  try {
    if (!audio) {
      audio = new AudioContext();
      master = audio.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(audio.destination);
    }
    if (audio.state !== "running") void audio.resume().catch(() => {});
  } catch {
    // The booth works silently.
  }
}

export function closeSound() {
  void audio?.close().catch(() => {});
  audio = master = null;
}

function ready() {
  return audio?.state === "running" ? audio : null;
}

function noise(a: AudioContext, seconds: number) {
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = a.createBufferSource();
  source.buffer = buffer;
  return source;
}

export function tick(last: boolean) {
  const a = ready();
  if (!a) return;
  const t = a.currentTime;
  const tone = a.createOscillator();
  const gain = a.createGain();
  tone.frequency.value = last ? 1320 : 880;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.16, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  tone.connect(gain).connect(master!);
  tone.start(t);
  tone.stop(t + 0.12);
}

/** Mirror up, curtain, mirror down. */
export function shutter() {
  const a = ready();
  if (!a) return;
  for (const [delay, pitch, level] of [[0, 2900, 0.55], [0.07, 1500, 0.4], [0.1, 520, 0.5]]) {
    const t = a.currentTime + delay;
    const source = noise(a, 0.06);
    const band = a.createBiquadFilter();
    const gain = a.createGain();
    band.type = "bandpass";
    band.frequency.value = pitch;
    band.Q.value = 0.9;
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    source.connect(band).connect(gain).connect(master!);
    source.start(t);
  }
}

export function printer(seconds: number) {
  const a = ready();
  if (!a) return () => {};
  const t = a.currentTime;
  const source = noise(a, seconds);
  const low = a.createBiquadFilter();
  const gain = a.createGain();
  const wobble = a.createOscillator();
  const depth = a.createGain();
  low.type = "lowpass";
  low.frequency.value = 760;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.1, t + 0.15);
  gain.gain.setValueAtTime(0.1, t + seconds - 0.25);
  gain.gain.linearRampToValueAtTime(0.0001, t + seconds);
  wobble.frequency.value = 13;
  depth.gain.value = 420;
  wobble.connect(depth).connect(low.frequency);
  source.connect(low).connect(gain).connect(master!);
  source.start(t);
  wobble.start(t);
  source.stop(t + seconds);
  wobble.stop(t + seconds);
  return () => {
    try {
      source.stop();
      wobble.stop();
    } catch {
      // Already finished.
    }
  };
}

/** One short, shaped piece of noise: the raw material of everything that clicks, slides or blows. */
function puff(a: AudioContext, at: number, seconds: number, pitch: number, level: number, q = 0.9, type: BiquadFilterType = "bandpass") {
  const source = noise(a, seconds);
  const band = a.createBiquadFilter();
  const gain = a.createGain();
  band.type = type;
  band.frequency.value = pitch;
  band.Q.value = q;
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(band).connect(gain).connect(master!);
  source.start(at);
  return { band, gain };
}

function beep(a: AudioContext, at: number, pitch: number, level: number, seconds: number) {
  const tone = a.createOscillator();
  const gain = a.createGain();
  tone.frequency.value = pitch;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
  gain.gain.setValueAtTime(level, at + seconds - 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  tone.connect(gain).connect(master!);
  tone.start(at);
  tone.stop(at + seconds + 0.01);
}

/** The camera has found the face: two quick high beeps. */
export function focus() {
  const a = ready();
  if (!a) return;
  beep(a, a.currentTime, 2350, 0.07, 0.055);
  beep(a, a.currentTime + 0.1, 2350, 0.07, 0.055);
}

/** The strobes fire with a soft thump, then whine while they charge again. */
export function strobe() {
  const a = ready();
  if (!a) return;
  const t = a.currentTime;
  puff(a, t, 0.09, 190, 0.5, 0.7, "lowpass");
  const tone = a.createOscillator();
  const gain = a.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(1900, t + 0.2);
  tone.frequency.exponentialRampToValueAtTime(7200, t + 1.5);
  gain.gain.setValueAtTime(0.0001, t + 0.2);
  gain.gain.linearRampToValueAtTime(0.006, t + 0.5);
  gain.gain.linearRampToValueAtTime(0.0001, t + 1.5);
  tone.connect(gain).connect(master!);
  tone.start(t + 0.2);
  tone.stop(t + 1.55);
}

/** A key going down or coming back up. The remote's is bigger than a button's. */
export function key(down: boolean, big = false) {
  const a = ready();
  if (!a) return;
  puff(a, a.currentTime, 0.022, down ? 1700 : 2600, big ? 0.34 : 0.2, 1.4);
  if (down) puff(a, a.currentTime, 0.045, big ? 320 : 460, big ? 0.4 : 0.22, 0.8);
}

/** A relay switches a lamp. */
export function relay() {
  const a = ready();
  if (!a) return;
  puff(a, a.currentTime, 0.012, 3400, 0.13, 2);
  puff(a, a.currentTime + 0.011, 0.03, 900, 0.1, 1.2);
}

/** Heavy cloth and its rings along the rail. */
export function curtain() {
  const a = ready();
  if (!a) return;
  const t = a.currentTime;
  const { band, gain } = puff(a, t, 0.62, 900, 0.09, 0.5);
  band.frequency.linearRampToValueAtTime(2100, t + 0.5);
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.1, t + 0.18);
  gain.gain.linearRampToValueAtTime(0.0001, t + 0.6);
  for (let i = 0; i < 7; i++) puff(a, t + 0.06 + i * 0.066 + Math.random() * 0.018, 0.02, 4200 + Math.random() * 1600, 0.035, 5);
}

/** The booth's fan and transformer, barely there. Returns the switch that turns them off. */
export function hum() {
  const a = ready();
  if (!a) return null;
  const t = a.currentTime;
  const air = noise(a, 4);
  const low = a.createBiquadFilter();
  const mains = a.createOscillator();
  const soft = a.createGain();
  const all = a.createGain();
  air.loop = true;
  low.type = "lowpass";
  low.frequency.value = 340;
  mains.frequency.value = 120;
  soft.gain.value = 0.12;
  all.gain.setValueAtTime(0.0001, t);
  all.gain.linearRampToValueAtTime(0.02, t + 1.2);
  air.connect(low).connect(all);
  mains.connect(soft).connect(all);
  all.connect(master!);
  air.start(t);
  mains.start(t);
  return () => {
    const end = a.currentTime;
    all.gain.cancelScheduledValues(end);
    all.gain.setValueAtTime(all.gain.value, end);
    all.gain.linearRampToValueAtTime(0.0001, end + 0.25);
    air.stop(end + 0.3);
    mains.stop(end + 0.3);
  };
}
