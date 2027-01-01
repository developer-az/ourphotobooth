import type { Picture } from "./cutout";
import { boxMean } from "./filters";
import { seeded } from "./random";

/**
 * Puts the cut-out visitor into the booth's light. Plain arrays and maths, so
 * the live view, the photos and every frame of the moving print share it.
 *
 * WHAT A ROOM HAS TO BRING
 *
 * 1. A background: any opaque picture, drawn or rendered or photographed, at
 *    the size of the photo. See `Scene`. Everything about colour is read from
 *    its pixels: which wall is next to which side of the visitor, what the
 *    walls reflect on white clothes, how dark the corners are. So the picture
 *    should be plain sRGB as it is meant to be seen, without camera grain. That
 *    is added here, and so is the visitor's shadow, which has to follow them.
 *    So the picture is of an empty room. It is never
 *    mirrored, also not when a visitor flips the photo, so lettering is fine.
 * 2. A `RoomLight`: what cannot be read from the picture. The rooms have
 *    measured it: `measuredLight` turns the numbers in `rooms/ID.json` into one.
 *
 * Nothing else is tuned per room.
 *
 * It only ever changes colour and brightness, never shape, and it reads the
 * camera's exposure from the whole room instead of from skin. A dark face in a
 * bright room is a dark face, not a photo that needs lightening.
 */
export type Colour = [red: number, green: number, blue: number];

export interface RoomLight {
  /**
   * From the visitor to the main lamp, any length: x to the right of the
   * picture, y down, z towards the camera. A lamp up on the left, in front of
   * the visitor, is [-0.5, -0.7, 0.6]. The shadow falls the other way.
   */
  direction: [x: number, y: number, z: number];
  /** Of the main lamp, 0 to 1 per channel with the largest at 1. Close to white: it falls on skin. */
  colour: Colour;
  /** 0 is a bare bulb with a hard shadow, 1 a lit ceiling with hardly any. */
  softness: number;
  /** The light that comes from everywhere else. It is what is left inside a shadow. */
  ambient: { colour: Colour; amount: number };
  /** How bright the room is meant to feel, 0 to 1. Lifts the visitor's middle tones. */
  brightness: number;
  /** Metres between the visitor and the wall behind. Near walls catch a clear shadow and reflect more. */
  wall: number;
  /** Share of the usual shadow to draw. Below 1 for a picture that already has a visitor's shadow in it. */
  shadow?: number;
  /** Distance to the visitor from the lens, for a reflective rear wall. */
  mirrorCamera?: number;
  /**
   * Measured light on a white card, as nine numbers per colour for any way the
   * card can face: x to the right, y UP, z towards the camera. It replaces the
   * guess of how the lamp falls on the two sides, the top and the bottom.
   */
  sh?: number[][];
}

/** The parts of a rendered room's `room.json` that matter for the light. */
export interface MeasuredRoom {
  camera: { distance: number };
  inverseDepth: { still: number };
  light: {
    sh: number[][];
    key: { direction: number[]; spreadDegrees: number; share: number };
    ambient: number[];
  };
}

const luminance = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

/** Light on a white card that faces (x, y up, z), which has length 1. */
function onCard(sh: number[], x: number, y: number, z: number) {
  return (
    sh[0] * 0.282095 +
    (sh[1] * y + sh[2] * z + sh[3] * x) * 0.488603 +
    (sh[4] * x * y + sh[5] * y * z + sh[7] * x * z) * 1.092548 +
    sh[6] * 0.315392 * (3 * z * z - 1) +
    sh[8] * 0.546274 * (x * x - y * y)
  );
}

export function measuredLight({ camera, inverseDepth, light: { sh, key, ambient } }: MeasuredRoom): RoomLight {
  // What reaches a face that looks at the camera, from the lamp and the walls together.
  const face = [0, 1, 2].map((c) => onCard(sh.map((row) => row[c]), 0, 0, 1));
  const most = Math.max(...face);
  const [x, y, z] = key.direction;
  return {
    direction: [x, -y, z],
    colour: face.map((v) => v / most) as Colour,
    softness: clamp(key.spreadDegrees / 60, 0, 1),
    ambient: { colour: ambient as Colour, amount: clamp(0.3 + (1 - key.share) * 0.6, 0.3, 0.6) },
    brightness: clamp(luminance(face) * 0.6 - 0.05, 0.3, 0.9),
    wall: Math.max(0.3, 1 / inverseDepth.still - camera.distance),
    sh,
  };
}

