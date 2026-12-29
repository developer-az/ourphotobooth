import { LAYOUTS, type LayoutId, type Rect } from "./layouts";
import { even, fibres, inflate, noise, paper, smear, steel, surface, toBox } from "./materials";
import { context, makeCanvas, seeded } from "./random";
import { drawMark, drawSeal, type MarkId } from "./wordmark";

/**
 * The frame collection. A frame is more than a colour: each has its own photo
 * sizes, material, and places for the name, the date, the caption and the code.
 * Not used by the app yet.
 */
export type FrameId = "studio" | "gallery" | "lift" | "film" | "ticket" | "hanji" | "belt" | "snow" | "jelly";

type Ctx = CanvasRenderingContext2D;

export interface Fonts {
  /** Captions: a book serif with full Hangul. */
  serif: string;
  /** Dates and small print. */
  sans: string;
  /** Film edge and ticket print. */
  mono: string;
}

export interface Words {
  caption: string;
  date: Date | null;
  /** Rows of "0" and "1", or null for no code. */
  code: string[] | null;
  mark: MarkId;
  fonts: Fonts;
}

export interface Plan {
  w: number;
  h: number;
  strip: boolean;
  id: LayoutId;
  cells: Rect[];
  cols: number;
  rows: number;
  /** Bottom of the last photo. */
  foot: number;
}

export interface Frame {
  id: FrameId;
  name: string;
  korean: string;
  /** Booths it was made for, best first. */
  booths: ("sky" | "navy" | "red" | "elevator" | "own")[];
  plan: (id: LayoutId) => Plan;
  radius?: (plan: Plan) => number;
  /** The material, under the photos. Drawn once per layout. */
  under: (plan: Plan) => HTMLCanvasElement;
  /** What lies on top of the photos: shadows, snow, a belt. Drawn once per layout. */
  over?: (plan: Plan) => HTMLCanvasElement;
  words: (ctx: Ctx, plan: Plan, words: Words) => void;
}

const two = (n: number) => String(n).padStart(2, "0");
const day = (d: Date, dot = ".") => [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join(dot);

interface Edges { l: number; t: number; r: number; b: number; gx: number; gy: number }

function plan(id: LayoutId, { l, t, r, b, gx, gy }: Edges): Plan {
  const { width, height } = LAYOUTS[id];
  const strip = width === 600;
  const cols = strip ? 1 : 2;
  const rows = { card4: 2, strip4: 4, strip3: 3, card6: 3 }[id];
  const w = (width - l - r - gx * (cols - 1)) / cols;
  const h = (height - t - b - gy * (rows - 1)) / rows;
  const cells = Array.from({ length: cols * rows }, (_, i) => ({ x: l + (i % cols) * (w + gx), y: t + Math.floor(i / cols) * (h + gy), w, h }));
  return { w: width, h: height, strip, id, cells, cols, rows, foot: height - b };
}

function layer({ w, h }: Plan) {
  const canvas = makeCanvas(w, h);
  return { canvas, ctx: context(canvas) };
}

/* ---------- Words ---------- */

const spaced = (ctx: Ctx, px: number) => {
  ctx.letterSpacing = `${px}px`;
};

/** Where a caption breaks best: at a space, else in the middle. */
function halves(text: string) {
  const mid = text.length / 2;
  let at = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === " " && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i;
  return at < 0 ? [text.slice(0, Math.ceil(mid)), text.slice(Math.ceil(mid))] : [text.slice(0, at), text.slice(at + 1)];
}

interface Line {
  font: string;
  weight?: number;
  size: number;
  /** Room for the text. A long caption first takes a second line, then gets smaller. */
  width: number;
  lines?: number;
  align?: CanvasTextAlign;
  track?: number;
}

/** Writes the text with its first baseline at `y` and returns how far down it went. */
function write(ctx: Ctx, text: string, x: number, y: number, { font, weight = 400, size, width, lines = 1, align = "left", track = 0 }: Line) {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  const set = (px: number) => {
    ctx.font = `${weight} ${px}px ${font}`;
    spaced(ctx, track * px);
  };
  set(size);
  const wide = (part: string) => ctx.measureText(part).width;
  const rows = lines > 1 && wide(text) > width ? halves(text) : [text];
  const most = Math.max(...rows.map(wide));
  const px = most > width ? (size * width) / most : size;
  set(px);
  rows.forEach((row, i) => ctx.fillText(row, x, y + i * px * 1.38));
  ctx.restore();
  return (rows.length - 1) * px * 1.38;
}

/** The code in the frame's own ink. On dark frames it sits on a small tag of the frame's light colour. */
function drawCode(ctx: Ctx, code: string[], x: number, y: number, module: number, ink: string, tag?: string) {
  const size = code.length * module;
  if (tag) {
    const quiet = module * 3;
    ctx.fillStyle = tag;
    ctx.beginPath();
    ctx.roundRect(x - quiet, y - quiet, size + quiet * 2, size + quiet * 2, module * 1.5);
    ctx.fill();
  }
  ctx.fillStyle = ink;
  code.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) if (row[rx] === "1") ctx.fillRect(x + rx * module, y + ry * module, module, module);
  });
}

/* ---------- 1. Studio: soft white cotton card with a pressed plate mark ---------- */

