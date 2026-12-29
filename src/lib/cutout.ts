import { boxMean } from "./filters";

/**
 * Edge work for the cut-out. Plain arrays and maths, shared by the live view
 * and the worker that finishes each photo, so both light and place the visitor
 * in exactly the same way.
 */
export interface Picture {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** The studio's lamps: a soft-light layer of rgba(248, 251, 255, .46), worked out once per channel. */
const LAMP = [248, 251, 255].map((lamp) => {
  const table = new Uint8ClampedArray(256);
  const s = lamp / 255;
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    const lifted = c <= 0.25 ? ((16 * c - 12) * c + 4) * c : Math.sqrt(c);
    table[i] = 255 * (c + 0.46 * (2 * s - 1) * (lifted - c));
  }
  return table;
});

/** For every pixel along one side: its two neighbours in a smaller grid, and how far it is between them. */
function lerpAxis(size: number, from: number) {
  const low = new Int32Array(size);
  const high = new Int32Array(size);
  const part = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const at = Math.min(from - 1, Math.max(0, ((i + 0.5) * from) / size - 0.5));
    low[i] = at;
    high[i] = Math.min(from - 1, low[i] + 1);
    part[i] = at - low[i];
  }
  return { low, high, part };
}

export function resize(src: Float32Array, sw: number, sh: number, w: number, h: number) {
  const out = new Float32Array(w * h);
  const xs = lerpAxis(w, sw);
  const ys = lerpAxis(h, sh);
  for (let y = 0; y < h; y++) {
    const top = ys.low[y] * sw;
    const bottom = ys.high[y] * sw;
    const ty = ys.part[y];
    for (let x = 0; x < w; x++) {
      const l = xs.low[x];
      const r = xs.high[x];
      const tx = xs.part[x];
      const a = src[top + l] + (src[top + r] - src[top + l]) * tx;
      const b = src[bottom + l] + (src[bottom + r] - src[bottom + l]) * tx;
      out[y * w + x] = a + (b - a) * ty;
    }
  }
  return out;
}

interface Rule {
  radius: number;
  epsilon: number;
  /** Mask values between these become the soft step from room to person. */
  low: number;
  high: number;
}

/**
 * A guided filter in colour. Around every point it learns how the mask follows
 * the picture's colours. That rule is learned on the small picture the model
 * saw and then applied to a larger one, so the edge follows the picture
 * instead of being a small mask stretched up.
 */
export function followEdges(mask: Float32Array, small: Picture, full: Picture, { radius, epsilon, low, high }: Rule) {
  const { width: sw, height: sh, data } = small;
  const n = sw * sh;
  const mean = (src: Float32Array) => boxMean(src, sw, sh, radius);
  const plane = (value: (i: number) => number) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = value(i);
    return out;
  };
  const r = plane((i) => data[i * 4] / 255);
  const g = plane((i) => data[i * 4 + 1] / 255);
  const b = plane((i) => data[i * 4 + 2] / 255);
  const [mr, mg, mb, mm] = [r, g, b, mask].map(mean);
  const [rm, gm, bm] = [r, g, b].map((c) => mean(plane((i) => c[i] * mask[i])));
  const [rr, rg, rb, gg, gb, bb] = [[r, r], [r, g], [r, b], [g, g], [g, b], [b, b]].map(([p, q]) => mean(plane((i) => p[i] * q[i])));
  const kr = new Float32Array(n);
  const kg = new Float32Array(n);
  const kb = new Float32Array(n);
  const k0 = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const R = mr[i];
    const G = mg[i];
    const B = mb[i];
    const M = mm[i];
    const srr = rr[i] - R * R + epsilon;
    const srg = rg[i] - R * G;
    const srb = rb[i] - R * B;
    const sgg = gg[i] - G * G + epsilon;
    const sgb = gb[i] - G * B;
    const sbb = bb[i] - B * B + epsilon;
    const cr = rm[i] - R * M;
    const cg = gm[i] - G * M;
    const cb = bm[i] - B * M;
    const irr = sgg * sbb - sgb * sgb;
    const irg = srb * sgb - srg * sbb;
    const irb = srg * sgb - srb * sgg;
    const igg = srr * sbb - srb * srb;
    const igb = srb * srg - srr * sgb;
    const ibb = srr * sgg - srg * srg;
    const det = srr * irr + srg * irg + srb * irb;
    kr[i] = (irr * cr + irg * cg + irb * cb) / det;
    kg[i] = (irg * cr + igg * cg + igb * cb) / det;
    kb[i] = (irb * cr + igb * cg + ibb * cb) / det;
    k0[i] = M - kr[i] * R - kg[i] * G - kb[i] * B;
  }
  const [ar, ag, ab, a0] = [kr, kg, kb, k0].map(mean);

  const { width: w, height: h, data: px } = full;
  const out = new Float32Array(w * h);
  const xs = lerpAxis(w, sw);
  const ys = lerpAxis(h, sh);
  // Most of the picture is plainly room or plainly person. Only the edge needs the maths.
  const starts = new Int32Array(sw + 1).fill(w);
  for (let x = w - 1; x >= 0; x--) starts[xs.low[x]] = x;
  for (let g = sw - 1; g >= 0; g--) starts[g] = Math.min(starts[g], starts[g + 1]);
  for (let y = 0; y < h; y++) {
    const top = ys.low[y] * sw;
    const bottom = ys.high[y] * sw;
    const ty = ys.part[y];
    for (let g = 0; g < sw; g++) {
      const p = top + g;
      const s = bottom + g;
      const next = g < sw - 1 ? 1 : 0;
      const q = p + next;
      const t = s + next;
      if (mm[p] < 0.004 && mm[t] < 0.004) continue;
      if (mm[p] > 0.99 && mm[t] > 0.99) {
        out.fill(1, y * w + starts[g], y * w + starts[g + 1]);
        continue;
      }
      for (let x = starts[g]; x < starts[g + 1]; x++) {
        const tx = xs.part[x];
        const wq = tx * (1 - ty);
        const ws = (1 - tx) * ty;
        const wt = tx * ty;
        const wp = 1 - wq - ws - wt;
        const i = y * w + x;
        const k = i * 4;
        const follow =
          ((ar[p] * wp + ar[q] * wq + ar[s] * ws + ar[t] * wt) * px[k] +
            (ag[p] * wp + ag[q] * wq + ag[s] * ws + ag[t] * wt) * px[k + 1] +
            (ab[p] * wp + ab[q] * wq + ab[s] * ws + ab[t] * wt) * px[k + 2]) / 255 +
          a0[p] * wp + a0[q] * wq + a0[s] * ws + a0[t] * wt;
        const v = (follow - low) / (high - low);
        out[i] = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
      }
    }
  }
  return out;
}