/** The wall behind the visitor, ready to be stood in front of. */
export interface Scene extends Picture {
  light: RoomLight;
}

/** The room's description turned into the few numbers the pixels need. */
function mix({ direction, colour, softness, ambient, brightness, wall, shadow = 1, sh }: RoomLight) {
  const grey = sh?.map(luminance);
  const [x, y, z] = direction;
  const long = Math.hypot(x, y, z) || 1;
  const near = 1 / (1 + wall);
  // The further the lamp is to the side, the further the shadow slides along the wall.
  const slide = Math.min(0.09, (0.1 * wall) / Math.max(0.35, z / long));
  const mean = (colour[0] + colour[1] + colour[2]) / 3;
  return {
    lamp: 0.06 + brightness * 0.16,
    tint: colour.map((c) => 1 + (c / mean - 1) * 0.9),
    lampX: x / long,
    lampY: y / long,
    /** How much darker the side away from the lamp is. */
    model: 0.34 * (1 - softness * 0.55),
    bounce: 0.5 * near,
    wrap: 0.18 + 0.1 * softness,
    contact: (0.95 - softness * 0.5) * 1.6 * near * near * shadow,
    cast: (1 - softness * 0.7) * near * shadow,
    shiftX: (-x / long) * slide,
    shiftY: (-y / long) * slide,
    shade: ambient.colour.map((c) => c * ambient.amount),
    grey,
    face: grey ? onCard(grey, 0, 0, 1) : 1,
  };
}

/** What the camera made of the room it is in. */
export interface Reading {
  /** The darkest level the camera records. Webcams turn black hair grey. */
  black: number;
  gain: number;
  balance: [number, number, number];
  /** Strength of the camera's own grain, in levels. */
  noise: number;
}

const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v);

/** Reads exposure, white balance and grain off the plain camera picture. */
export function readLight({ data, width: w, height: h }: Picture, alpha: Float32Array): Reading {
  const step = Math.max(2, Math.round(w / 130));
  const room = new Uint32Array(256);
  const person = new Uint32Array(256);
  const rough = new Uint32Array(256);
  const grey = [0, 0, 0, 1e-6];
  const skin = [0, 0, 0, 1e-6];
  let seen = 0;
  let mine = 0;
  let flat = 0;
  for (let y = 1; y < h - 1; y += step) {
    for (let x = 1; x < w - 1; x += step) {
      const i = y * w + x;
      const k = i * 4;
      const r = data[k];
      const g = data[k + 1];
      const b = data[k + 2];
      const luma = (r * 77 + g * 150 + b * 29) >> 8;
      room[luma]++;
      seen++;
      if (alpha[i] > 0.95) {
        person[luma]++;
        mine++;
        if (r > g && g > b * 0.86 && r - g > r * 0.08 && r - g < r * 0.5 && luma > 30) {
          skin[0] += r;
          skin[1] += g;
          skin[2] += b;
          skin[3]++;
        }
      }
      // Greyish and bright, but not blown out: walls, paper, white shirts.
      const top = Math.max(r, g, b);
      if (top > 70 && top < 248 && top - Math.min(r, g, b) < top * 0.2) {
        grey[0] += r;
        grey[1] += g;
        grey[2] += b;
        grey[3]++;
      }
      // Grain: how far a pixel is from its neighbours where nothing else happens.
      const left = data[k - 3];
      const right = data[k + 5];
      const up = data[k + 1 - w * 4];
      const down = data[k + 1 + w * 4];
      if (luma > 24 && luma < 235 && Math.abs(left - right) < 14 && Math.abs(up - down) < 14) {
        rough[Math.min(255, Math.round(Math.abs(g * 4 - left - right - up - down) * 4))]++;
        flat++;
      }
    }
  }
  const at = (counts: Uint32Array, total: number, share: number) => {
    let sum = 0;
    for (let v = 0; v < 256; v++) if ((sum += counts[v]) >= total * share && sum) return v;
    return 255;
  };
  // Haze sits over the whole picture. A visitor in pale clothes, or a room without anything dark, is not haze.
  const black = mine > 60 ? clamp(Math.min(at(person, mine, 0.01), at(room, seen, 0.01) + 6) - 12, 0, 22) : 0;
  const white = Math.max(at(room, seen, 0.97), at(person, mine, 0.95));
  const gain = clamp((206 - black) / Math.max(1, white - black), 1, 1.3) * clamp(1 + (100 - at(room, seen, 0.5)) / 900, 0.97, 1.06);

  // Grey things say what colour the room's light is. They are only half believed: some walls are cream.
  const trust = 0.55 * clamp(grey[3] / (seen * 0.12), 0, 1);
  const mean = (grey[0] + grey[1] + grey[2]) / 3 + 1e-6;
  const balance = [0, 1, 2].map((c) => clamp(1 + ((mean + 1e-6) / (grey[c] + 1e-6) - 1) * trust, 0.9, 1.11)) as [number, number, number];
  // Whatever the shade, skin always has clearly more red than green. Too little of it is a cold camera.
  if (skin[3] > 30) {
    const red = (skin[0] * balance[0]) / (skin[1] * balance[1]);
    if (red < 1.2) {
      const warm = clamp((1.2 / red) ** 0.5, 1, 1.05);
      balance[0] *= warm;
      balance[2] /= warm;
    }
  }
  // Median of |4g - neighbours| is 0.67 × √20 of the grain's deviation. The table counts in quarters.
  const noise = flat > 80 ? clamp(at(rough, flat, 0.5) / 4 / 3.02, 0, 9) : 1.5;
  return { black, gain, balance, noise };
}

