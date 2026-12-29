import { context, makeCanvas, seeded } from "./random";
import type { FinishId } from "./finishes";

export type BoothId = "sky" | "navy" | "red" | "elevator" | "own";

export interface Booth {
  id: BoothId;
  number: number;
  name: string;
  korean: string;
  description: string;
  finish: FinishId;
}

export const BOOTHS: Booth[] = [
  {
    id: "sky", number: 1, name: "Sky blue", korean: "하늘색", finish: "white",
    description: "Seamless pale blue paper and big soft lights. The clean, bright one everybody starts with.",
  },
  {
    id: "navy", number: 2, name: "Navy", korean: "네이비", finish: "white",
    description: "Deep blue paper that makes faces glow. Good with a white shirt or a school look.",
  },
  {
    id: "red", number: 3, name: "Red box", korean: "빨간 박스", finish: "black",
    description: "A tiny red corner. Padded all the way round, so stand close and fill it.",
  },
  {
    id: "elevator", number: 4, name: "Elevator", korean: "엘리베이터", finish: "steel",
    description: "A metal lift with a floor display and a cinematic steel frame. Pose like the doors just opened.",
  },
  {
    id: "own", number: 5, name: "Your own room", korean: "내 방", finish: "white",
    description: "No backdrop. The photos show the room you are really in.",
  },
];

export const boothById = (id: BoothId) => BOOTHS.find((booth) => booth.id === id)!;

type Ctx = CanvasRenderingContext2D;

function quad(ctx: Ctx, points: number[][], fill: string | CanvasGradient) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function radial(ctx: Ctx, x: number, y: number, r: number, stops: [number, string][]) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([at, colour]) => g.addColorStop(at, colour));
  return g;
}

function linear(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([at, colour]) => g.addColorStop(at, colour));
  return g;
}

