import { boxMean } from "./filters";
import { trimSpill } from "./matte";

/**
 * Edge work for the cut-out. Plain arrays and maths, shared by the live view
 * and the worker that finishes every photo and moving frame.
 */
export interface Picture {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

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
        // The rule can overshoot on a fold or a stray highlight. Well inside or outside the mask, the mask wins.
        const near = mm[p] * wp + mm[q] * wq + mm[s] * ws + mm[t] * wt;
        const v = Math.min(near * 12, Math.max((near - 0.86) * 9, (follow - low) / (high - low)));
        out[i] = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
      }
    }
  }
  return out;
}

/** A smaller copy of a mask, where every value is the mean of the ones it stands for. */
export function shrinkMask(mask: ArrayLike<number>, size: number, to: number) {
  const n = size / to;
  const out = new Float32Array(to * to);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[Math.floor(y / n) * to + Math.floor(x / n)] += mask[y * size + x];
  for (let i = 0; i < out.length; i++) out[i] /= n * n;
  return out;
}

/** A smaller copy of a picture, averaged the same way. */
export function shrinkPicture({ data, width: w, height: h }: Picture, tw: number, th: number): Picture {
  const out = new Uint8ClampedArray(tw * th * 4);
  for (let y = 0; y < th; y++) {
    const y0 = Math.floor((y * h) / th);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / th));
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor((x * w) / tw);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / tw));
      const k = (y * tw + x) * 4;
      let r = 0, g = 0, b = 0, a = 0;
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const p = (py * w + px) * 4;
        r += data[p];
        g += data[p + 1];
        b += data[p + 2];
        a += data[p + 3];
      }
      const count = (y1 - y0) * (x1 - x0);
      out[k] = r / count;
      out[k + 1] = g / count;
      out[k + 2] = b / count;
      out[k + 3] = a / count;
    }
  }
  return { data: out, width: tw, height: th };
}

/** Learning the edge rule needs no more than this, and it costs a quarter of the full mask. */
const LEARN = 128;

/** The live edge: the small model's mask, redrawn from the picture's colours. `one` is the mask's value for a certain person. */
export function quickEdge(mask: ArrayLike<number>, size: number, picture: Picture, one = 1) {
  const small = shrinkMask(mask, size, LEARN);
  if (one !== 1) for (let i = 0; i < small.length; i++) small[i] /= one;
  const alpha = followEdges(small, shrinkPicture(picture, LEARN, LEARN), picture, { radius: 2, epsilon: 0.001, low: 0.35, high: 0.9 });
  trimSpill(alpha, picture.data, picture.width);
  return alpha;
}

/**
 * Lifts the visitor out of the room, in place: edge pixels are a mix of person
 * and room, so the room's share is taken out of their colour. Then the alpha is
 * written.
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
      data[k + 3] = a * 255;
    }
  }
}

/**
 * A small cut-out at the size of the full camera picture, in place: smooth along
 * the edge, and the camera's own sharp pixels inside it.
 */
export function enlarge(small: Picture, full: Picture) {
  const { width: sw, height: sh, data: from } = small;
  const { width: w, height: h, data } = full;
  const xs = lerpAxis(w, sw);
  const ys = lerpAxis(h, sh);
  for (let y = 0; y < h; y++) {
    const top = ys.low[y] * sw;
    const bottom = ys.high[y] * sw;
    const ty = ys.part[y];
    for (let x = 0; x < w; x++) {
      const p = (top + xs.low[x]) * 4;
      const q = (top + xs.high[x]) * 4;
      const s = (bottom + xs.low[x]) * 4;
      const t = (bottom + xs.high[x]) * 4;
      const k = (y * w + x) * 4;
      const ap = from[p + 3];
      const aq = from[q + 3];
      const as = from[s + 3];
      const at = from[t + 3];
      const sum = ap + aq + as + at;
      if (sum === 0 || sum > 1012) {
        data[k + 3] = sum === 0 ? 0 : 255;
        continue;
      }
      const tx = xs.part[x];
      // Weighted by alpha, so the colour of see-through pixels never shows.
      const wp = (1 - tx) * (1 - ty) * ap;
      const wq = tx * (1 - ty) * aq;
      const ws = (1 - tx) * ty * as;
      const wt = tx * ty * at;
      const a = wp + wq + ws + wt;
      data[k + 3] = a;
      if (a < 0.5) continue;
      const soft = Math.min(1, Math.max(0, (250 - a) / 46)) / a;
      const keep = 1 - soft * a;
      for (let c = 0; c < 3; c++) data[k + c] = data[k + c] * keep + (from[p + c] * wp + from[q + c] * wq + from[s + c] * ws + from[t + c] * wt) * soft;
    }
  }
}

/** The same picture turned left to right. */
export function mirrored({ data, width, height }: Picture): ImageData {
  const from = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const to = new Uint32Array(from.length);
  for (let y = 0; y < height; y++) for (let x = 0, a = y * width, b = a + width - 1; x < width; x++) to[a + x] = from[b - x];
  return new ImageData(new Uint8ClampedArray(to.buffer), width, height);
}