/** Moves a live reading along slowly, so the picture never pumps. */
export function steady(old: Reading | null, now: Reading): Reading {
  if (!old) return now;
  const drift = (a: number, b: number) => a + (b - a) * 0.12;
  return {
    black: drift(old.black, now.black),
    gain: drift(old.gain, now.gain),
    balance: old.balance.map((v, c) => drift(v, now.balance[c])) as [number, number, number],
    noise: drift(old.noise, now.noise),
  };
}

function curves(reading: Reading, light: ReturnType<typeof mix>) {
  // A picture the camera left dark is lifted further. A well exposed one hardly is, or dark skin would turn pale.
  const lamp = light.lamp + clamp((reading.gain - 1.04) * 1.1, 0, 0.26);
  return [0, 1, 2].map((c) => {
    const table = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      // Only the darkest tones come down. Skin of any shade keeps its brightness and colour.
      const deep = Math.max(0, i - reading.black * Math.max(0, 1 - i / 78) ** 0.8);
      let v = (deep / 255) * reading.gain * reading.balance[c];
      // Rolls off instead of clipping, so a white shirt keeps its folds.
      if (v > 0.8) v = 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.2));
      const lifted = v <= 0.25 ? ((16 * v - 12) * v + 4) * v : Math.sqrt(v);
      table[i] = 255 * (v + lamp * (lifted - v)) * light.tint[c];
    }
    return table;
  });
}

const TILE = 128;
let speckles: Float32Array | null = null;
/** Grain that stays where it is, so frames of the moving print do not flicker. */
function grainTile() {
  if (speckles) return speckles;
  const rand = seeded(19);
  const raw = new Float32Array(TILE * TILE).map(() => rand() + rand() + rand() + rand() - 2);
  // Camera grain is never one pixel sharp.
  speckles = raw.map((v, i) => {
    const x = i % TILE;
    const y = i - x;
    return (v * 2 + raw[y + ((x + 1) % TILE)] + raw[(i + TILE) % raw.length]) * 0.7;
  });
  return speckles;
}

/** Light changes slowly over the picture, so it is worked out on a grid this many cells wide. */
const GRID = 60;
const FIELDS = 7;

interface Walls {
  scene: Scene;
  gw: number;
  gh: number;
  colour: Float32Array[];
  /** The visitor is a little darker where the room is. */
  fall: Float32Array;
}
let known: Walls[] = [];

