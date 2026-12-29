import { context, makeCanvas, seeded } from "./random";

/**
 * Papers and metal for the frames, worked out as surfaces: a height for every
 * pixel, lit from the top left. Nothing here is a colour gradient, and nothing
 * is downloaded.
 */
export type Colour = [number, number, number];

export const hex = (colour: string): Colour => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as Colour;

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

/** Paints every pixel from `at`, which returns the light on it: 0 is black, 1 the plain colour. */
export function surface(w: number, h: number, at: (i: number, x: number, y: number, out: Colour) => void) {
  const canvas = makeCanvas(w, h);
  const ctx = context(canvas);
  const image = ctx.createImageData(w, h);
  const out: Colour = [0, 0, 0];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      at(i, x, y, out);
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
export function slope(height: Float32Array, w: number, h: number, i: number, x: number, y: number) {
  const l = x ? i - 1 : i;
  const r = x < w - 1 ? i + 1 : i;
  const t = y ? i - w : i;
  const b = y < h - 1 ? i + w : i;
  return height[r] - height[l] + height[b] - height[t];
}

export interface Paper {
  colour: string;
  seed: number;
  /** Strength of the fine tooth, in brightness steps of 255. */
  tooth: number;
  /** Soft clouds, as in handmade or uncoated stock. */
  cloud?: number;
  /** Woven emboss: distance of the threads in pixels, and its strength. */
  linen?: [number, number];
}

export function paper(w: number, h: number, { colour, seed, tooth, cloud = 0, linen }: Paper) {
  const base = hex(colour);
  const fine = even(smear(noise(w * h, seed), w, h, 1, 1));
  const felt = even(smear(smear(noise(w * h, seed + 1), w, h, 4, 4), w, h, 3, 3));
  const height = fine.map((v, i) => v * 0.7 + felt[i] * 1.05);
  if (linen) {
    // Threads go over and under each other in turn.
    const [pitch, depth] = linen;
    for (let i = 0; i < height.length; i++) {
      const x = i % w;
      const y = (i / w) | 0;
      const over = (((x / pitch) | 0) + ((y / pitch) | 0)) % 2;
      const a = Math.sin(((x % pitch) / pitch) * Math.PI);
      const b = Math.sin(((y % pitch) / pitch) * Math.PI);
      height[i] = height[i] * 0.6 + (over ? a * (0.55 + 0.45 * b) : b * (0.55 + 0.45 * a)) * depth;
    }
  }
  const clouds = cloud ? even(smear(smear(noise(w * h, seed + 2), w, h, 60, 60), w, h, 40, 40)) : null;
  return surface(w, h, (i, x, y, out) => {
    let light = slope(height, w, h, i, x, y) * tooth;
    if (clouds) light += clouds[i] * cloud;
    out[0] = base[0] + light;
    out[1] = base[1] + light;
    out[2] = base[2] + light;
  });
}

/** Long mulberry fibres, as they lie in hanji. */
export function fibres(w: number, h: number, seed: number, count: number, light: string, dark: string) {
  const canvas = makeCanvas(w, h);
  const ctx = context(canvas);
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
    for (let k = 0; k < steps; k++) {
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
export function steel(w: number, h: number, seed: number) {
  const scratch = even(smear(noise(w * h, seed), w, h, 17, 0));
  const long = even(smear(smear(noise(w * h, seed + 1), w, h, 90, 0), w, h, 60, 0));
  const wave = even(smear(smear(noise(w * h, seed + 2), w, h, 130, 170), w, h, 110, 150));
  const wide = 1200;
  const lamp = (u: number, at: number, size: number) => Math.exp(-(((u - at) / size) ** 2));
  const mirror = new Float32Array(2048).map((_, i) => {
    const u = (i / 2048) * 1.4 - 0.2;
    return 0.53 + 0.32 * lamp(u, 0.2, 0.1) + 0.16 * lamp(u, 0.31, 0.03) + 0.27 * lamp(u, 0.79, 0.14) - 0.13 * lamp(u, 0.5, 0.13) - 0.14 * lamp(u, 1, 0.08) - 0.1 * lamp(u, 0, 0.07);
  });
  return surface(w, h, (i, x, y, out) => {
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
export function inflate(w: number, h: number, d: (x: number, y: number) => number) {
  const step = 4;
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
  const out = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    const gy = y / step + 0.5;
    const ty = gy % 1;
    for (let x = 0; x < w; x++, i++) {
      const gx = x / step + 0.5;
      const tx = gx % 1;
      const k = (gy | 0) * gw + (gx | 0);
      const p = (skin[k] * (1 - tx) + skin[k + 1] * tx) * (1 - ty) + (skin[k + gw] * (1 - tx) + skin[k + gw + 1] * tx) * ty;
      out[i] = p;
    }
  }
  return smear(smear(out, w, h, 3, 3), w, h, 2, 2).map((p) => step * Math.sqrt(2 * Math.max(0, p)));
}