const studio: Frame = {
  id: "studio", name: "Studio white", korean: "스튜디오", booths: ["sky", "own"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600 ? { l: 38, t: 38, r: 38, b: 158, gx: 0, gy: 12 } : { l: 60, t: 60, r: 60, b: 176, gx: 14, gy: 14 }),
  under(p) {
    const sheet = paper(p.w, p.h, { colour: "#f7f6f2", seed: 11, tooth: 1.35, cloud: 0.7 });
    const ctx = context(sheet);
    // The plate pressed the paper down a hair around the pictures.
    const [first] = p.cells;
    const out = p.strip ? 11 : 16;
    const box = [first.x - out, first.y - out, p.w - (first.x - out) * 2, p.foot - first.y + out * 2] as const;
    ctx.fillStyle = "rgba(120,112,96,.05)";
    ctx.beginPath();
    ctx.roundRect(...box, 4);
    ctx.fill();
    ctx.save();
    ctx.clip();
    // A step of a tenth of a millimetre: shade under the top and left edge, light on the other two.
    for (let k = 0; k < 5; k++) {
      ctx.lineWidth = 2 + k * 2;
      ctx.strokeStyle = "rgba(92,84,68,.055)";
      ctx.beginPath();
      ctx.moveTo(box[0], box[1] + box[3]);
      ctx.lineTo(box[0], box[1]);
      ctx.lineTo(box[0] + box[2], box[1]);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.3)";
      ctx.beginPath();
      ctx.moveTo(box[0], box[1] + box[3]);
      ctx.lineTo(box[0] + box[2], box[1] + box[3]);
      ctx.lineTo(box[0] + box[2], box[1]);
      ctx.stroke();
    }
    ctx.restore();
    return sheet;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const l = p.cells[0].x;
    const r = p.w - l;
    const room = p.h - p.foot;
    const ink = "#2b3036";
    ctx.fillStyle = ink;
    const codeSize = code ? 75 : 0;
    const base = p.foot + room * (caption ? 0.75 : 0.62);
    const right = r - (code ? codeSize + 24 : 0);
    if (code) drawCode(ctx, code, r - codeSize, p.foot + (room + 14 - codeSize) / 2, 3, ink);
    ctx.fillStyle = ink;
    if (caption) write(ctx, caption, l, p.foot + room * 0.44, { font: fonts.serif, size: p.strip ? 29 : 37, width: right - l });
    drawMark(ctx, mark, { x: l, y: base, width: p.strip ? 176 : 226 });
    ctx.fillStyle = "#6d727a";
    if (date) write(ctx, day(date), right, base, { font: fonts.sans, size: p.strip ? 19 : 22, width: 200, align: "right", track: 0.08 });
  },
};

/* ---------- 2. Gallery: pictures hung high on black, with a label below ---------- */

const gallery: Frame = {
  id: "gallery", name: "Gallery black", korean: "갤러리", booths: ["navy", "red", "elevator"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600 ? { l: 50, t: 50, r: 50, b: id === "strip3" ? 330 : 290, gx: 0, gy: 5 } : { l: 92, t: 92, r: 92, b: 300, gx: 5, gy: 5 }),
  under: (p) => paper(p.w, p.h, { colour: "#131315", seed: 21, tooth: 1, cloud: 0.6 }),
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const l = p.cells[0].x;
    const r = p.w - l;
    const pale = "#eceae4";
    let y = p.foot + (p.strip ? 74 : 84);
    // Left: the title, as on a wall label. The name stays at the very bottom.
    ctx.fillStyle = pale;
    const width = r - l - (code ? 130 : 0);
    if (caption) y += write(ctx, caption, l, y, { font: fonts.serif, size: p.strip ? 31 : 38, width, lines: 2 }) + (p.strip ? 38 : 44);
    ctx.fillStyle = "#96958f";
    if (date) write(ctx, day(date, ". "), l, y, { font: fonts.sans, size: p.strip ? 19 : 21, width: 300, track: 0.03 });
    ctx.fillStyle = pale;
    drawMark(ctx, mark, { x: l, y: p.h - (p.strip ? 54 : 70), width: p.strip ? 168 : 204 });
    if (code) drawCode(ctx, code, r - 84, p.foot + (p.strip ? 50 : 60), 3, "#131315", "#d9d6cd");
  },
};

/* ---------- 3. Lift: a brushed steel panel with cut-outs, an engraved name and a floor display ---------- */

const DOTS: Record<string, string> = {
  "0": "01110100011001110101110011000101110", "1": "00100011000010000100001000010001110", "2": "01110100010000100010001000100011111",
  "3": "11111000100010000010000011000101110", "4": "00010001100101010010111110001000010", "5": "11111100001111000001000011000101110",
  "6": "00110010001000011110100011000101110", "7": "11111000010001000100010000100001000", "8": "01110100011000101110100011000101110",
  "9": "01110100011000101111000010001001100", ".": "00000000000000000000000000110001100", "^": "00100011101111100100001000010000100",
};

/** Letters cut into the metal and filled with black enamel. */
function engrave(ctx: Ctx, draw: () => void) {
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,.62)";
  ctx.translate(1.2, 1.7);
  draw();
  ctx.translate(-1.2, -1.7);
  ctx.fillStyle = "#15181b";
  draw();
  ctx.restore();
}

