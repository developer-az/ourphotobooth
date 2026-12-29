import { LETTERS } from "./letters";
import { context, makeCanvas, seeded } from "./random";

/**
 * How the stickers are made: puffy and glossy vinyl, pressed foil, satin ribbon
 * and ink on paper, each on a white backing that a blade cut around the art.
 * Every surface is a height for each pixel, lit from the top left like the frames.
 * Art is drawn in a square of 100 units.
 */
type Ctx = CanvasRenderingContext2D;
type Colour = [number, number, number];

/** Room around the 100 units for the backing and its edge. */
export const MARGIN = 13;
const WHOLE = 100 + MARGIN * 2;
/** Width of the white border, and how far the blade rounds off narrow corners. */
const BORDER = 4.2;
const EASE = 7;

export type Finish = "gloss" | "soft" | "foil" | "ink";

/** One raised piece of a sticker. */
export interface Piece {
  d: string;
  fill?: string;
  /** Drawn as a line of this width instead of filled. */
  line?: number;
  finish?: Finish;
  /** How far in from its edge the surface still rises. */
  rise?: number;
}

export type Art =
  | { kind: "pieces"; pieces: Piece[] }
  | { kind: "bow"; satin: string }
  | { kind: "picture"; src: string }
  | { kind: "click" | "friends" | "love" | "today" | "blush" };

const rgb = (hex: string): Colour => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Colour;

/** How far every pixel lies inside a shape, in pixels. `on` is how much of the pixel the shape covers. Exact, after Felzenszwalb. */
function distance(on: (i: number) => number, w: number, h: number) {
  const far = 1e9;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    // Half-covered pixels put the edge between two pixels, so nothing looks stepped.
    const share = on(i);
    out[i] = share >= 1 ? far : Math.max(0, share) ** 2;
  }
  const n = Math.max(w, h);
  const f = new Float32Array(n);
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  const pass = (start: number, step: number, length: number) => {
    for (let q = 0; q < length; q++) f[q] = out[start + q * step];
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < length; q++) {
      let s = 0;
      for (;;) {
        const p = v[k];
        s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p);
        if (s > z[k] || k === 0) break;
        k--;
      }
      if (s <= z[k]) s = z[k];
      else k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      out[start + q * step] = (q - v[k]) ** 2 + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  return out.map(Math.sqrt);
}

