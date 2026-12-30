import { context, makeCanvas, seeded } from "./random";

/**
 * Papers and metal for the frames, worked out as surfaces: a height for every
 * pixel, lit from the top left. Nothing here is a colour gradient, and nothing
 * is downloaded. Sizes are in print pixels. `k` is output pixels per print pixel:
 * 1 for prints, less for the little ones on the wall and in the lists.
 */
type Colour = [number, number, number];

const hex = (colour: string): Colour => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as Colour;

export function noise(length: number, seed: number) {
  const rand = seeded(seed);
  return new Float32Array(length).map(() => rand() - 0.5);
}

/** Running mean along rows or columns. The edges wrap, which no one can see in noise. */
export function smear(src: Float32Array, w: number, h: number, rx: number, ry: number) {
  let from = src;
  for (const [r, along] of [[rx, true], [ry, false]] as const) {
    if (r < 1) continue;
    const out = new Float32Array(from.length);
    const lines = along ? h : w;
    const n = along ? w : h;
    const step = along ? 1 : w;
    const size = r * 2 + 1;
    for (let line = 0; line < lines; line++) {
      const at = along ? line * w : line;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[at + ((i + n * 4) % n) * step];
      for (let i = 0; i < n; i++) {
        out[at + i * step] = sum / size;
        sum += from[at + ((i + r + 1) % n) * step] - from[at + ((i - r + n * 4) % n) * step];
      }
    }
    from = out;
  }
  return from;
}

/** Brings noise back to a spread of one after smearing. */
export function even(src: Float32Array) {
  let sum = 0;
  for (const v of src) sum += v * v;
  const k = 1 / Math.sqrt(sum / src.length || 1);
  return src.map((v) => v * k);
}

/** Smooth random hills with a spread of one. Each pair of radii smears once more. */
export function field(w: number, h: number, k: number, seed: number, ...radii: [number, number][]) {
  return even(radii.reduce<Float32Array>((from, [rx, ry]) => smear(from, w, h, Math.round(rx * k), Math.round(ry * k)), noise(w * h, seed)));
}

/** Paints every pixel in the colour that `at` leaves in `out`. `i` counts output pixels, `x` and `y` are on the print. */
export function surface(w: number, h: number, k: number, at: (i: number, x: number, y: number, out: Colour) => void) {
  const canvas = makeCanvas(w * k, h * k);
  const ctx = context(canvas);
  const { width, height } = canvas;
  const image = ctx.createImageData(width, height);
  const out: Colour = [0, 0, 0];
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      at(i, x / k, y / k, out);
      image.data[i * 4] = out[0];
      image.data[i * 4 + 1] = out[1];
      image.data[i * 4 + 2] = out[2];
      image.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** How a height map looks in low light from the top left. */
function slope(height: Float32Array, w: number, i: number) {
  const x = i % w;
  const l = x ? i - 1 : i;
  const r = x < w - 1 ? i + 1 : i;
  const t = i >= w ? i - w : i;
  const b = i + w < height.length ? i + w : i;
  return height[r] - height[l] + height[b] - height[t];
}

export interface Paper {
  colour: string;
  seed: number;
  /** Strength of the fine tooth, in brightness steps of 255. */
  tooth: number;
  /** Soft clouds, as in handmade or uncoated stock. */
  cloud?: number;
}

export function paper(w: number, h: number, k: number, { colour, seed, tooth, cloud = 0 }: Paper) {
  const base = hex(colour);
  const gw = Math.round(w * k);
  const gh = Math.round(h * k);
  const fine = field(gw, gh, k, seed, [1, 1]);
  const felt = field(gw, gh, k, seed + 1, [4, 4], [3, 3]);
  // Seen small, the finest tooth averages out.
  const height = fine.map((v, i) => v * 0.7 * k * k + felt[i] * 1.05);
  const clouds = cloud ? field(gw, gh, k, seed + 2, [60, 60], [40, 40]) : null;
  return surface(w, h, k, (i, x, y, out) => {
    let light = slope(height, gw, i) * tooth * k;
    if (clouds) light += clouds[i] * cloud;
    out[0] = base[0] + light;
    out[1] = base[1] + light;
    out[2] = base[2] + light;
  });
}

/** Long mulberry fibres, as they lie in hanji. */
export function fibres(w: number, h: number, k: number, seed: number, count: number, light: string, dark: string) {
  const canvas = makeCanvas(w * k, h * k);
  const ctx = context(canvas);
  ctx.scale(k, k);
  const rand = seeded(seed);
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    let x = rand() * w;
    let y = rand() * h;
    let turn = rand() * Math.PI * 2;
    const curl = (rand() - 0.5) * 0.24;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 5 + Math.floor(rand() ** 2 * 26);
    for (let step = 0; step < steps; step++) {
      turn += curl + (rand() - 0.5) * 0.35;
      x += Math.cos(turn) * 7;
      y += Math.sin(turn) * 7;
      ctx.lineTo(x, y);
    }
    const pale = rand() > 0.3;
    ctx.strokeStyle = pale ? light : dark;
    ctx.globalAlpha = pale ? 0.12 + rand() * 0.34 : 0.05 + rand() * 0.16;
    ctx.lineWidth = 0.7 + rand() ** 3 * 2;
    ctx.stroke();
  }
  return canvas;
}