const lift: Frame = {
  id: "lift", name: "Lift steel", korean: "엘리베이터", booths: ["elevator"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600 ? { l: 46, t: 46, r: 46, b: 200, gx: 0, gy: 26 } : { l: 66, t: 66, r: 66, b: 206, gx: 36, gy: 36 }),
  under(p) {
    const plate = steel(p.w, p.h, 5);
    const ctx = context(plate);
    // The milled outer edge.
    for (const [x, y, w, h, colour] of [[0, 0, p.w, 3, "rgba(255,255,255,.55)"], [0, 0, 3, p.h, "rgba(255,255,255,.35)"], [0, p.h - 4, p.w, 4, "rgba(16,20,24,.5)"], [p.w - 3, 0, 3, p.h, "rgba(16,20,24,.35)"]] as const) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
    }
    // Each window is cut with a small chamfer. Its lower side catches the light from above.
    for (const c of p.cells) {
      const e = 5;
      const side = (colour: string, points: number[]) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
        ctx.fill();
      };
      const [x0, y0, x1, y1] = [c.x, c.y, c.x + c.w, c.y + c.h];
      side("rgba(14,17,20,.72)", [x0 - e, y0 - e, x1 + e, y0 - e, x1, y0, x0, y0]);
      side("rgba(14,17,20,.45)", [x0 - e, y0 - e, x0, y0, x0, y1, x0 - e, y1 + e]);
      side("rgba(255,255,255,.4)", [x1 + e, y0 - e, x1 + e, y1 + e, x1, y1, x1, y0]);
      side("rgba(255,255,255,.75)", [x0 - e, y1 + e, x0, y1, x1, y1, x1 + e, y1 + e]);
      ctx.strokeStyle = "rgba(16,19,22,.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 - e - 0.5, y0 - e - 0.5, c.w + e * 2 + 1, c.h + e * 2 + 1);
    }
    const inset = p.strip ? 22 : 32;
    const s = p.strip ? 7 : 10;
    for (const [x, y, turn] of [[inset, inset, 0.4], [p.w - inset, inset, 1.1], [inset, p.h - inset, 2.2], [p.w - inset, p.h - inset, 0.1]].slice(0, p.strip ? 2 : 4)) {
      // A countersunk screw with a hex socket. Its turned face mirrors two bright wedges.
      ctx.fillStyle = "rgba(10,12,15,.75)";
      ctx.beginPath();
      ctx.arc(x, y, s + 1.6, 0, 7);
      ctx.fill();
      const face = ctx.createConicGradient(turn, x, y);
      for (let i = 0; i <= 8; i++) face.addColorStop(i / 8, i % 4 === 0 ? "#e4e8eb" : i % 2 ? "#a2a9af" : "#6d747b");
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#14171a";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.cos(turn + (i * Math.PI) / 3) * s * 0.42, y + Math.sin(turn + (i * Math.PI) / 3) * s * 0.42);
      ctx.fill();
    }
    return plate;
  },
  over(p) {
    const { canvas, ctx } = layer(p);
    // The plate is two millimetres thick, so it shades the top and left of each picture.
    for (const c of p.cells) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(c.x, c.y, c.w, c.h);
      ctx.clip();
      ctx.shadowColor = "rgba(4,6,9,.85)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 7;
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#0b0d10";
      ctx.strokeRect(c.x - 4.5, c.y - 4.5, c.w + 9, c.h + 9);
      ctx.restore();
    }
    return canvas;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const l = p.cells[0].x;
    const r = p.w - l;
    const mid = p.foot + (p.h - p.foot) / 2;
    let right = r;
    if (date) {
      // The floor display, showing the day.
      const text = `^${two(date.getMonth() + 1)}.${two(date.getDate())}`;
      const dot = p.strip ? (code ? 3.4 : 4) : 5;
      const w = text.length * dot * 6 + dot * 5;
      const h = dot * 13;
      const x = r - w;
      const y = mid - h / 2 + 4;
      ctx.fillStyle = "rgba(255,255,255,.6)";
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 2, w + 6, h + 7, 7);
      ctx.fill();
      ctx.fillStyle = "#0a0c0f";
      ctx.beginPath();
      ctx.roundRect(x - 3, y - 4, w + 6, h + 6, 6);
      ctx.fill();
      ctx.save();
      [...text].forEach((ch, i) => {
        for (let k = 0; k < 35; k++) {
          const on = DOTS[ch][k] === "1";
          const cx = x + dot * 3.5 + i * dot * 6 + (k % 5) * dot;
          const cy = y + dot * 3.5 + Math.floor(k / 5) * dot;
          ctx.fillStyle = on ? "#cfe4ff" : "rgba(120,150,190,.1)";
          ctx.shadowColor = on ? "rgba(74,140,255,.95)" : "transparent";
          ctx.shadowBlur = on ? 7 : 0;
          ctx.beginPath();
          ctx.arc(cx, cy, dot * 0.4, 0, 7);
          ctx.fill();
        }
      });
      ctx.restore();
      right = x - 28;
    }
    if (code) {
      const m = 3;
      drawCode(ctx, code, right - 84, mid - 33, m, "#101316", "#c9cdd0");
      right -= 84 + (p.strip ? 24 : 36);
    }
    engrave(ctx, () => {
      drawMark(ctx, mark, { x: l, y: mid + (caption ? -4 : 18), width: Math.min(p.strip ? 190 : 270, right - l), weight: p.strip ? 16 : 14 });
      if (caption) write(ctx, caption, l, mid + (p.strip ? 40 : 46), { font: fonts.sans, weight: 500, size: p.strip ? 22 : 27, width: right - l, lines: p.strip ? 2 : 1 });
    });
  },
};