function soften(src: Float32Array, w: number, h: number, r: number) {
  if (r < 1) return src;
  let from = src;
  for (const [step, line, n, m] of [[1, w, w, h], [w, 1, h, w]] as const) {
    const out = new Float32Array(from.length);
    for (let j = 0; j < m; j++) {
      let sum = 0;
      const at = (i: number) => from[j * line + Math.min(n - 1, Math.max(0, i)) * step];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        out[j * line + i * step] = sum / (r * 2 + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
    from = out;
  }
  return from;
}

/**
 * A shape blown up like a balloon: the height of a skin held at the edge. Solved
 * on a coarse grid as a share of the distance to the edge, which is smooth, so
 * the fine grid keeps a clean outline.
 */
function balloon(depth: Float32Array, w: number, h: number, top: number) {
  const n = Math.min(96, Math.max(48, Math.round(w / 3)));
  const skin = new Float32Array((n + 2) * (n + 2));
  const near = new Float32Array(skin.length);
  const at = (x: number, y: number) => (y + 1) * (n + 2) + x + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) near[at(x, y)] = depth[Math.floor(((y + 0.5) * h) / n) * w + Math.floor(((x + 0.5) * w) / n)] * (n / w);
  for (let i = 0; i < skin.length; i++) skin[i] = near[i] * 4;
  for (let round = 0; round < n * 1.35; round++) {
    for (let i = n + 3; i < skin.length - n - 3; i++) if (near[i]) skin[i] += 1.9 * ((skin[i - 1] + skin[i + 1] + skin[i - n - 2] + skin[i + n + 2] + 1) / 4 - skin[i]);
  }
  // Just outside, take over the share of the neighbours, or the edge would sag.
  let share: Float32Array = skin.map((v, i) => (near[i] > 0.7 ? v / near[i] : 0));
  for (let round = 0; round < 3; round++) {
    share = share.map((v, i) => {
      if (v || i < n + 3 || i >= share.length - n - 3) return v;
      const found = [i - 1, i + 1, i - n - 2, i + n + 2].map((j) => share[j]).filter(Boolean);
      return found.length ? found.reduce((a, b) => a + b) / found.length : 0;
    });
  }
  let most = 1;
  const out = depth.map((d, i) => {
    if (!d) return 0;
    const fx = (((i % w) + 0.5) * n) / w - 0.5;
    const fy = ((Math.floor(i / w) + 0.5) * n) / h - 0.5;
    const x = Math.floor(fx);
    const y = Math.floor(fy);
    const [ax, ay] = [fx - x, fy - y];
    const mix = (grid: Float32Array) => (grid[at(x, y)] * (1 - ax) + grid[at(x + 1, y)] * ax) * (1 - ay) + (grid[at(x, y + 1)] * (1 - ax) + grid[at(x + 1, y + 1)] * ax) * ay;
    // The distance has creases along the middle of the shape, so it only counts near the edge.
    const t = Math.min(1, d / (w * 0.05));
    const inner = t * t * (3 - 2 * t);
    const v = Math.sqrt(Math.max(0, mix(share) * d * (n / w) * (1 - inner) + mix(skin) * inner));
    most = Math.max(most, v);
    return v;
  });
  return out.map((v) => (v / most) * top);
}

const band = (v: number, from: number, to: number, soft: number) => 1 / (1 + Math.exp((from - v) / soft)) / (1 + Math.exp((v - to) / soft));

/** What polished metal shows of a studio, by how far it leans: dark floor, horizon, softbox, ceiling. */
const studio = (lean: number) => 0.34 + 0.66 * band(lean, 0.12, 0.62, 0.05) + 0.28 * band(lean, -0.55, -0.3, 0.05) - 0.14 * band(lean, -0.16, 0.06, 0.04) + 0.12 * band(lean, 0.8, 1.4, 0.05);

/** Raises whatever is painted on the layer and lights it. */
function emboss(layer: HTMLCanvasElement, finish: Finish, rise: number, unit: number) {
  const ctx = context(layer, { willReadFrequently: true });
  const { width: w, height: h } = layer;
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;
  const depth = distance((i) => px[i * 4 + 3] / 255, w, h);
  const top = rise * unit;
  // Foil is pressed with a sharp ridge. Everything else is blown up round.
  let height: Float32Array = finish !== "foil" && rise > 7 ? balloon(depth, w, h, top * (finish === "gloss" ? 0.95 : 0.5)) : depth.map((d) => {
    const t = Math.min(1, d / top);
    return finish === "foil" ? t * top * 0.62 : top * Math.sqrt(1 - (1 - t) ** 2) * (finish === "gloss" ? 0.8 : 0.42);
  });
  const blur = Math.max(2.2 / unit, finish === "foil" ? 0.55 : 0.85);
  height = soften(soften(height, w, h, Math.round(blur * unit)), w, h, Math.round(blur * unit * 0.7));
  for (let i = 0; i < w * h; i++) {
    const k = i * 4;
    if (!px[k + 3]) continue;
    const x = i % w;
    let nx = ((x ? height[i - 1] : 0) - (x < w - 1 ? height[i + 1] : 0)) / 2;
    let ny = ((i >= w ? height[i - w] : 0) - (i + w < w * h ? height[i + w] : 0)) / 2;
    const nz = 1 / Math.hypot(nx, ny, 1);
    nx *= nz;
    ny *= nz;
    const day = Math.max(0, -0.34 * nx - 0.56 * ny + 0.75 * nz) / 0.75;
    const up = -ny * nz * 2;
    const left = -nx * nz * 2;
    let light = 1;
    let shine = 0;
    if (finish === "foil") {
      const y = (i / w) | 0;
      light = 0.42 + studio(up * 0.72 + left * 0.42 + (x - y) / w * 0.16) * 0.72;
      shine = Math.max(0, light - 1) * 1.6;
      light = Math.min(1, light);
    } else if (finish === "gloss") {
      light = 0.42 + day * 0.58 + 0.1 * Math.max(0, -up) * (1 - nz);
      shine = Math.min(1, band(up, 0.5, 0.86, 0.03) * band(left, -0.45, 0.95, 0.05) * 0.82 + band(-up, 0.72, 0.9, 0.04) * band(-left, -0.1, 0.75, 0.06) * 0.24);
    } else light = 0.66 + day * 0.34;
    for (let c = 0; c < 3; c++) px[k + c] = Math.min(255, px[k + c] * light) * (1 - shine) + 255 * shine;
  }
  ctx.putImageData(image, 0, 0);
}

/** A canvas of the whole sticker, drawn in units. */
function board(size: number) {
  const canvas = makeCanvas(size, size);
  const ctx = context(canvas, { willReadFrequently: true });
  const unit = size / WHOLE;
  ctx.scale(unit, unit);
  ctx.translate(MARGIN, MARGIN);
  ctx.lineCap = ctx.lineJoin = "round";
  return { canvas, ctx, unit };
}

function raised(onto: Ctx, size: number, finish: Finish, rise: number, paint: (ctx: Ctx) => void) {
  const { canvas, ctx, unit } = board(size);
  paint(ctx);
  if (finish !== "ink") emboss(canvas, finish, rise, unit);
  onto.save();
  onto.setTransform(1, 0, 0, 1, 0, 0);
  // Pieces that lie on others touch them with a little shade.
  if (finish !== "ink") {
    onto.shadowColor = "rgba(40,20,20,.28)";
    onto.shadowBlur = 1.6 * unit;
    onto.shadowOffsetY = 0.7 * unit;
  }
  onto.drawImage(canvas, 0, 0);
  onto.restore();
  canvas.width = canvas.height = 0;
}

/* ---------- Ribbon ---------- */

type Point = [number, number];
type Curve = [Point, Point, Point, Point];

const along = ([a, b, c, d]: Curve, t: number): Point => {
  const u = 1 - t;
  const [k0, k1, k2, k3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [a[0] * k0 + b[0] * k1 + c[0] * k2 + d[0] * k3, a[1] * k0 + b[1] * k1 + c[1] * k2 + d[1] * k3];
};

/** A length of satin between two edges. `s` runs along it and `t` across. `light` is 1 for the plain colour. */
function satin(ctx: Ctx, colour: Colour, one: Curve, two: Curve, bulge: Point, light: (s: number, t: number) => number, end?: (t: number) => number) {
  // Fine enough for the size it is drawn at.
  const fine = ctx.getTransform().a;
  const along1 = Math.min(96, Math.max(20, Math.round(fine * 13)));
  const across = Math.min(72, Math.max(16, Math.round(fine * 10)));
  const spot = (s: number, t: number): Point => {
    const reach = s * (end ? end(t) : 1);
    const a = along(one, reach);
    const b = along(two, reach);
    const out = s * s * 4 * t * (1 - t);
    return [a[0] + (b[0] - a[0]) * t + bulge[0] * out, a[1] + (b[1] - a[1]) * t + bulge[1] * out];
  };
  for (let i = 0; i < along1; i++) {
    for (let j = 0; j < across; j++) {
      const v = light((i + 0.5) / along1, (j + 0.5) / across);
      const shine = Math.max(0, v - 1);
      const [r, g, b] = colour.map((c) => Math.round(Math.min(255, c * Math.min(1, v) ** (0.7 + 1.1 * (1 - c / 255)) + (255 - c) * Math.min(1, shine))));
      ctx.fillStyle = ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = Math.max(0.35, 0.9 / fine);
      ctx.beginPath();
      for (const [x, y] of [spot(i / along1, j / across), spot((i + 1) / along1, j / across), spot((i + 1) / along1, (j + 1) / across), spot(i / along1, (j + 1) / across)]) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function bow(ctx: Ctx, hex: string) {
  const colour = rgb(hex);
  const dark = colour[0] + colour[1] + colour[2] < 200;
  // Black satin shows little but its highlights.
  const sheen = dark ? 0.46 : 0.62;
  const pleats = (t: number, seed: number) => Math.sin(t * 17 + seed) * 0.5 + Math.sin(t * 31 + seed * 2.3) * 0.32 + Math.sin(t * 7.3 + seed * 0.7) * 0.4;
  const flip = (c: Curve): Curve => c.map(([x, y]) => [100 - x, y]) as Curve;
  for (const side of [0, 1]) {
    const turn = (c: Curve) => (side ? flip(c) : c);
    // Tails, with a swallow-tail cut.
    satin(ctx, colour, turn([[46, 52], [40, 62], [31, 72], [19, 84]]), turn([[54, 55], [51, 70], [45, 83], [36, 98]]), [0, 0], (s, t) => {
      const wave = Math.sin(s * 5.4 + t * 1.6 + side * 1.1);
      return 0.76 + 0.2 * wave + sheen * band(wave, 0.72, 1.4, 0.06) * 0.6 + pleats(t, 2 + side) * 0.13 * (1 - s) ** 1.4 - 0.4 * Math.exp(-s * 9);
    }, (t) => 1 - 0.2 * (1 - Math.abs(t * 2 - 1)));
  }
  for (const side of [0, 1]) {
    const turn = (c: Curve) => (side ? flip(c) : c);
    const out = side ? 1 : -1;
    // The far half of the loop, in its own shade.
    satin(ctx, colour, turn([[47, 45], [38, 28], [24, 12], [12, 12]]), turn([[47, 50], [36, 40], [22, 32], [8, 36]]), [out * 5, 0], (s, t) => 0.62 + 0.16 * pleats(t, 5) * (1 - s) - 0.14 * s);
    satin(ctx, colour, turn([[47, 45], [35, 32], [22, 18], [9, 20]]), turn([[47, 55], [36, 62], [22, 74], [11, 70]]), [out * 7, 0], (s, t) => {
      const fold = pleats(t, side ? 1.3 : 4.1);
      const belly = Math.sin(Math.min(1, s * 1.08) * Math.PI);
      const across = band(s + 0.1 * Math.sin(t * 6 + 0.6) + t * 0.1, 0.56, 0.72, 0.035);
      return 0.6 + 0.3 * belly + fold * 0.24 * (1 - s) ** 1.25 + (0.5 - t) * 0.22 + sheen * across * (0.7 + 0.3 * Math.cos(t * 9)) - 0.42 * Math.exp(-s * 10) - 0.22 * band(s, 0.93, 2, 0.02);
    });
  }
  // The knot shades what it holds.
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = "#1a0a10";
  ctx.beginPath();
  ctx.ellipse(50, 51, 10.6, 11.4, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  satin(ctx, colour, [[42.5, 42], [40.5, 47], [40.5, 54], [43, 60]], [[57.5, 42], [59.5, 47], [59.5, 54], [57, 60]], [0, 1.6], (s, t) => {
    const round = Math.sin(t * Math.PI) ** 0.7;
    return 0.5 + 0.4 * round * Math.sin((0.12 + s * 0.8) * Math.PI) + 0.12 * Math.sin(t * 19 + s * 2) * round + sheen * 0.8 * band(t + s * 0.12, 0.3, 0.46, 0.03) * band(s, 0.16, 0.6, 0.06);
  });
}

/* ---------- Words ---------- */

/** One drawn letter with its middle at `x`, `y`. `size` is the height of a Hangul block. */
function letter(ctx: Ctx, name: keyof typeof LETTERS, x: number, y: number, size: number, turn = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(size / 100, size / 100);
  ctx.fill(new Path2D(LETTERS[name]));
  ctx.restore();
}

export const HEART = "M50 91C38 80 7 62 7 34 7 18 18 8 31 8 40 8 47 13 50 21 53 13 60 8 69 8 82 8 93 18 93 34 93 62 62 80 50 91Z";

function heartAt(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.translate(-50, -50);
  ctx.fill(new Path2D(HEART));
  ctx.restore();
}

/** 찰칵!, the sound of a shutter: round letters that jump. */
function click(ctx: Ctx, size: number) {
  raised(ctx, size, "gloss", 4.5, (c) => {
    c.fillStyle = "#e5392f";
    letter(c, "찰", 22, 53, 46, -0.1);
    letter(c, "칵", 63.5, 48, 48, 0.06);
    letter(c, "!", 92.5, 50, 46, 0.15);
  });
}

/** 베프, best friends: two rings that overlap like the two o's of the shop's name. */
function friends(ctx: Ctx) {
  const ring = (x: number) => {
    ctx.beginPath();
    ctx.arc(x, 50, 28.5, 0, 7);
  };
  ctx.fillStyle = "#ffd257";
  ring(28.5);
  ctx.fill();
  ctx.fillStyle = "#f7a3b5";
  ring(71.5);
  ctx.fill();
  ctx.save();
  ring(28.5);
  ctx.clip();
  ctx.fillStyle = "#e8482f";
  ring(71.5);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#23272e";
  letter(ctx, "베", 24.5, 50, 35);
  letter(ctx, "프", 75.5, 50, 35);
}

/** 사랑해, I love you, in red foil. The round letter at the foot of 랑 is a heart. */
function love(ctx: Ctx, size: number) {
  raised(ctx, size, "foil", 2.6, (c) => {
    c.fillStyle = "#e0263c";
    letter(c, "사", 17.5, 46, 40);
    letter(c, "라", 51, 41.5, 40);
    letter(c, "해", 83.5, 46, 40);
  });
  raised(ctx, size, "gloss", 5, (c) => {
    c.fillStyle = "#e0263c";
    heartAt(c, 52, 58.5, 22);
  });
}

/** 오늘의 우리, us today: a stamp, perforated all round. */
function today(ctx: Ctx) {
  const [x, y, w, h] = [11, 1, 78, 98];
  const hole = 2.1;
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = "destination-out";
  const bite = (cx: number, cy: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, hole, 0, 7);
    ctx.fill();
  };
  const [nx, ny] = [12, 15];
  for (let i = 0; i <= nx; i++) for (const cy of [y, y + h]) bite(x + (w * i) / nx, cy);
  for (let i = 1; i < ny; i++) for (const cx of [x, x + w]) bite(cx, y + (h * i) / ny);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#c4d8ee";
  ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
  // Engraved lines, as in the sky of old stamps.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, y + 6, w - 12, h - 12);
  ctx.clip();
  ctx.strokeStyle = "rgba(38,72,132,.2)";
  ctx.lineWidth = 0.45;
  for (let line = 0; line < 60; line++) {
    ctx.beginPath();
    for (let u = 0; u <= w; u += 2) ctx.lineTo(x + u, y + 4 + line * 1.7 + Math.sin(u / 13 + line * 0.1) * 2.2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = ctx.strokeStyle = "#1f3f7c";
  letter(ctx, "오", 31, 26, 20);
  letter(ctx, "늘", 50.5, 25.5, 20);
  letter(ctx, "의", 69, 26, 20);
  letter(ctx, "우", 36.5, 52, 31);
  letter(ctx, "리", 64.5, 52, 31);
  ctx.lineWidth = 1.7;
  for (const cx of [44.6, 55.4]) {
    ctx.beginPath();
    ctx.arc(cx, 79.5, 7.5, 0, 7);
    ctx.stroke();
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(44.6, 79.5, 7.5, 0, 7);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(55.4, 79.5, 7.5, 0, 7);
  ctx.fill();
  ctx.restore();
}

/** Airbrushed cheeks. No backing, the skin shows through. */
function blush(ctx: Ctx) {
  const rand = seeded(4);
  for (const cx of [19, 81]) {
    ctx.save();
    ctx.translate(cx, 50);
    ctx.scale(1, 0.62);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 18);
    glow.addColorStop(0, "rgba(255,112,136,.56)");
    glow.addColorStop(0.5, "rgba(255,122,144,.36)");
    glow.addColorStop(1, "rgba(255,130,150,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, 7);
    ctx.fill();
    ctx.restore();
    // A little glitter, as on the real ones.
    for (let i = 0; i < 16; i++) {
      const a = rand() * 7;
      const r = Math.sqrt(rand()) * 12;
      ctx.fillStyle = `rgba(255,248,240,${0.35 + rand() * 0.5})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, 50 + Math.sin(a) * r * 0.6, 0.3 + rand() * 0.5, 0, 7);
      ctx.fill();
    }
  }
}

/* ---------- Backing ---------- */

export interface Sprite {
  art: HTMLCanvasElement;
  shadow: HTMLCanvasElement | null;
}

/** Lays the art on white vinyl and cuts around it: evenly, and rounder than the art, because a blade cannot turn on the spot. */
function dieCut(art: HTMLCanvasElement, unit: number) {
  const { width: w, height: h } = art;
  const ctx = context(art, { willReadFrequently: true });
  const px = ctx.getImageData(0, 0, w, h).data;
  const reach = distance((i) => 1 - px[i * 4 + 3] / 255, w, h);
  const wide = (BORDER + EASE) * unit;
  const inside = distance((i) => wide - reach[i] + 0.5, w, h);
  const cut = (i: number) => Math.min(1, Math.max(0, inside[i] - EASE * unit + 0.5));
  const backing = makeCanvas(w, h);
  const bctx = context(backing);
  const image = bctx.createImageData(w, h);
  const lip = 0.9 * unit;
  for (let i = 0; i < w * h; i++) {
    const alpha = cut(i);
    if (!alpha) continue;
    // The cut edge of the vinyl: light above and to the left, shade below and to the right.
    const x = i % w;
    const slope = (inside[Math.min(w * h - 1, i + w)] - inside[Math.max(0, i - w)]) * 0.62 + ((x < w - 1 ? inside[i + 1] : inside[i]) - (x ? inside[i - 1] : inside[i])) * 0.38;
    const near = Math.max(0, 1 - (inside[i] - EASE * unit) / lip);
    const v = 252 + Math.min(0, slope) * near * 34;
    image.data[i * 4] = v;
    image.data[i * 4 + 1] = v - 0.5;
    image.data[i * 4 + 2] = v - 3;
    image.data[i * 4 + 3] = alpha * 255;
  }
  bctx.putImageData(image, 0, 0);
  bctx.drawImage(art, 0, 0);
  art.width = art.height = 0;
  return backing;
}

/** The outline as a soft shade. It is laid down separately, so it always falls the same way, however the sticker is turned. */
function shadowOf(art: HTMLCanvasElement) {
  const small = makeCanvas(Math.max(24, art.width / 4), Math.max(24, art.height / 4));
  const ctx = context(small, { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art, 0, 0, small.width, small.height);
  const { width: w, height: h } = small;
  const image = ctx.getImageData(0, 0, w, h);
  let alpha: Float32Array = new Float32Array(w * h).map((_, i) => image.data[i * 4 + 3]);
  const r = Math.max(1, Math.round((1.3 * w) / WHOLE));
  alpha = soften(soften(alpha, w, h, r), w, h, r);
  for (let i = 0; i < w * h; i++) {
    image.data[i * 4] = 24;
    image.data[i * 4 + 1] = 22;
    image.data[i * 4 + 2] = 34;
    image.data[i * 4 + 3] = alpha[i];
  }
  ctx.putImageData(image, 0, 0);
  return small;
}

/** Makes one sticker, `size` pixels wide including its margin. */
export function makeSticker(art: Art, worn: boolean, size: number, picture?: HTMLImageElement): Sprite {
  const { canvas, ctx, unit } = board(size);
  if (art.kind === "pieces") {
    for (const { d, fill = "#ffffff", line, finish = "soft", rise = 5 } of art.pieces) {
      raised(ctx, size, finish, rise, (c) => {
        const path = new Path2D(d);
        c.fillStyle = c.strokeStyle = fill;
        if (line) {
          c.lineWidth = line;
          c.stroke(path);
        } else c.fill(path);
      });
    }
  } else if (art.kind === "bow") bow(ctx, art.satin);
  else if (art.kind === "picture") {
    ctx.imageSmoothingEnabled = false;
    if (picture) ctx.drawImage(picture, 0, 0, 100, 100);
  } else if (art.kind === "click") click(ctx, size);
  else if (art.kind === "friends") friends(ctx);
  else if (art.kind === "love") love(ctx, size);
  else if (art.kind === "today") today(ctx);
  else {
    blush(ctx);
    return { art: canvas, shadow: null };
  }
  // The stamp has its own edge.
  const done = worn || art.kind === "today" ? canvas : dieCut(canvas, unit);
  return { art: done, shadow: shadowOf(done) };
}