/** The wall's colour as it reaches the visitor: blurred, and only worked out once. */
function wallsOf(scene: Scene) {
  const found = known.find((walls) => walls.scene === scene);
  if (found) return found;
  const { width: w, height: h, data } = scene;
  const gw = GRID;
  const gh = Math.max(8, Math.round((GRID * h) / w));
  const colour = [0, 1, 2].map((c) => {
    let cells: Float32Array = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) cells[y * gw + x] = data[(Math.floor(((y + 0.5) * h) / gh) * w + Math.floor(((x + 0.5) * w) / gw)) * 4 + c];
    for (let i = 0; i < 2; i++) cells = boxMean(cells, gw, gh, 4);
    return cells;
  });
  const fall = new Float32Array(gw * gh);
  let bright = 1;
  const luma = colour[0].map((r, i) => {
    const v = r * 0.3 + colour[1][i] * 0.59 + colour[2][i] * 0.11;
    bright = Math.max(bright, v);
    return v;
  });
  const smooth = boxMean(boxMean(luma, gw, gh, 8), gw, gh, 8);
  for (let i = 0; i < fall.length; i++) fall[i] = 1 - 0.2 * clamp(1 - smooth[i] / bright, 0, 1);
  const walls = { scene, gw, gh, colour, fall };
  known = [...known.slice(-2), walls];
  return walls;
}

/**
 * Stands the visitor in the booth: shadow on the wall, the visitor in the
 * booth's light. `cut` is the plain camera colour
 * with its alpha. Returns how much of the picture the visitor fills.
 */