/* ---------- 4. Film: developed negatives on the light table ---------- */

const film: Frame = {
  id: "film", name: "Contact film", korean: "필름", booths: ["own", "navy", "red"],
  plan(id) {
    if (LAYOUTS[id].width === 600) return plan(id, { l: 88, t: id === "strip4" ? 60 : 80, r: 24, b: id === "strip4" ? 156 : 190, gx: 0, gy: 16 });
    // Every row is its own length of film.
    const rows = id === "card4" ? 2 : 3;
    const band = 56;
    const gap = 18;
    const top = 20;
    const p = plan(id, { l: 40, t: top + band, r: 40, b: 128 + band, gx: 22, gy: gap + band * 2 });
    return { ...p, rows };
  },
  radius: () => 5,
  under(p) {
    const glow = paper(p.w, p.h, { colour: "#f3f2ec", seed: 31, tooth: 0.35, cloud: 1.1 });
    const ctx = context(glow);
    const rand = seeded(9);
    const grain = even(noise(p.w * p.h, 32));
    const base = surface(p.w, p.h, (i, x, y, out) => {
      const v = grain[i] * 1.5;
      out[0] = 27 + v;
      out[1] = 21 + v;
      out[2] = 18 + v;
    });
    const punch = (x: number, y: number, w: number, h: number) => {
      ctx.fillStyle = "#fbfaf5";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 5);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.55)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };
    const length = (x: number, y: number, w: number, h: number) => {
      ctx.save();
      ctx.shadowColor = "rgba(60,50,36,.5)";
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = "#1b1512";
      ctx.fillRect(x, y, w, h);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(base, 0, 0);
      ctx.fillStyle = "rgba(255,214,170,.14)";
      ctx.fillRect(x, y, w, 1.5);
      ctx.fillRect(x, y, 1.5, h);
      ctx.restore();
    };
    if (p.strip) {
      length(0, 0, p.w, p.h);
      for (let y = 34; y < p.h; y += 74.2) punch(24, y - 17, 27, 36);
    } else {
      for (let row = 0; row < p.rows; row++) {
        const c = p.cells[row * 2];
        const shift = rand() * 20;
        length(0, c.y - 56, p.w, c.h + 112);
        for (let x = 8 + shift - 60; x < p.w; x += 60) {
          punch(x, c.y - 37, 34, 25);
          punch(x, c.y + c.h + 12, 34, 25);
        }
      }
    }
    return glow;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const amber = "#f0a63c";
    const print = (text: string, x: number, y: number, size = 15) => write(ctx, text, x, y, { font: fonts.mono, weight: 500, size, width: 700, track: 0.1 });
    if (p.strip) {
      ctx.fillStyle = amber;
      p.cells.forEach((c, i) => {
        ctx.save();
        ctx.translate(76, c.y + 6);
        ctx.rotate(Math.PI / 2);
        print(`${i + 1}`, 0, 0, 17);
        print(`▸ ${i + 1}A`, c.h * 0.55, 0, 17);
        ctx.restore();
      });
      const l = p.cells[0].x;
      const r = p.w - 24;
      const right = r - (code ? 108 : 0);
      drawMark(ctx, mark, { x: l, y: p.h - 40, width: 178 });
      if (date) write(ctx, day(date, " "), right, p.h - 40, { font: fonts.mono, weight: 500, size: 18, width: 180, align: "right", track: 0.04 });
      if (caption) write(ctx, caption, l, p.foot + 58, { font: fonts.serif, size: 28, width: right - l });
      if (code) drawCode(ctx, code, r - 84, p.foot + (p.h - p.foot - 75) / 2, 3, "#1b1512", "#ecd9b4");
      return;
    }
    ctx.fillStyle = amber;
    p.cells.forEach((c, i) => {
      print(`${i + 1}`, c.x + 6, c.y - 41, 14);
      print(`▸ ${i + 1}A`, c.x + c.w * 0.55, c.y - 41, 14);
      if (i % 2 && date) print(day(date, " "), c.x + 8, c.y + c.h + 52, 14);
    });
    // The label at the foot of the sleeve.
    const y = p.h - 48;
    ctx.fillStyle = "#26211d";
    drawMark(ctx, mark, { x: 40, y, width: 214 });
    const right = p.w - 40 - (code ? 96 : 0);
    if (caption) write(ctx, caption, right, y, { font: fonts.serif, size: 34, width: right - 300, align: "right" });
    else if (date) write(ctx, day(date), right, y, { font: fonts.sans, size: 22, width: 300, align: "right", track: 0.08 });
    if (code) drawCode(ctx, code, p.w - 40 - 75, p.h - 102, 3, "#26211d");
  },
};

/* ---------- 5. Ticket: celadon stock, engraved lines, and a stub to tear off ---------- */

const STUB = 262;