/** Half the size, averaging every 2 × 2 block. Learning the edge rule needs no more, and costs a quarter. */
export function halve(mask: Float32Array, picture: Picture) {
  const w = picture.width >> 1;
  const h = picture.height >> 1;
  const row = picture.width;
  const small = new Float32Array(w * h);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const from = y * 2 * row + x * 2;
      const to = y * w + x;
      small[to] = (mask[from] + mask[from + 1] + mask[from + row] + mask[from + row + 1]) / 4;
      for (let c = 0; c < 3; c++) {
        const k = from * 4 + c;
        data[to * 4 + c] = (picture.data[k] + picture.data[k + 4] + picture.data[k + row * 4] + picture.data[k + row * 4 + 4]) / 4;
      }
    }
  }
  return { mask: small, picture: { data, width: w, height: h } };
}

/**
 * Lifts the visitor out of the room, in place: edge pixels are a mix of person
 * and room, so the room's share is taken out of their colour. Then the lamps go
 * on and the alpha is written.
 */
export function liftOut(picture: Picture, alpha: Float32Array) {
  const { data, width: w, height: h } = picture;
  const step = 6;
  const gw = Math.ceil(w / step);
  const gh = Math.ceil(h / step);
  // Nearby person colour and nearby room colour, each with its own weight.
  const sums = Array.from({ length: 8 }, () => new Float32Array(gw * gh));
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const i = Math.min(h - 1, gy * step + 2) * w + Math.min(w - 1, gx * step + 2);
      const cell = gy * gw + gx;
      const a2 = alpha[i] * alpha[i];
      const o2 = (1 - alpha[i]) * (1 - alpha[i]);
      const person = a2 * a2 + 1e-6;
      const room = o2 * o2 + 1e-6;
      for (let c = 0; c < 3; c++) {
        sums[c][cell] = person * data[i * 4 + c];
        sums[c + 4][cell] = room * data[i * 4 + c];
      }
      sums[3][cell] = person;
      sums[7][cell] = room;
    }
  }
  const near = sums.map((sum) => boxMean(sum, gw, gh, 2));
  const [pr, pg, pb, pw, rr, rg, rb, rw] = near;
  const person = [pr, pg, pb];
  const room = [rr, rg, rb];
  const xs = lerpAxis(w, gw);
  const ys = lerpAxis(h, gh);
  const [lampR, lampG, lampB] = LAMP;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const k = i * 4;
      const a = alpha[i];
      if (a <= 0.004) {
        data[k + 3] = 0;
        continue;
      }
      if (a < 0.996) {
        const p = ys.low[y] * gw + xs.low[x];
        const q = ys.low[y] * gw + xs.high[x];
        const s = ys.high[y] * gw + xs.low[x];
        const t = ys.high[y] * gw + xs.high[x];
        const tx = xs.part[x];
        const ty = ys.part[y];
        const at = (m: Float32Array) => (m[p] * (1 - tx) + m[q] * tx) * (1 - ty) + (m[s] * (1 - tx) + m[t] * tx) * ty;
        const wp = at(pw);
        const wr = at(rw);
        for (let c = 0; c < 3; c++) {
          const mine = at(person[c]) / wp;
          const theirs = at(room[c]) / wr;
          data[k + c] = mine + a * (data[k + c] - a * mine - (1 - a) * theirs);
        }
      }
      data[k] = lampR[data[k]];
      data[k + 1] = lampG[data[k + 1]];
      data[k + 2] = lampB[data[k + 2]];
      data[k + 3] = a * 255;
    }
  }
}