/**
 * A sheet of stainless steel, brushed sideways. Brushed that way it smears what
 * it mirrors up and down, so the lamps of the lift stand on it as soft upright
 * bands, and every scratch shifts its own piece of them a little.
 */
export function steel(w: number, h: number, k: number, seed: number) {
  const gw = Math.round(w * k);
  const gh = Math.round(h * k);
  const fine = Math.sqrt(k);
  const scratch = field(gw, gh, k, seed, [17, 0]).map((v) => v * fine);
  const long = field(gw, gh, k, seed + 1, [90, 0], [60, 0]).map((v) => v * fine);
  const wave = field(gw, gh, k, seed + 2, [130, 170], [110, 150]);
  const wide = 1200;
  const lamp = (u: number, at: number, size: number) => Math.exp(-(((u - at) / size) ** 2));
  const mirror = new Float32Array(2048).map((_, i) => {
    const u = (i / 2048) * 1.4 - 0.2;
    return 0.53 + 0.32 * lamp(u, 0.2, 0.1) + 0.16 * lamp(u, 0.31, 0.03) + 0.27 * lamp(u, 0.79, 0.14) - 0.13 * lamp(u, 0.5, 0.13) - 0.14 * lamp(u, 1, 0.08) - 0.1 * lamp(u, 0, 0.07);
  });
  return surface(w, h, k, (i, x, y, out) => {
    const u = (x * (w < 800 ? 1.75 : 1)) / wide + (y / 1800 - 0.5) * 0.16 + wave[i] * 0.035 + scratch[i] * 0.007 + long[i] * 0.005;
    const v = mirror[Math.max(0, Math.min(2047, Math.round(((u + 0.2) / 1.4) * 2047)))];
    const light = v * (1 + scratch[i] * 0.04 + long[i] * 0.022) + 0.05 * (0.5 - y / 1800);
    out[0] = light * 249;
    out[1] = light * 253;
    out[2] = light * 258;
  });
}

/** Distance from a point to the edge of a rounded box. Negative inside. */
export function toBox(px: number, py: number, x: number, y: number, w: number, h: number, r: number) {
  const dx = Math.abs(px - x - w / 2) - w / 2 + r;
  const dy = Math.abs(py - y - h / 2) - h / 2 + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

/**
 * The shape of a skin blown up between seams, as a height for every pixel: the
 * real membrane, so wide parts swell more than narrow ones. `d` is the distance
 * to the nearest seam.
 */
export function inflate(w: number, h: number, scale: number, d: (x: number, y: number) => number) {
  const step = scale < 0.5 ? 8 : 4;
  const gw = Math.ceil(w / step) + 2;
  const gh = Math.ceil(h / step) + 2;
  const open = new Uint8Array(gw * gh);
  const skin = new Float32Array(gw * gh);
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const near = d((x - 0.5) * step, (y - 0.5) * step);
      if (near <= 0) continue;
      open[y * gw + x] = 1;
      skin[y * gw + x] = near / step;
    }
  }
  for (let round = 0; round < 160; round++) {
    for (let odd = 0; odd < 2; odd++) {
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1 + ((y + odd) % 2); x < gw - 1; x += 2) {
          const i = y * gw + x;
          if (open[i]) skin[i] += 1.75 * ((skin[i - 1] + skin[i + 1] + skin[i - gw] + skin[i + gw] + 1) / 4 - skin[i]);
        }
      }
    }
  }
  const ow = Math.round(w * scale);
  const oh = Math.round(h * scale);
  const out = new Float32Array(ow * oh);
  for (let y = 0, i = 0; y < oh; y++) {
    const gy = y / scale / step + 0.5;
    const ty = gy % 1;
    for (let x = 0; x < ow; x++, i++) {
      const gx = x / scale / step + 0.5;
      const tx = gx % 1;
      const k = (gy | 0) * gw + (gx | 0);
      out[i] = (skin[k] * (1 - tx) + skin[k + 1] * tx) * (1 - ty) + (skin[k + gw] * (1 - tx) + skin[k + gw + 1] * tx) * ty;
    }
  }
  const soft = (r: number) => Math.round(r * scale);
  return smear(smear(out, ow, oh, soft(3), soft(3)), ow, oh, soft(2), soft(2)).map((p) => step * Math.sqrt(2 * Math.max(0, p)));
}