let noiseTile: HTMLCanvasElement | null = null;
/** Fine grain. It also hides banding in the long soft gradients. */
function grain(ctx: Ctx, w: number, h: number, alpha: number) {
  if (!noiseTile) {
    noiseTile = makeCanvas(160, 160);
    const nctx = context(noiseTile);
    const img = nctx.createImageData(160, 160);
    const rand = seeded(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = ((rand() + rand() + rand()) / 3) * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    nctx.putImageData(img, 0, 0);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = ctx.createPattern(noiseTile, "repeat")!;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Brushed stainless steel: long streaks along one axis plus broad soft reflections. */
export function brushedSteel(ctx: Ctx, w: number, h: number, seed = 3, vertical = false, tone = 150) {
  const rand = seeded(seed);
  const across = Math.round(vertical ? w : h);
  const along = Math.round(vertical ? h : w);
  const strip = makeCanvas(24, Math.max(2, Math.min(across, 1400)));
  const sctx = context(strip);
  const img = sctx.createImageData(strip.width, strip.height);
  for (let y = 0; y < strip.height; y++) {
    const line = (rand() - 0.5) * 30;
    for (let x = 0; x < strip.width; x++) {
      const v = tone + line + (rand() - 0.5) * 13;
      const i = (y * strip.width + x) * 4;
      img.data[i] = v * 0.985;
      img.data[i + 1] = v;
      img.data[i + 2] = v * 1.025;
      img.data[i + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.save();
  if (vertical) {
    ctx.translate(w, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(strip, 0, 0, along, across);
  const sheen: [number, string][] = [[0, "rgba(255,255,255,.05)"]];
  for (let i = 1; i < 9; i++) {
    const v = rand();
    sheen.push([i / 9, v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.85})` : `rgba(24,30,38,${(0.5 - v) * 0.6})`]);
  }
  sheen.push([1, "rgba(24,30,38,.2)"]);
  ctx.fillStyle = linear(ctx, 0, 0, along, across * 0.22, sheen);
  ctx.fillRect(0, 0, along, across);
  ctx.restore();
}

/** Somebody's room by daylight. Only used for sample prints, never behind a real photo. */
export function plainRoom(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = linear(ctx, 0, 0, w, h, [[0, "#f1ede5"], [1, "#d8d1c5"]]);
  ctx.fillRect(0, 0, w, h);
  const x = w * 0.62;
  const y = h * 0.08;
  const ww = w * 0.46;
  const wh = h * 0.44;
  ctx.fillStyle = "#fff";
  ctx.fillRect(x - w * 0.02, y - w * 0.02, ww, wh + w * 0.04);
  ctx.fillStyle = linear(ctx, 0, y, 0, y + wh, [[0, "#cfe3f2"], [1, "#eef5f6"]]);
  ctx.fillRect(x, y, ww, wh);
  ctx.fillStyle = "#fff";
  ctx.fillRect(x + ww * 0.42, y, w * 0.018, wh);
  ctx.fillStyle = "#c4b7a3";
  ctx.fillRect(0, h * 0.3, w * 0.3, h * 0.018);
  const books = ["#8fa3b8", "#c98f86", "#e8dfcf", "#6e7f73", "#b9c3cd"];
  books.forEach((colour, i) => {
    ctx.fillStyle = colour;
    const bh = h * (0.09 + (i % 3) * 0.014);
    ctx.fillRect(w * (0.03 + i * 0.045), h * 0.3 - bh, w * 0.038, bh);
  });
  grain(ctx, w, h, 0.055);
}

/** Fills a shape with soft edges. Canvas shadows blur in every browser, ctx.filter does not. */
function blurred(ctx: Ctx, blur: number, colour: string, trace: () => void) {
  const away = ctx.canvas.width * 3;
  ctx.save();
  ctx.shadowColor = colour;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = away;
  ctx.fillStyle = "#000";
  ctx.translate(-away, 0);
  ctx.beginPath();
  trace();
  ctx.fill();
  ctx.restore();
}

/** A round metal bar, lit along its left side. */
function pole(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number, dark: string, light: string) {
  ctx.lineCap = "round";
  for (const [share, shift, colour] of [[1, 0, dark], [0.55, -0.12, light], [0.2, -0.2, "#ffffff"]] as const) {
    ctx.strokeStyle = colour;
    ctx.globalAlpha = share === 0.2 ? 0.7 : 1;
    ctx.lineWidth = Math.max(0.5, width * share);
    ctx.beginPath();
    ctx.moveTo(x0 + shift * width, y0);
    ctx.lineTo(x1 + shift * width, y1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function stool(ctx: Ctx, x: number, y: number, s: number) {
  const seat = y - s * 0.98;
  blurred(ctx, s * 0.3, "rgba(8,14,34,.5)", () => ctx.ellipse(x + s * 0.12, y, s * 0.46, s * 0.1, 0, 0, Math.PI * 2));
  const legs = [[-0.2, -0.14], [0.22, -0.15], [-0.42, 0], [0.42, 0.01]];
  legs.forEach(([dx, dy], i) => {
    blurred(ctx, s * 0.05, "rgba(8,12,26,.6)", () => ctx.ellipse(x + dx * s, y + dy * s + s * 0.01, s * 0.05, s * 0.018, 0, 0, Math.PI * 2));
    const back = i < 2;
    pole(ctx, x + dx * s * 0.62, seat + s * 0.05, x + dx * s, y + dy * s, s * (back ? 0.034 : 0.044), back ? "#4a5058" : "#646b74", back ? "#8b939d" : "#c9ced5");
  });
  // Foot ring.
  for (const [colour, width, dy] of [["#565d66", 0.036, 0], ["#e3e7ec", 0.014, -0.008]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = s * width;
    ctx.beginPath();
    ctx.ellipse(x, y - s * 0.36 + dy * s, s * 0.345, s * 0.07, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Seat: underside shadow, rim, then the padded top.
  ctx.fillStyle = "rgba(20,24,32,.55)";
  ctx.beginPath();
  ctx.ellipse(x, seat + s * 0.075, s * 0.385, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = linear(ctx, x - s * 0.42, 0, x + s * 0.42, 0, [[0, "#b9bec6"], [0.22, "#f4f6f8"], [0.6, "#c6cbd2"], [1, "#7f868f"]]);
  ctx.beginPath();
  ctx.ellipse(x, seat + s * 0.05, s * 0.42, s * 0.115, 0, 0, Math.PI);
  ctx.ellipse(x, seat, s * 0.42, s * 0.115, 0, Math.PI, 0, true);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, seat, s * 0.42, s * 0.115, 0, 0, Math.PI * 2);
  ctx.fillStyle = radial(ctx, x - s * 0.12, seat - s * 0.03, s * 0.55, [[0, "#ffffff"], [0.55, "#eef0f3"], [1, "#c5cad1"]]);
  ctx.fill();
}

/** The picture for "your own room" in the booth directory. */
export function paintOwnRoom(ctx: Ctx, w: number, h: number) {
  const s = Math.min(w, h);
  const floorY = h * 0.8;
  plainRoom(ctx, w, floorY);
  ctx.fillStyle = linear(ctx, 0, floorY, 0, h, [[0, "#c6a683"], [1, "#a5835f"]]);
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, floorY - s * 0.03, w, s * 0.03);
  quad(ctx, [[w * 0.55, floorY], [w * 0.95, floorY], [w * 0.78, h], [w * 0.3, h]], "rgba(255,248,226,.4)");
  stool(ctx, w * 0.42, h * 0.92, s * 0.26);
  grain(ctx, w, h, 0.08);
}
