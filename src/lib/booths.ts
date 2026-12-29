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
    description: "A tiny red room with the camera up in the corner. Look up at it.",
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
export function grain(ctx: Ctx, w: number, h: number, alpha: number) {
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

function paper(ctx: Ctx, w: number, h: number, light: string, mid: string, edge: string, floor: string) {
  const r = Math.hypot(w, h);
  ctx.fillStyle = radial(ctx, w * 0.46, h * 0.34, r * 0.74, [[0, light], [0.42, mid], [1, edge]]);
  ctx.fillRect(0, 0, w, h);
  // The paper sweeps forward at the bottom and catches a little more light there.
  ctx.fillStyle = linear(ctx, 0, h * 0.74, 0, h, [[0, "rgba(255,255,255,0)"], [0.45, floor], [1, "rgba(10,20,60,.08)"]]);
  ctx.fillRect(0, h * 0.74, w, h * 0.26);
  // The right side sits slightly further from the key light.
  ctx.fillStyle = linear(ctx, 0, 0, w, 0, [[0, "rgba(255,255,255,.07)"], [0.5, "rgba(255,255,255,0)"], [1, "rgba(10,20,60,.1)"]]);
  ctx.fillRect(0, 0, w, h);
}

function redRoom(ctx: Ctx, w: number, h: number) {
  const cx = w * 0.52;
  const cy = h * 0.6;
  quad(ctx, [[0, 0], [cx, 0], [cx, cy], [0, h * 0.8]],
    linear(ctx, 0, 0, cx, h * 0.3, [[0, "#b3101d"], [0.55, "#dc2430"], [1, "#c41724"]]));
  quad(ctx, [[cx, 0], [w, 0], [w, h * 0.78], [cx, cy]],
    linear(ctx, cx, 0, w, h * 0.25, [[0, "#a90e1a"], [0.4, "#cf1d29"], [1, "#980b16"]]));
  quad(ctx, [[cx, cy], [w, h * 0.78], [w, h], [0, h], [0, h * 0.8]],
    linear(ctx, 0, cy, 0, h, [[0, "#6d0710"], [0.5, "#870c16"], [1, "#4d040b"]]));
  // Soft contact shadow where the walls meet each other and the floor.
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 8; i > 0; i--) {
    ctx.strokeStyle = "rgba(60,0,6,.055)";
    ctx.lineWidth = (w * 0.012 * i) ** 1.02;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, cy);
    ctx.moveTo(0, h * 0.8);
    ctx.lineTo(cx, cy);
    ctx.lineTo(w, h * 0.78);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = radial(ctx, w * 0.44, h * 0.26, h * 0.5, [[0, "rgba(255,120,110,.42)"], [0.5, "rgba(255,70,70,.12)"], [1, "rgba(255,60,60,0)"]]);
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = radial(ctx, w * 0.5, h * 0.42, Math.hypot(w, h) * 0.62, [[0, "rgba(40,0,4,0)"], [0.55, "rgba(40,0,4,.04)"], [1, "rgba(34,0,4,.6)"]]);
  ctx.fillRect(0, 0, w, h);
}

