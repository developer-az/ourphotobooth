/**
 * Tone filters. Plain pixel maths, so the result is the same in every browser
 * (Safari does not reliably support ctx.filter).
 */
export type FilterId = "none" | "soft" | "cool" | "peach" | "mono" | "film";

type Curve = [number, number][];

interface FilterDef {
  id: FilterId;
  name: string;
  korean: string;
  /** Evens out skin while keeping eyes, hair and edges sharp. */
  skin: number;
  glow: number;
  saturation: number;
  mono?: boolean;
  grain: number;
  r: Curve;
  g: Curve;
  b: Curve;
}

const flat: Curve = [[0, 0], [255, 255]];
const mono: Curve = [[0, 4], [60, 46], [128, 136], [200, 220], [255, 253]];

export const FILTERS: FilterDef[] = [
  { id: "none", name: "As shot", korean: "원본", skin: 0, glow: 0, saturation: 1, grain: 0, r: flat, g: flat, b: flat },
  {
    id: "soft", name: "Milky", korean: "뽀샤시", skin: 0.8, glow: 0.16, saturation: 0.98, grain: 0,
    r: [[0, 2], [40, 40], [128, 156], [200, 229], [255, 255]],
    g: [[0, 2], [40, 40], [128, 153], [200, 226], [255, 255]],
    b: [[0, 6], [40, 45], [128, 160], [200, 232], [255, 255]],
  },
  {
    id: "cool", name: "Cool tone", korean: "쿨톤", skin: 0.65, glow: 0.08, saturation: 0.86, grain: 0,
    r: [[0, 2], [64, 62], [128, 134], [200, 207], [255, 249]],
    g: [[0, 5], [64, 68], [128, 141], [200, 213], [255, 253]],
    b: [[0, 10], [64, 78], [128, 156], [200, 228], [255, 255]],
  },
  {
    id: "peach", name: "Peach", korean: "복숭아", skin: 0.7, glow: 0.12, saturation: 1.02, grain: 0,
    r: [[0, 14], [64, 82], [128, 156], [200, 226], [255, 255]],
    g: [[0, 8], [64, 70], [128, 141], [200, 211], [255, 249]],
    b: [[0, 13], [64, 73], [128, 139], [200, 207], [255, 243]],
  },
  { id: "mono", name: "Black & white", korean: "흑백", skin: 0.45, glow: 0.07, saturation: 1, mono: true, grain: 9, r: mono, g: mono, b: mono },
  {
    id: "film", name: "Old film", korean: "필름", skin: 0.2, glow: 0.06, saturation: 0.84, grain: 13,
    r: [[0, 22], [64, 78], [128, 143], [192, 205], [255, 248]],
    g: [[0, 19], [64, 69], [128, 133], [192, 197], [255, 241]],
    b: [[0, 30], [64, 68], [128, 121], [192, 178], [255, 221]],
  },
];

export const filterById = (id: FilterId) => FILTERS.find((filter) => filter.id === id)!;

function lookup(points: Curve) {
  const table = new Float32Array(256);
  for (let i = 0, k = 0; i < 256; i++) {
    while (k < points.length - 2 && i > points[k + 1][0]) k++;
    const [x0, y0] = points[k];
    const [x1, y1] = points[k + 1];
    table[i] = y0 + ((y1 - y0) * (i - x0)) / (x1 - x0);
  }
  return table;
}

/** Mean over a (2r+1)² window using running sums, so the radius does not change the cost. */
export function boxMean(src: Float32Array, w: number, h: number, r: number) {
  const mid = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) sum += src[row + x];
    for (let x = 0; x < w; x++) {
      const lo = Math.max(0, x - r);
      const hi = Math.min(w - 1, x + r);
      mid[row + x] = sum / (hi - lo + 1);
      if (x + r + 1 < w) sum += src[row + x + r + 1];
      if (x - r >= 0) sum -= src[row + x - r];
    }
  }
  const sums = new Float32Array(w);
  for (let y = 0; y <= Math.min(r, h - 1); y++) for (let x = 0; x < w; x++) sums[x] += mid[y * w + x];
  for (let y = 0; y < h; y++) {
    const count = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1;
    const add = y + r + 1 < h ? (y + r + 1) * w : -1;
    const drop = y - r >= 0 ? (y - r) * w : -1;
    for (let x = 0; x < w; x++) {
      out[y * w + x] = sums[x] / count;
      if (add >= 0) sums[x] += mid[add + x];
      if (drop >= 0) sums[x] -= mid[drop + x];
    }
  }
  return out;
}

export function applyFilter(source: ImageData, id: FilterId): ImageData {
  const def = filterById(id);
  const { width: w, height: h, data } = source;
  const result = new ImageData(new Uint8ClampedArray(data), w, h);
  if (id === "none") return result;
  const px = result.data;
  const n = w * h;
  const luma = new Float32Array(n);
  for (let i = 0; i < n; i++) luma[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];

  // Edge-aware smoothing (a self-guided filter) limited to skin colours.
  const r = Math.max(2, Math.round(w / 75));
  const mean = boxMean(luma, w, h, r);
  const squares = new Float32Array(n);
  for (let i = 0; i < n; i++) squares[i] = luma[i] * luma[i];
  const meanSq = boxMean(squares, w, h, r);
  const eps = 260;
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const variance = Math.max(0, meanSq[i] - mean[i] * mean[i]);
    a[i] = variance / (variance + eps);
    b[i] = mean[i] * (1 - a[i]);
  }
  const meanA = boxMean(a, w, h, r);
  const meanB = boxMean(b, w, h, r);
  const bloom = def.glow ? boxMean(mean, w, h, r * 4) : mean;

  const [lr, lg, lb] = [lookup(def.r), lookup(def.g), lookup(def.b)];
  let noise = 1234567;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    let red = px[k];
    let green = px[k + 1];
    let blue = px[k + 2];
    // Skin sits in a narrow band of chroma whatever its lightness.
    const cb = (blue - luma[i]) * 0.564;
    const cr = (red - luma[i]) * 0.713;
    const skin = Math.max(0, 1 - Math.hypot((cb + 18) / 24, (cr - 20) / 19) ** 2);
    const shift = (meanA[i] * luma[i] + meanB[i] - luma[i]) * def.skin * Math.min(1, skin * 1.6);
    red += shift;
    green += shift;
    blue += shift;
    if (def.mono) red = green = blue = 0.3 * red + 0.59 * green + 0.11 * blue;
    red = lr[red < 0 ? 0 : red > 255 ? 255 : red | 0];
    green = lg[green < 0 ? 0 : green > 255 ? 255 : green | 0];
    blue = lb[blue < 0 ? 0 : blue > 255 ? 255 : blue | 0];
    if (!def.mono && def.saturation !== 1) {
      const y = 0.299 * red + 0.587 * green + 0.114 * blue;
      red = y + (red - y) * def.saturation;
      green = y + (green - y) * def.saturation;
      blue = y + (blue - y) * def.saturation;
    }
    if (def.glow) {
      const light = (bloom[i] / 255) ** 1.6 * def.glow * (0.25 + (0.75 * luma[i]) / 255);
      red += (255 - red) * light;
      green += (255 - green) * light;
      blue += (255 - blue) * light;
    }
    if (def.grain) {
      noise = (Math.imul(noise, 1103515245) + 12345) & 0x7fffffff;
      const speck = (noise / 0x7fffffff - 0.5) * 2 * def.grain;
      red += speck;
      green += speck;
      blue += speck;
    }
    px[k] = red;
    px[k + 1] = green;
    px[k + 2] = blue;
  }
  return result;
}