const ticket: Frame = {
  id: "ticket", name: "Admission", korean: "입장권", booths: ["sky", "own"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600 ? { l: 34, t: 34, r: 34, b: STUB + 30, gx: 0, gy: 14 } : { l: 48, t: 48, r: 48, b: STUB + 44, gx: 16, gy: 16 }),
  radius: () => 10,
  under(p) {
    const sheet = paper(p.w, p.h, { colour: "#d3e0d2", seed: 41, tooth: 1.3, cloud: 0.8 });
    const ctx = context(sheet);
    const cut = p.h - STUB;
    // Engraved waves, as on old tickets and banknotes.
    ctx.strokeStyle = "rgba(38,92,74,.26)";
    ctx.lineWidth = 1;
    const waves = (top: number, bottom: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, p.w, bottom - top);
      ctx.clip();
      for (let k = -8; k < (bottom - top) / 9 + 8; k++) {
        ctx.beginPath();
        for (let x = 0; x <= p.w; x += 6) {
          const y = top + k * 9 + Math.sin(x / 46 + k * 0.21) * 16 * Math.sin(x / 210 + 0.6) + Math.sin(x / 17 - k * 0.33) * 3;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    };
    waves(cut, p.h);
    // The tear line: short slits that show the dark behind them.
    for (let x = 9; x < p.w; x += 20) {
      ctx.fillStyle = "rgba(255,255,255,.8)";
      ctx.fillRect(x, cut + 1.6, 11, 2);
      ctx.fillStyle = "rgba(28,46,38,.8)";
      ctx.fillRect(x, cut - 1.2, 11, 2.6);
    }
    return sheet;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const ink = "#1d4a3c";
    const l = p.cells[0].x;
    const r = p.w - l;
    const top = p.h - STUB;
    ctx.fillStyle = ink;
    const right = r - (code ? 116 : 0);
    // The day is the ticket's number.
    if (date) write(ctx, `${two(date.getMonth() + 1)}.${two(date.getDate())}`, l - 5, top + (p.strip ? 116 : 134), { font: fonts.serif, size: p.strip ? 98 : 124, width: right - l - 90, track: -0.03 });
    else write(ctx, "입장권", l - 3, top + (p.strip ? 104 : 116), { font: fonts.serif, size: p.strip ? 72 : 88, width: right - l });
    const base = p.h - (p.strip ? 40 : 46);
    if (caption) write(ctx, caption, l, base - (p.strip ? 44 : 0), { font: fonts.serif, size: p.strip ? 27 : 33, width: p.strip ? right - l : r - l - 280 });
    if (date) {
      write(ctx, String(date.getFullYear()), right, top + 60, { font: fonts.mono, weight: 500, size: p.strip ? 20 : 23, width: 100, align: "right" });
      write(ctx, "입장권", right, top + (p.strip ? 88 : 92), { font: fonts.sans, weight: 500, size: p.strip ? 19 : 22, width: 160, align: "right", track: 0.04 });
    }
    if (p.strip) drawMark(ctx, mark, { x: l, y: base + 6, width: 166 });
    else drawMark(ctx, mark, caption ? { x: r, y: base, width: 214, align: "right" } : { x: l, y: base, width: 214 });
    if (code) {
      ctx.fillStyle = "#dbe6d9";
      ctx.fillRect(r - 87, top + 32, 99, 99);
      drawCode(ctx, code, r - 75, top + 44, 3, ink);
    }
  },
};

/* ---------- 6. Hanji: mulberry paper, an upright caption and a red seal ---------- */

const hanji: Frame = {
  id: "hanji", name: "Hanji", korean: "한지", booths: ["own", "navy", "sky"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600
    ? { l: 34, t: 96, r: 96, b: id === "strip4" ? 190 : 230, gx: 0, gy: 16 }
    : { l: 54, t: 118, r: 140, b: id === "card4" ? 190 : 206, gx: 16, gy: 16 }),
  under(p) {
    const sheet = paper(p.w, p.h, { colour: "#e9dcc6", seed: 51, tooth: 1.5, cloud: 3.2 });
    context(sheet).drawImage(fibres(p.w, p.h, 52, p.strip ? 420 : 840, "#fffaf0", "#8d7350"), 0, 0);
    return sheet;
  },
  over(p) {
    const { canvas, ctx } = layer(p);
    // Printed on the paper itself: fibres run through the picture, and its edge is a little rough.
    const hair = fibres(p.w, p.h, 52, p.strip ? 420 : 840, "#fffaf0", "#8d7350");
    const rand = seeded(53);
    for (const c of p.cells) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(c.x, c.y, c.w, c.h);
      ctx.clip();
      ctx.globalAlpha = 0.24;
      ctx.drawImage(hair, 0, 0);
      ctx.restore();
      ctx.fillStyle = "#e9dcc6";
      const nibble = (x: number, y: number, along: boolean) => {
        const size = 0.5 + rand() ** 3 * 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, along ? size * 2.4 : size, along ? size : size * 2.4, 0, 0, 7);
        ctx.fill();
      };
      for (let x = c.x; x < c.x + c.w; x += 3) for (const y of [c.y, c.y + c.h]) nibble(x + rand() * 3, y, true);
      for (let y = c.y; y < c.y + c.h; y += 3) for (const x of [c.x, c.x + c.w]) nibble(x, y + rand() * 3, false);
    }
    return canvas;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const ink = "#33271c";
    const last = p.cells[p.cells.length - 1];
    const side = last.x + last.w;
    const mid = side + (p.w - side) / 2;
    const l = p.cells[0].x;
    const size = p.strip ? 34 : 44;
    const seal = p.strip ? 40 : 52;
    const sealHeight = seal * 4.6;
    ctx.fillStyle = ink;
    if (caption) {
      const top = p.cells[0].y;
      const room = p.foot - sealHeight - 40 - top;
      const hangul = [...caption].filter((c) => /[가-힣ㄱ-ㆎ]/.test(c)).length > caption.replace(/\s/g, "").length / 2;
      if (hangul) {
        const letters = [...caption];
        const units = letters.reduce((sum, c) => sum + (c === " " ? 0.5 : 1.16), 0);
        const px = Math.min(size, room / units);
        ctx.font = `400 ${px}px ${fonts.serif}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        let y = top + px * 0.9;
        for (const c of letters) {
          ctx.fillText(c, mid, y);
          y += c === " " ? px * 0.5 : px * 1.16;
        }
      } else {
        ctx.save();
        ctx.translate(mid - size * 0.3, top);
        ctx.rotate(Math.PI / 2);
        write(ctx, caption, 0, 0, { font: fonts.serif, size, width: room });
        ctx.restore();
      }
    }
    drawSeal(ctx, mid - seal / 2, p.foot - sealHeight, seal, "#b3321f", "#f1e4cf");
    ctx.fillStyle = ink;
    const base = p.foot + (p.strip ? 62 : 74);
    drawMark(ctx, mark, { x: l, y: base, width: p.strip ? 166 : 208 });
    if (date) write(ctx, day(date, ". "), side - (code ? 96 : 0), base, { font: fonts.serif, size: p.strip ? 23 : 28, width: 260, align: "right" });
    if (code) drawCode(ctx, code, side - 75, p.foot + 34, 3, ink);
  },
};

/* ---------- 7. Belt: pictures to the very edge, held by a red paper band ---------- */

const belt: Frame = {
  id: "belt", name: "Red belt", korean: "빨간 띠지", booths: ["red", "navy"],
  plan(id) {
    const band = BAND[id];
    const p = plan(id, { l: 0, t: 0, r: 0, b: band.size, gx: 6, gy: 6 });
    // Rows below the band move down by its height.
    const cells = p.cells.map((c, i) => (Math.floor(i / p.cols) >= band.after ? { ...c, y: c.y + band.size } : c));
    return { ...p, cells };
  },
  under: (p) => paper(p.w, p.h, { colour: "#7f1219", seed: 61, tooth: 1 }),
  over(p) {
    const { canvas, ctx } = layer(p);
    const { y, size } = bandOf(p);
    ctx.save();
    ctx.shadowColor = "rgba(20,0,2,.75)";
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = "#7f1219";
    ctx.fillRect(-40, y, p.w + 80, size);
    ctx.restore();
    ctx.drawImage(paper(p.w, size, { colour: "#a3141f", seed: 62, tooth: 1.5, cloud: 1.2, linen: [6, 4.2] }), 0, y);
    // The cut edges of the band.
    ctx.fillStyle = "rgba(255,190,180,.35)";
    ctx.fillRect(0, y, p.w, 1.5);
    ctx.fillStyle = "rgba(40,0,4,.5)";
    ctx.fillRect(0, y + size - 2, p.w, 2);
    return canvas;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const { y, size } = bandOf(p);
    const l = p.strip ? 34 : 56;
    const r = p.w - l;
    const pale = "#f8e3d8";
    const mid = y + size / 2;
    const right = r - (code ? 122 : 0);
    if (code) drawCode(ctx, code, r - 84, mid - 37.5, 3, "#6c0d14", "#f3d6c9");
    ctx.fillStyle = pale;
    if (p.strip) {
      drawMark(ctx, mark, { x: l, y: mid + (caption ? 44 : 14), width: 196 });
      if (caption) write(ctx, caption, l, mid - 14, { font: fonts.serif, size: 32, width: right - l });
      if (date) write(ctx, day(date), right, mid + (caption ? 44 : 14), { font: fonts.sans, size: 19, width: 170, align: "right", track: 0.06 });
      return;
    }
    drawMark(ctx, mark, { x: l, y: mid + 16, width: 300 });
    if (caption) write(ctx, caption, right, mid + (date ? -4 : 13), { font: fonts.serif, size: 40, width: right - l - 350, align: "right" });
    if (date) write(ctx, day(date), right, mid + (caption ? 44 : 14), { font: fonts.sans, size: 22, width: 300, align: "right", track: 0.08 });
  },
};

const BAND: Record<LayoutId, { size: number; after: number }> = {
  card4: { size: 188, after: 1 }, card6: { size: 192, after: 2 }, strip4: { size: 156, after: 2 }, strip3: { size: 160, after: 2 },
};

function bandOf(p: Plan) {
  const { size, after } = BAND[p.id];
  return { y: p.cells[after * p.cols].y - size, size };
}

/* ---------- 8. First snow: windows on a winter night ---------- */

/** Snow that settled on a ledge from `x0` to `x1`, deepest off centre. */
function drift(ctx: Ctx, x0: number, x1: number, y: number, deep: number, seed: number) {
  const rand = seeded(seed);
  const a = rand() * 6;
  const b = rand() * 6;
  const top = (x: number) => {
    const u = (x - x0) / (x1 - x0);
    const end = Math.min(1, Math.min(u, 1 - u) * 9);
    return y - deep * Math.sqrt(Math.max(0, end)) * (0.62 + 0.24 * Math.sin(u * 5 + a) + 0.1 * Math.sin(u * 13 + b));
  };
  const shape = (drop: number) => {
    ctx.beginPath();
    ctx.moveTo(x0, y + 1);
    for (let x = x0; x <= x1; x += 3) ctx.lineTo(x, top(x) + drop);
    ctx.lineTo(x1, y + 1);
    ctx.closePath();
  };
  ctx.save();
  ctx.shadowColor = "rgba(8,14,34,.4)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 1;
  shape(0);
  ctx.fillStyle = "#f5f8fd";
  ctx.fill();
  ctx.restore();
  // Blue shade gathers low in the drift.
  ctx.save();
  shape(0);
  ctx.clip();
  for (let k = 1; k <= 6; k++) {
    shape(deep * 0.13 * k + 3);
    ctx.fillStyle = "rgba(108,136,190,.095)";
    ctx.fill();
  }
  ctx.restore();
}

const snow: Frame = {
  id: "snow", name: "First snow", korean: "첫눈", booths: ["navy", "sky"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600 ? { l: 42, t: 126, r: 42, b: 130, gx: 0, gy: 32 } : { l: 64, t: 166, r: 64, b: 140, gx: 40, gy: 46 }),
  under(p) {
    const sky = paper(p.w, p.h, { colour: "#1d2b4d", seed: 71, tooth: 1.1, cloud: 2.4 });
    const ctx = context(sky);
    const rand = seeded(72);
    const flakes = (count: number, size: number, soft: number, alpha: number) => {
      for (let i = 0; i < count; i++) {
        const r = size * (0.6 + rand() * 0.8);
        const x = rand() * p.w;
        const y = rand() * p.h;
        const g = ctx.createRadialGradient(x, y, r * (1 - soft), x, y, r);
        g.addColorStop(0, `rgba(238,244,255,${alpha * (0.5 + rand() * 0.5)})`);
        g.addColorStop(1, "rgba(238,244,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 7);
        ctx.fill();
      }
    };
    const k = p.strip ? 0.5 : 1;
    flakes(620 * k, 2.4, 0.6, 0.75);
    flakes(150 * k, 5.5, 0.55, 0.85);
    flakes(34 * k, 15, 0.35, 0.2);
    return sky;
  },
  over(p) {
    const { canvas, ctx } = layer(p);
    p.cells.forEach((c, i) => {
      // A thin painted window frame, and what the night left on it.
      ctx.strokeStyle = "#e9edf4";
      ctx.lineWidth = 7;
      ctx.strokeRect(c.x - 1, c.y - 1, c.w + 2, c.h + 2);
      ctx.strokeStyle = "rgba(12,20,44,.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(c.x + 3, c.y + 3, c.w - 6, c.h - 6);
      drift(ctx, c.x - 8, c.x + c.w + 8, c.y - 3, p.strip ? 20 : 30, 80 + i);
      drift(ctx, c.x + 3, c.x + c.w - 3, c.y + c.h - 3, p.strip ? 17 : 28, 90 + i);
    });
    return canvas;
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    ctx.fillStyle = "#f2f5fb";
    drawMark(ctx, mark, { x: p.w / 2, y: p.strip ? 70 : 92, width: p.strip ? 226 : 300, align: "center" });
    const l = p.cells[0].x;
    const r = p.w - l;
    const base = p.foot + (p.h - p.foot) / 2 + (p.strip ? 12 : 14);
    if (code) {
      drawCode(ctx, code, r - 78, p.foot + (p.h - p.foot - 75) / 2 + 2, 3, "#1d2b4d", "#dfe6f2");
    }
    const right = r - (code ? 112 : 0);
    ctx.fillStyle = "#f2f5fb";
    if (caption && date && p.strip) {
      write(ctx, caption, l, base - 18, { font: fonts.serif, size: 28, width: right - l });
      ctx.fillStyle = "#aebbd6";
      write(ctx, day(date), l, base + 20, { font: fonts.sans, size: 18, width: 200, track: 0.05 });
    } else if (caption && date) {
      write(ctx, caption, l, base, { font: fonts.serif, size: 35, width: right - l - 200 });
      ctx.fillStyle = "#aebbd6";
      write(ctx, day(date), right, base, { font: fonts.sans, size: 22, width: 200, align: "right", track: 0.05 });
    } else if (caption || date) {
      write(ctx, caption || day(date!), code ? l : p.w / 2, base, { font: caption ? fonts.serif : fonts.sans, size: caption ? (p.strip ? 29 : 36) : p.strip ? 20 : 24, width: right - l, align: code ? "left" : "center", track: caption ? 0 : 0.1 });
    }
  },
};

/* ---------- 9. Jelly: a puffy vinyl frame, blown up around the pictures ---------- */

const jelly: Frame = {
  id: "jelly", name: "Jelly", korean: "말랑", booths: ["sky", "red"],
  plan: (id) => plan(id, LAYOUTS[id].width === 600 ? { l: 50, t: 50, r: 50, b: 196, gx: 0, gy: 36 } : { l: 72, t: 72, r: 72, b: 236, gx: 52, gy: 52 }),
  radius: (p) => (p.strip ? 40 : 62),
  under(p) {
    const { w, h, cells } = p;
    const radius = jelly.radius!(p);
    const seam = p.strip ? 7 : 10;
    const round = inflate(w, h, (x, y) => {
      let d = -toBox(x, y, 0, 0, w, h, p.strip ? 30 : 44) - seam;
      for (const c of cells) d = Math.min(d, toBox(x, y, c.x, c.y, c.w, c.h, radius) - seam);
      return d;
    });
    // Vinyl puckers a little where it is welded.
    const pucker = even(smear(smear(noise(w * h, 91), w, h, 9, 9), w, h, 7, 7));
    for (let i = 0; i < round.length; i++) round[i] = round[i] * 0.72 + pucker[i] * 0.35 * Math.exp(-(((round[i] - 14) / 8) ** 2));
    const box = (v: number, from: number, to: number, soft: number) => 1 / (1 + Math.exp((from - v) / soft)) / (1 + Math.exp((v - to) / soft));
    return surface(w, h, (i, x, y, out) => {
      let nx = ((x ? round[i - 1] : 0) - (x < w - 1 ? round[i + 1] : 0)) / 2;
      let ny = ((y ? round[i - w] : 0) - (y < h - 1 ? round[i + w] : 0)) / 2;
      const nz = 1 / Math.hypot(nx, ny, 1);
      nx *= nz;
      ny *= nz;
      const day = Math.max(0, -0.34 * nx - 0.56 * ny + 0.75 * nz);
      // What the skin mirrors: a long softbox above left, a thin one on the right, the floor below.
      const up = -ny * nz * 2;
      const left = -nx * nz * 2;
      let shine = Math.min(1, box(up, 0.52, 0.8, 0.018) * box(left, -0.5, 0.95, 0.03) * 0.86 + box(left, 0.62, 0.82, 0.02) * box(up, -0.75, 0.42, 0.04) * 0.5 + box(-left, 0.84, 0.93, 0.02) * box(up, -0.5, 0.4, 0.05) * 0.35);
      // The flat weld along the seam is matt.
      shine *= Math.min(1, Math.max(0, round[i] - 5) / 7);
      const deep = Math.min(1, (1 - nz) * 1.25) ** 1.3;
      const weld = Math.exp(-round[i] / 5);
      const lit = 0.55 + day * 0.5;
      const base = [255 - deep * 40 - weld * 26, 150 - deep * 88 - weld * 52, 176 - deep * 70 - weld * 44];
      for (let k = 0; k < 3; k++) out[k] = Math.min(255, base[k] * lit) * (1 - shine) + 255 * shine;
    });
  },
  words(ctx, p, { caption, date, code, mark, fonts }) {
    const l = p.cells[0].x + (p.strip ? 6 : 12);
    const r = p.w - l;
    // Below the long highlight.
    const base = p.h - (p.strip ? 48 : 60);
    const ink = "#a0173b";
    const right = r - (code ? 104 : 0);
    if (code) drawCode(ctx, code, r - 78, base - 70, 3, "#8e1636", "#ffd5df");
    ctx.fillStyle = ink;
    drawMark(ctx, mark, { x: l, y: base, width: p.strip ? 180 : 244, weight: 16 });
    if (caption) write(ctx, caption, l, base - (p.strip ? 42 : 54), { font: fonts.sans, weight: 700, size: p.strip ? 28 : 37, width: right - l });
    if (date) write(ctx, day(date), right, base, { font: fonts.sans, weight: 700, size: p.strip ? 18 : 23, width: 180, align: "right" });
  },
};

export const FRAMES: Frame[] = [studio, gallery, lift, film, ticket, hanji, belt, snow, jelly];
export const frameById = (id: FrameId) => FRAMES.find((frame) => frame.id === id)!;

const sheets = new Map<string, HTMLCanvasElement | undefined>();

function sheet(frame: Frame, p: Plan, part: "under" | "over") {
  const key = `${frame.id}-${p.id}-${part}`;
  if (!sheets.has(key)) sheets.set(key, frame[part]?.(p));
  return sheets.get(key);
}

/** Fills the cell without stretching. Keeps more of the top than the bottom, where faces are. */
function cover(ctx: Ctx, photo: HTMLCanvasElement | ImageBitmap, c: Rect) {
  const k = Math.max(c.w / photo.width, c.h / photo.height);
  const sw = c.w / k;
  const sh = c.h / k;
  ctx.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) * 0.3, sw, sh, c.x, c.y, c.w, c.h);
}

/** Draws one print at print size. */
export function drawFrame(ctx: Ctx, id: FrameId, layout: LayoutId, photos: (HTMLCanvasElement | ImageBitmap | null)[], words: Words) {
  const frame = frameById(id);
  const p = frame.plan(layout);
  ctx.drawImage(sheet(frame, p, "under")!, 0, 0);
  const radius = frame.radius?.(p) ?? 0;
  p.cells.forEach((c, i) => {
    const photo = photos[i];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(c.x, c.y, c.w, c.h, radius);
    ctx.clip();
    if (photo) cover(ctx, photo, c);
    else {
      ctx.fillStyle = "#d9dcdf";
      ctx.fillRect(c.x, c.y, c.w, c.h);
    }
    ctx.restore();
  });
  const over = sheet(frame, p, "over");
  if (over) ctx.drawImage(over, 0, 0);
  words.caption = words.caption.trim();
  frame.words(ctx, p, words);
}