function elevatorCar(ctx: Ctx, w: number, h: number) {
  brushedSteel(ctx, w, h, 11, false, 150);
  const u = Math.min(w, h);
  // Side panel on the left, mirrored dark door on the right.
  const leftX = w * 0.16;
  const doorX = w * 0.8;
  ctx.fillStyle = linear(ctx, 0, 0, leftX, 0, [[0, "rgba(16,20,26,.62)"], [1, "rgba(16,20,26,.24)"]]);
  ctx.fillRect(0, 0, leftX, h);
  ctx.fillStyle = linear(ctx, doorX, 0, w, 0, [[0, "rgba(12,15,20,.74)"], [0.3, "rgba(18,22,29,.5)"], [1, "rgba(10,12,16,.72)"]]);
  ctx.fillRect(doorX, 0, w - doorX, h);
  for (const x of [leftX, doorX, w * 0.5]) {
    const strong = x !== w * 0.5;
    ctx.fillStyle = `rgba(10,13,18,${strong ? 0.75 : 0.32})`;
    ctx.fillRect(x, 0, u * 0.006, h);
    ctx.fillStyle = `rgba(255,255,255,${strong ? 0.5 : 0.24})`;
    ctx.fillRect(x + u * 0.007, 0, u * 0.004, h);
  }
  // Ceiling light spilling down the back wall.
  ctx.fillStyle = linear(ctx, 0, 0, 0, h * 0.42, [[0, "rgba(244,249,255,.72)"], [0.25, "rgba(236,243,252,.3)"], [1, "rgba(230,240,250,0)"]]);
  ctx.fillRect(leftX, 0, doorX - leftX, h * 0.42);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = linear(ctx, 0, h * 0.4, 0, h * 0.45, [[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,.7)"], [1, "rgba(255,255,255,0)"]]);
  ctx.fillRect(0, h * 0.4, w, h * 0.05);
  ctx.restore();
  // Floor display and call buttons.
  const px = w * 0.205;
  const py = h * 0.12;
  const pw = u * 0.15;
  const ph = pw * 1.62;
  ctx.fillStyle = "rgba(10,14,20,.45)";
  ctx.fillRect(px + u * 0.006, py + u * 0.008, pw, ph);
  ctx.fillStyle = "#0b1020";
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = linear(ctx, px, py, px + pw, py + ph, [[0, "#2c62e8"], [1, "#143a9e"]]);
  ctx.fillRect(px + pw * 0.08, py + pw * 0.08, pw * 0.84, ph - pw * 0.16);
  ctx.fillStyle = "#eaf2ff";
  ctx.font = `300 ${pw * 0.66}px "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("4", px + pw * 0.5, py + ph * 0.6);
  quad(ctx, [[px + pw * 0.5, py + ph * 0.13], [px + pw * 0.66, py + ph * 0.27], [px + pw * 0.34, py + ph * 0.27]], "#eaf2ff");
  for (let i = 0; i < 8; i++) {
    const bx = px + pw * (i % 2 ? 0.72 : 0.28);
    const by = py + ph + u * 0.07 + Math.floor(i / 2) * u * 0.062;
    ctx.beginPath();
    ctx.arc(bx, by, u * 0.021, 0, Math.PI * 2);
    ctx.fillStyle = radial(ctx, bx - u * 0.006, by - u * 0.006, u * 0.026, [[0, "#f3f6fa"], [1, "#8b949f"]]);
    ctx.fill();
    ctx.lineWidth = u * 0.003;
    ctx.strokeStyle = i === 3 ? "#7ab2ff" : "rgba(20,26,34,.7)";
    ctx.stroke();
  }
  // Handrail.
  const ry = h * 0.71;
  const rh = u * 0.034;
  ctx.fillStyle = linear(ctx, 0, ry + rh, 0, ry + rh * 3.6, [[0, "rgba(8,11,16,.5)"], [1, "rgba(8,11,16,0)"]]);
  ctx.fillRect(leftX, ry + rh, doorX - leftX, rh * 2.6);
  ctx.fillStyle = linear(ctx, 0, ry, 0, ry + rh, [[0, "#8e98a4"], [0.28, "#fbfdff"], [0.55, "#a4adb8"], [1, "#4d5560"]]);
  ctx.fillRect(leftX, ry, doorX - leftX, rh);
  ctx.fillStyle = linear(ctx, 0, h * 0.72, 0, h, [[0, "rgba(14,18,24,0)"], [1, "rgba(14,18,24,.55)"]]);
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
}

/** Somebody's room by daylight. Only used for sample prints, never behind a real photo. */
function plainRoom(ctx: Ctx, w: number, h: number) {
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
}

/** Paints the wall behind the visitor. "own" paints a stand-in room for sample prints. */
export function paintBackdrop(ctx: Ctx, w: number, h: number, booth: BoothId) {
  if (booth === "sky") paper(ctx, w, h, "#c6dcf6", "#a9c8ec", "#84a9d8", "rgba(226,240,255,.3)");
  else if (booth === "navy") paper(ctx, w, h, "#3c4fa3", "#283885", "#131c50", "rgba(92,112,190,.22)");
  else if (booth === "red") redRoom(ctx, w, h);
  else if (booth === "elevator") elevatorCar(ctx, w, h);
  else plainRoom(ctx, w, h);
  grain(ctx, w, h, booth === "elevator" ? 0.04 : 0.055);
}

function softbox(ctx: Ctx, x: number, y: number, s: number, floorY: number, flip: number) {
  ctx.strokeStyle = "#30353c";
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.4);
  ctx.lineTo(x, floorY);
  ctx.moveTo(x, floorY - s * 0.26);
  ctx.lineTo(x - s * 0.24, floorY + s * 0.03);
  ctx.moveTo(x, floorY - s * 0.26);
  ctx.lineTo(x + s * 0.24, floorY + s * 0.03);
  ctx.stroke();
  ctx.fillStyle = radial(ctx, x + flip * s * 0.2, y, s * 1.7, [[0, "rgba(255,255,255,.75)"], [1, "rgba(255,255,255,0)"]]);
  ctx.fillRect(x - s * 2, y - s * 2, s * 4, s * 4);
  quad(ctx, [[x - flip * s * 0.34, y - s * 0.13], [x + flip * s * 0.04, y - s * 0.52], [x + flip * s * 0.28, y - s * 0.62], [x + flip * s * 0.28, y + s * 0.66], [x + flip * s * 0.04, y + s * 0.56], [x - flip * s * 0.34, y + s * 0.17]], "#23272d");
  quad(ctx, [[x + flip * s * 0.06, y - s * 0.47], [x + flip * s * 0.25, y - s * 0.57], [x + flip * s * 0.25, y + s * 0.61], [x + flip * s * 0.06, y + s * 0.51]], "#fdfeff");
}

function stool(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = radial(ctx, x + s * 0.1, y, s * 0.8, [[0, "rgba(10,16,34,.34)"], [1, "rgba(10,16,34,0)"]]);
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1, 0.28);
  ctx.translate(0, -y);
  ctx.fillRect(x - s, y - s, s * 2.2, s * 2);
  ctx.restore();
  ctx.lineCap = "round";
  ctx.lineWidth = s * 0.065;
  for (const [dx, colour] of [[-0.36, "#b8bfc7"], [0.36, "#8b939d"], [-0.12, "#6d747d"], [0.16, "#7a828b"]] as const) {
    ctx.strokeStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x + dx * s * 0.6, y - s * 0.98);
    ctx.lineTo(x + dx * s, y - (Math.abs(dx) < 0.2 ? s * 0.1 : 0));
    ctx.stroke();
  }
  ctx.fillStyle = "#cfd4da";
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.93, s * 0.42, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fbfcfd";
  ctx.beginPath();
  ctx.ellipse(x, y - s * 1.0, s * 0.42, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A look inside the booth, for the booth directory. */
export function paintRoom(ctx: Ctx, w: number, h: number, booth: BoothId) {
  const s = Math.min(w, h);
  if (booth === "red") {
    redRoom(ctx, w, h);
    stool(ctx, w * 0.53, h * 0.86, s * 0.24);
    ctx.fillStyle = "#1a0305";
    ctx.fillRect(w * 0.08, h * 0.05, s * 0.2, s * 0.1);
    ctx.fillStyle = "#fff4ee";
    ctx.fillRect(w * 0.08 + s * 0.012, h * 0.05 + s * 0.012, s * 0.176, s * 0.076);
    grain(ctx, w, h, 0.1);
    return;
  }
  if (booth === "elevator") {
    elevatorInterior(ctx, w, h);
    return;
  }
  // The shop room around the paper.
  ctx.fillStyle = linear(ctx, 0, 0, 0, h, [[0, "#eef1f4"], [1, "#d3d9e0"]]);
  ctx.fillRect(0, 0, w, h);
  const floorY = h * 0.8;
  ctx.fillStyle = linear(ctx, 0, floorY, 0, h, [[0, "#b7bec7"], [1, "#8f98a3"]]);
  ctx.fillRect(0, floorY, w, h - floorY);
  if (booth === "own") {
    plainRoom(ctx, w, floorY);
    ctx.fillStyle = linear(ctx, 0, floorY, 0, h, [[0, "#c6a683"], [1, "#a5835f"]]);
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, floorY - s * 0.03, w, s * 0.03);
    quad(ctx, [[w * 0.55, floorY], [w * 0.95, floorY], [w * 0.78, h], [w * 0.3, h]], "rgba(255,248,226,.4)");
    stool(ctx, w * 0.42, h * 0.92, s * 0.26);
    grain(ctx, w, h, 0.08);
    return;
  }
  const pw = Math.min(w * 0.62, h * 0.8);
  const px = (w - pw) / 2;
  const top = h * 0.09;
  const sweep = h * 0.76;
  const sheet = makeCanvas(pw, sweep - top + 2);
  paintBackdrop(context(sheet), sheet.width, sheet.height, booth);
  ctx.fillStyle = linear(ctx, px + pw, 0, px + pw + s * 0.09, 0, [[0, "rgba(30,40,60,.3)"], [1, "rgba(30,40,60,0)"]]);
  ctx.fillRect(px + pw, top, s * 0.09, floorY - top);
  ctx.drawImage(sheet, px, top);
  const spread = pw * 0.13;
  const light = booth === "sky" ? "#c9def6" : "#34469a";
  const dark = booth === "sky" ? "#93b5e0" : "#192460";
  const front = Math.min(h * 0.97, sweep + h * 0.21);
  ctx.beginPath();
  ctx.moveTo(px, sweep);
  ctx.lineTo(px + pw, sweep);
  ctx.quadraticCurveTo(px + pw + spread * 0.2, sweep + (front - sweep) * 0.4, px + pw + spread, front);
  ctx.lineTo(px - spread, front);
  ctx.quadraticCurveTo(px - spread * 0.2, sweep + (front - sweep) * 0.4, px, sweep);
  ctx.fillStyle = linear(ctx, 0, sweep - 1, 0, front, [[0, dark], [0.32, light], [1, dark]]);
  ctx.fill();
  // Blend the curve of the paper into the wall behind.
  ctx.fillStyle = linear(ctx, 0, sweep - h * 0.1, 0, sweep + 1, [[0, `${dark}00`], [1, dark]]);
  ctx.fillRect(px, sweep - h * 0.1, pw, h * 0.1 + 1);
  // Roll and stands.
  ctx.fillStyle = "#3a4048";
  ctx.fillRect(px - s * 0.055, top - s * 0.02, s * 0.018, floorY - top + s * 0.05);
  ctx.fillRect(px + pw + s * 0.037, top - s * 0.02, s * 0.018, floorY - top + s * 0.05);
  ctx.fillStyle = linear(ctx, 0, top - s * 0.035, 0, top + s * 0.025, [[0, light], [0.35, "#fff"], [0.6, light], [1, dark]]);
  ctx.fillRect(px - s * 0.03, top - s * 0.035, pw + s * 0.06, s * 0.06);
  stool(ctx, w * 0.5, h * 0.89, s * 0.25);
  softbox(ctx, Math.max(s * 0.13, px - s * 0.17), h * 0.34, s * 0.3, h * 0.92, 1);
  softbox(ctx, Math.min(w - s * 0.13, px + pw + s * 0.17), h * 0.34, s * 0.3, h * 0.92, -1);
  grain(ctx, w, h, 0.03);
}

function elevatorInterior(ctx: Ctx, w: number, h: number) {
  const steel = makeCanvas(w, h);
  const cx = w * 0.58;
  const top = h * 0.2;
  const bottom = h * 0.76;
  const wall = (points: number[][], seed: number, tone: number, shade: [number, string][], x0: number, x1: number) => {
    brushedSteel(context(steel), steel.width, steel.height, seed, false, tone);
    ctx.save();
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(steel, 0, 0, w, h);
    ctx.fillStyle = linear(ctx, x0, 0, x1, 0, shade);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  };
  // Ceiling panels.
  quad(ctx, [[0, 0], [w, 0], [w, h * 0.13], [cx, top], [0, 0]], linear(ctx, 0, 0, w, 0, [[0, "#c9ced2"], [1, "#f4f6f6"]]));
  ctx.strokeStyle = "rgba(90,98,106,.5)";
  ctx.lineWidth = Math.max(1, w * 0.003);
  ctx.beginPath();
  ctx.moveTo(w * 0.3, 0);
  ctx.lineTo(w * 0.79, h * 0.165);
  ctx.moveTo(w * 0.72, 0);
  ctx.lineTo(w * 0.3, h * 0.1);
  ctx.stroke();
  quad(ctx, [[w * 0.42, h * 0.02], [w * 0.62, h * 0.02], [w * 0.68, h * 0.09], [w * 0.5, h * 0.09]], "#fff");
  wall([[0, 0], [cx, top], [cx, bottom], [0, h * 0.98]], 21, 146, [[0, "rgba(20,25,32,.34)"], [0.7, "rgba(20,25,32,.02)"], [1, "rgba(12,16,22,.42)"]], 0, cx);
  wall([[cx, top], [w, h * 0.13], [w, h * 0.88], [cx, bottom]], 34, 162, [[0, "rgba(14,18,24,.36)"], [0.3, "rgba(255,255,255,.12)"], [1, "rgba(20,25,32,.2)"]], cx, w);
  // Floor tiles.
  quad(ctx, [[0, h * 0.98], [cx, bottom], [w, h * 0.88], [w, h], [0, h]], linear(ctx, 0, bottom, 0, h, [[0, "#59636f"], [1, "#434c57"]]));
  ctx.strokeStyle = "rgba(196,208,220,.32)";
  ctx.beginPath();
  for (const t of [0.35, 0.7]) {
    ctx.moveTo(cx + (w - cx) * t, bottom + (h * 0.88 - bottom) * t);
    ctx.lineTo(w * (t - 0.18), h);
  }
  ctx.moveTo(cx * 0.45, bottom + (h * 0.98 - bottom) * 0.55);
  ctx.lineTo(w * 0.86, h);
  ctx.stroke();
  // Reflection line and bright joints.
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = Math.max(1, h * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.985);
  ctx.lineTo(cx, bottom);
  ctx.lineTo(w, h * 0.885);
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.43);
  ctx.bezierCurveTo(w * 0.2, h * 0.455, w * 0.4, h * 0.44, cx, h * 0.46);
  ctx.lineTo(w, h * 0.45);
  ctx.stroke();
  ctx.restore();
  // Doors on the right.
  ctx.strokeStyle = "rgba(14,18,24,.75)";
  ctx.lineWidth = Math.max(1, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(w * 0.77, h * 0.835);
  ctx.lineTo(w * 0.77, h * 0.27);
  ctx.lineTo(w, h * 0.225);
  ctx.moveTo(w * 0.93, h * 0.24);
  ctx.lineTo(w * 0.93, h * 0.87);
  ctx.stroke();
  // Operating panel.
  const px = w * 0.645;
  const py = h * 0.33;
  const pw = w * 0.066;
  ctx.fillStyle = "rgba(226,232,238,.6)";
  ctx.fillRect(px, py, pw, h * 0.27);
  ctx.fillStyle = "#16399b";
  ctx.fillRect(px + pw * 0.16, py + h * 0.012, pw * 0.68, h * 0.05);
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.arc(px + pw * (i % 2 ? 0.7 : 0.3), py + h * 0.09 + Math.floor(i / 2) * h * 0.034, pw * 0.12, 0, 7);
    ctx.fillStyle = i === 4 ? "#6fa8ff" : "#6b747f";
    ctx.fill();
  }
  // Handrail along the left wall.
  const rail = (dy: number, colour: string, width: number) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.745 + dy);
    ctx.lineTo(w * 0.52, h * 0.6 + dy);
    ctx.stroke();
  };
  rail(h * 0.022, "rgba(10,14,20,.35)", h * 0.024);
  rail(0, "#7d8792", h * 0.018);
  rail(-h * 0.004, "#f7fafc", h * 0.007);
  grain(ctx, w, h, 0.06);
}
