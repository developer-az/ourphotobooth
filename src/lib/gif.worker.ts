import { GIFEncoder, quantize, type Palette } from "gifenc";

export interface GifJob {
  frames: ArrayBuffer[];
  /** Order to play the frames in. */
  order: number[];
  width: number;
  height: number;
  delay: number;
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<GifJob>) => void;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

/** One entry of the palette means "as it was". */
const COLOURS = 255;
const SAME = 255;
/** A pixel is only drawn again once it differs by more than this. Less is camera noise, which would flicker. */
const HOLD = 7;
/** Smaller differences are caught up with a few pixels at a time, or a moving shadow would leave rings on the wall. */
const DRIFT = 2;

/** One palette for the whole film, so colours never jump from frame to frame. */
function sharedPalette(frames: Uint8ClampedArray[]) {
  const total = frames.reduce((sum, frame) => sum + frame.length / 4, 0);
  // Odd, and not a divisor of the width, so the samples do not line up in columns.
  const step = Math.max(1, Math.round(total / 1_400_000)) | 1;
  const picked = new Uint8Array(Math.ceil(total / step) * 4);
  let to = 0;
  let at = 0;
  for (const frame of frames) {
    for (; at < frame.length / 4; at += step) {
      for (let c = 0; c < 4; c++) picked[to++] = frame[at * 4 + c];
    }
    at -= frame.length / 4;
  }
  return quantize(picked.subarray(0, to), COLOURS, { format: "rgb565" });
}

/** The two best colours for every shade, looked up once per shade. */
function matcher(palette: Palette) {
  const known = new Int32Array(1 << 18).fill(-1);
  return (r: number, g: number, b: number) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (known[key] >= 0) return known[key];
    const cr = (r & 252) + 2;
    const cg = (g & 252) + 2;
    const cb = (b & 252) + 2;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const [pr, pg, pb] = palette[i];
      const d = (pr - cr) ** 2 * 2 + (pg - cg) ** 2 * 4 + (pb - cb) ** 2 * 1.5;
      if (d < least) {
        least = d;
        best = i;
      }
    }
    return (known[key] = best);
  };
}

scope.onmessage = ({ data: { frames: buffers, order, width, height, delay } }) => {
  const frames = buffers.map((buffer) => new Uint8ClampedArray(buffer));
  const palette = sharedPalette(frames);
  const colours = [...palette];
  while (colours.length < 256) colours.push([0, 0, 0]);
  const nearest = matcher(palette);
  const gif = GIFEncoder();
  // What each pixel was drawn from, to tell what has really changed since.
  const shown = new Uint8ClampedArray(frames[0].length);
  const index = new Uint8Array(width * height);
  order.forEach((which, n) => {
    const px = frames[which];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const k = i * 4;
        const r = px[k];
        const g = px[k + 1];
        const b = px[k + 2];
        const off = Math.max(Math.abs(r - shown[k]), Math.abs(g - shown[k + 1]), Math.abs(b - shown[k + 2]));
        if (n && off <= (((x * 5 + y * 3 + n) & 3) === 0 ? DRIFT : HOLD)) {
          index[i] = SAME;
          continue;
        }
        shown[k] = r;
        shown[k + 1] = g;
        shown[k + 2] = b;
        // A fine pattern that stays in place, just strong enough to hide the steps between two colours.
        const weave = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
        const d = ((weave % 1) - 0.5) * 7;
        index[i] = nearest(Math.min(255, Math.max(0, r + d)), Math.min(255, Math.max(0, g + d)), Math.min(255, Math.max(0, b + d)));
      }
    }
    gif.writeFrame(index, width, height, { ...(n ? {} : { palette: colours, repeat: 0 }), delay, transparent: n > 0, transparentIndex: SAME, dispose: 1 });
    scope.postMessage({ progress: (n + 1) / order.length });
  });
  gif.finish();
  const bytes = gif.bytes();
  scope.postMessage({ bytes }, [bytes.buffer]);
};