export function stand(cut: Picture, scene: Scene, reading: Reading, out: Uint8ClampedArray) {
  const { width: w, height: h, data } = cut;
  const light = mix(scene.light);
  const { gw, gh, colour, fall } = wallsOf(scene);
  const cells = gw * gh;

  let body: Float32Array = new Float32Array(cells);
  let covered = 0;
  for (let y = 0; y < gh; y++) {
    const y0 = Math.floor((y * h) / gh);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / gh));
    const sy = Math.max(1, (y1 - y0) >> 2);
    for (let x = 0; x < gw; x++) {
      const x0 = Math.floor((x * w) / gw);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / gw));
      const sx = Math.max(1, (x1 - x0) >> 2);
      let sum = 0;
      let count = 0;
      for (let py = y0; py < y1; py += sy) for (let px = x0; px < x1; px += sx, count++) sum += data[(py * w + px) * 4 + 3];
      covered += body[y * gw + x] = sum / count / 255;
    }
  }
  const spread = (r: number) => boxMean(boxMean(body, gw, gh, r), gw, gh, r);
  body = boxMean(body, gw, gh, 1);
  const tight = boxMean(body, gw, gh, 1);
  const wide = spread(5);

  // The steel sees the visitor's back. Only project coverage, never camera RGB.
  // The virtual image lies another wall distance behind the doors. It stays
  // on the same side of the optical axis; the foreground hides it at centre.
  let reflection: Float32Array | undefined;
  const distance = scene.light.mirrorCamera;
  if (distance) {
    const shrink = distance / (distance + 2 * scene.light.wall);
    const projected = new Float32Array(cells);
    const soft = boxMean(body, gw, gh, 2);
    for (let y = 0; y < gh; y++) {
      const sy = Math.floor((y + 0.5 - gh / 2) / shrink + gh / 2);
      if (sy < 0) continue;
      for (let x = 0; x < gw; x++) {
        const sx = Math.floor((x + 0.5 - gw / 2) / shrink + gw / 2);
        if (sx >= 0 && sx < gw) projected[y * gw + x] = soft[Math.min(sy, gh - 1) * gw + sx];
      }
    }
    // Brushed steel diffuses the outline, including where the photo crops the shoulders.
    reflection = boxMean(boxMean(projected, gw, gh, 2), gw, gh, 2);
  }

  // Everything that changes slowly, cell by cell: shadow, open side, rim, lamp, wall colour.
  const field = new Float32Array(cells * FIELDS);
  const behind = (map: Float32Array, x: number, y: number) => map[clamp(Math.round(y), 0, gh - 1) * gw + clamp(Math.round(x), 0, gw - 1)];
  const dx = light.shiftX * gw;
  const dy = light.shiftY * gw;
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      const f = i * FIELDS;
      const contact = light.contact * behind(tight, x - dx * 0.35, y - dy * 0.35);
      const cast = light.cast * behind(wide, x - dx, y - dy);
      field[f] = 1 - (1 - contact) * (1 - cast) * (1 - (reflection ? reflection[i] * 0.32 : 0));
      field[f + 1] = (1 - wide[i]) * light.bounce;
      field[f + 2] = clamp(1 - tight[i], 0, 1) ** 1.5 * light.wrap;
      // The outline leans away from the body, so its slope says which side faces the lamp. The middle, with the face, has none.
      const leanX = wide[y * gw + Math.max(0, x - 1)] - wide[y * gw + Math.min(gw - 1, x + 1)];
      const leanY = wide[Math.max(0, y - 1) * gw + x] - wide[Math.min(gh - 1, y + 1) * gw + x];
      let lit = 1 + light.model * clamp((leanX * light.lampX + leanY * light.lampY) * 5, -0.6, 0.35);
      if (light.grey) {
        const nx = leanX * 7;
        const ny = -leanY * 7;
        const long = Math.hypot(nx, ny, 1);
        // The visitor's own room has shaded them already, so only part of the booth's shading goes on top.
        lit = clamp(1 + 0.5 * (onCard(light.grey, nx / long, ny / long, 1 / long) / light.face - 1), 0.72, 1.14);
      }
      field[f + 3] = fall[i] * lit;
      for (let c = 0; c < 3; c++) field[f + 4 + c] = colour[c][i];
    }
  }

  const [lr, lg, lb] = curves(reading, light);
  const [sr, sg, sb] = light.shade;
  const wall = scene.data;
  const tile = grainTile();
  const speck = clamp(reading.noise, 1, 6);
  const row = new Float32Array(gw * FIELDS);
  const now = new Float32Array(FIELDS);
  const slope = new Float32Array(FIELDS);
  for (let y = 0; y < h; y++) {
    const fy = clamp(((y + 0.5) * gh) / h - 0.5, 0, gh - 1);
    const top = Math.min(gh - 2, Math.floor(fy));
    const ty = fy - top;
    for (let i = 0, a = top * gw * FIELDS, b = a + gw * FIELDS; i < row.length; i++) row[i] = field[a + i] + (field[b + i] - field[a + i]) * ty;
    const grain = (y % TILE) * TILE;
    let cell = -1;
    for (let x = 0; x < w; x++) {
      const fx = clamp(((x + 0.5) * gw) / w - 0.5, 0, gw - 1.001);
      const c0 = fx | 0;
      if (c0 !== cell) {
        cell = c0;
        for (let f = 0; f < FIELDS; f++) {
          now[f] = row[c0 * FIELDS + f];
          slope[f] = row[(c0 + 1) * FIELDS + f] - now[f];
        }
      }
      const t = fx - c0;
      const k = (y * w + x) * 4;
      const a = data[k + 3] / 255;
      const lit = now[3] + slope[3] * t;
      let r = 0;
      let g = 0;
      let b = 0;
      if (a < 1) {
        const shadow = now[0] + slope[0] * t;
        const n = tile[grain + (x % TILE)] * speck;
        r = wall[k] * (1 - shadow * (1 - sr)) + n;
        g = wall[k + 1] * (1 - shadow * (1 - sg)) + n;
        b = wall[k + 2] * (1 - shadow * (1 - sb)) + n;
      }
      if (a > 0) {
        let pr = lr[data[k]];
        let pg = lg[data[k + 1]];
        let pb = lb[data[k + 2]];
        const cr = now[4] + slope[4] * t;
        const cg = now[5] + slope[5] * t;
        const cb = now[6] + slope[6] * t;
        const most = Math.max(cr, cg, cb) + 1;
        const high = Math.max(pr, pg, pb) + 1;
        const low = Math.min(pr, pg, pb);
        // Pale cloth picks up the walls most. Skin has colour of its own and takes much less.
        const pale = clamp((high - 90) / 110, 0, 1) * clamp(1 - ((high - low) / high) * 3.4, 0, 1);
        const side = (now[1] + slope[1] * t) * (0.35 + pale * 0.9);
        pr *= 1 - side * (1 - cr / most);
        pg *= 1 - side * (1 - cg / most);
        pb *= 1 - side * (1 - cb / most);
        const rim = now[2] + slope[2] * t;
        pr += (cr - pr) * rim;
        pg += (cg - pg) * rim;
        pb += (cb - pb) * rim;
        r += (pr * lit - r) * a;
        g += (pg * lit - g) * a;
        b += (pb * lit - b) * a;
      }
      out[k] = r;
      out[k + 1] = g;
      out[k + 2] = b;
      out[k + 3] = 255;
    }
  }
  return covered / cells;
}
