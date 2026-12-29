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
