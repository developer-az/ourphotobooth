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
    description: "A tiny red corner. Set your camera up high and look up at it.",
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

function trail(ctx: Ctx, points: number[][]) {
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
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

/** A tall softbox on a stand, turned towards the middle. `flip` is 1 on the left, -1 on the right. */
function softbox(ctx: Ctx, x: number, y: number, s: number, floorY: number, flip: number) {
  const at = (points: number[][]) => points.map(([px, py]) => [x + px * s * flip, y + py * s]);
  // Stand, with its feet in perspective.
  blurred(ctx, s * 0.14, "rgba(10,14,24,.5)", () => ctx.ellipse(x, floorY, s * 0.34, s * 0.06, 0, 0, Math.PI * 2));
  pole(ctx, x, y + s * 0.3, x, floorY - s * 0.06, s * 0.034, "#15181c", "#5d646d");
  for (const [dx, dy] of [[-0.27, 0.03], [0.25, 0.05], [0.05, -0.04]]) pole(ctx, x, floorY - s * 0.24, x + dx * s, floorY + dy * s, s * 0.024, "#15181c", "#545b64");
  pole(ctx, x - flip * s * 0.2, y + s * 0.03, x, y + s * 0.34, s * 0.04, "#15181c", "#4c535c");
  // Lamp head behind the box.
  quad(ctx, at([[-0.46, -0.07], [-0.22, -0.1], [-0.22, 0.14], [-0.46, 0.11]]), linear(ctx, 0, y - s * 0.1, 0, y + s * 0.14, [[0, "#4a5059"], [0.4, "#22262b"], [1, "#0c0e11"]]));
  // Fabric sides, narrowing towards the lamp.
  const back = [[-0.24, -0.16], [-0.24, 0.2]];
  const front = [[0.02, -0.76], [0.24, -0.9], [0.24, 0.94], [0.02, 0.8]];
  quad(ctx, at([back[0], front[0], front[3], back[1]]), linear(ctx, x - flip * s * 0.24, y, x + flip * s * 0.02, y, [[0, "#0f1114"], [0.6, "#2c3037"], [1, "#1a1d22"]]));
  quad(ctx, at([back[0], front[0], [0.02, 0.02], [-0.24, 0.02]]), "rgba(120,130,144,.16)");
  ctx.strokeStyle = "rgba(150,160,174,.3)";
  ctx.lineWidth = Math.max(0.6, s * 0.006);
  ctx.beginPath();
  for (const [from, to] of [[back[0], front[0]], [back[1], front[3]], [[-0.24, 0.02], [0.02, 0.02]]]) {
    const [p, q] = at([from, to]);
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();
  // The lit front: a dark lip, then cloth that is brightest over the lamp.
  quad(ctx, at(front), "#14171b");
  const cloth = at([[0.035, -0.72], [0.225, -0.85], [0.225, 0.89], [0.035, 0.76]]);
  quad(ctx, cloth, linear(ctx, 0, y - s * 0.86, 0, y + s * 0.9, [[0, "#cfd8e4"], [0.22, "#f3f7fc"], [0.5, "#ffffff"], [0.78, "#f1f5fb"], [1, "#c6d0dd"]]));
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  blurred(ctx, s * 0.5, "rgba(236,244,255,.6)", () => trail(ctx, cloth));
  blurred(ctx, s * 1.3, "rgba(214,230,255,.32)", () => trail(ctx, cloth));
  ctx.restore();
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
  if (booth === "sky" || booth === "navy") {
    paperStudio(ctx, w, h, booth);
    return;
  }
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

/** The sky blue and navy booths: a small room with a roll of paper, two softboxes and a stool. */
function paperStudio(ctx: Ctx, w: number, h: number, booth: "sky" | "navy") {
  const sky = booth === "sky";
  const s = Math.min(w, h);
  // The back wall, seen straight on. Everything else runs towards the viewer from its corners.
  const half = Math.min(w * 0.4, h * 0.5);
  const cx = w * 0.5;
  const left = cx - half;
  const right = cx + half;
  const top = h * 0.12;
  const foot = h * 0.72;
  const out = Math.max(half * 0.62, cx - half + 1);
  const x0 = left - out;
  const x1 = right + out;
  const y0 = top - out * 0.42;
  const y1 = foot + out * 0.62;

  const wall = sky ? ["#eceef0", "#c9ced4", "#9fa7b0"] : ["#5a616e", "#3b414d", "#20242d"];
  quad(ctx, [[0, 0], [w, 0], [w, h], [0, h]], wall[1]);
  // Ceiling with a recessed strip light and the rail the lamps hang from.
  quad(ctx, [[x0, y0], [x1, y0], [right, top], [left, top]], linear(ctx, 0, 0, 0, top, sky ? [[0, "#aab1b9"], [1, "#e3e6ea"]] : [[0, "#1a1d25"], [1, "#383e4a"]]));
  // Side walls, darker towards the viewer.
  quad(ctx, [[x0, y0], [left, top], [left, foot], [x0, y1]], linear(ctx, 0, 0, left, 0, [[0, wall[2]], [0.7, wall[1]], [1, wall[0]]]));
  quad(ctx, [[right, top], [x1, y0], [x1, y1], [right, foot]], linear(ctx, right, 0, w, 0, [[0, wall[1]], [0.3, wall[1]], [1, wall[2]]]));
  // Back wall.
  ctx.fillStyle = radial(ctx, cx, h * 0.34, half * 1.5, [[0, wall[0]], [0.7, wall[1]], [1, wall[2]]]);
  ctx.fillRect(left, top, half * 2, foot - top);
  // Polished concrete floor: cloudy, with a dim reflection of the back wall.
  const concrete = [[x0, y1], [left, foot], [right, foot], [x1, y1], [x1, h + 1], [x0, h + 1]];
  quad(ctx, concrete, linear(ctx, 0, foot, 0, h, sky ? [[0, "#c3c7cc"], [0.35, "#a4aab1"], [1, "#747b84"]] : [[0, "#5b616c"], [0.35, "#434954"], [1, "#24282f"]]));
  ctx.save();
  ctx.beginPath();
  trail(ctx, concrete);
  ctx.clip();
  const rand = seeded(sky ? 41 : 43);
  for (let i = 0; i < 46; i++) {
    const y = foot + rand() ** 1.5 * (h - foot);
    const r = s * (0.03 + rand() * 0.12);
    ctx.save();
    ctx.translate(rand() * w, y);
    ctx.scale(1, 0.24);
    ctx.fillStyle = radial(ctx, 0, 0, r, [[0, rand() > 0.5 ? "rgba(255,255,255,.09)" : "rgba(12,16,24,.1)"], [1, "rgba(128,128,128,0)"]]);
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.restore();
  // Skirting boards and the shade that gathers in the corners.
  const board = s * 0.022;
  const trim = sky ? "#f6f7f8" : "#6b7280";
  quad(ctx, [[left, foot - board], [right, foot - board], [right, foot], [left, foot]], trim);
  quad(ctx, [[left, foot - board], [left, foot], [x0, y1], [x0, y1 - board * 2.2]], sky ? "#d5d9de" : "#4b515d");
  quad(ctx, [[right, foot - board], [right, foot], [x1, y1], [x1, y1 - board * 2.2]], sky ? "#cbd0d6" : "#454b56");
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  const corner = (points: number[][], blur: number, colour: string) => blurred(ctx, blur, colour, () => trail(ctx, points));
  for (const x of [left, right]) corner([[x - s * 0.008, top], [x + s * 0.008, top], [x + s * 0.008, foot], [x - s * 0.008, foot]], s * 0.1, "rgba(10,14,24,.55)");
  corner([[left, top - s * 0.006], [right, top - s * 0.006], [right, top + s * 0.006], [left, top + s * 0.006]], s * 0.09, "rgba(10,14,24,.5)");
  for (const [bx, ex, ey, sy] of [[left, x0, y1, foot], [right, x1, y1, foot], [left, x0, y0, top], [right, x1, y0, top]]) corner([[bx, sy - 2], [bx, sy + 2], [ex, ey + 3], [ex, ey - 3]], s * 0.06, "rgba(10,14,24,.5)");
  corner([[left, foot], [right, foot], [right, foot + s * 0.01], [left, foot + s * 0.01]], s * 0.07, "rgba(8,12,20,.6)");
  ctx.restore();

  // Ceiling rail across the room.
  const railY = top - (top - Math.max(y0, 0)) * 0.42;
  quad(ctx, [[0, railY - s * 0.011], [w, railY - s * 0.011], [w, railY + s * 0.011], [0, railY + s * 0.011]], linear(ctx, 0, railY - s * 0.011, 0, railY + s * 0.011, [[0, "#8c949e"], [0.3, "#3a3f47"], [1, "#14171b"]]));

  // The paper: a wide roll on brackets, down the wall, and out over the floor in one curve.
  const pw = half * 1.44;
  const px = cx - pw / 2;
  const rollY = top + s * 0.052;
  const roll = s * 0.034;
  const bend = foot - h * 0.03;
  const front = Math.min(h * 0.985, foot + (h - foot) * 0.86);
  const spread = ((front - foot) / 0.62) * 0.42;
  const tone = sky ? { hi: "#d3e5fa", mid: "#b1cff0", low: "#8fb2de", deep: "#6e94c6" } : { hi: "#5468bd", mid: "#34469a", low: "#212f74", deep: "#141d4e" };
  const edge = () => {
    ctx.moveTo(px, rollY);
    ctx.lineTo(px + pw, rollY);
    ctx.lineTo(px + pw, bend);
    ctx.bezierCurveTo(px + pw, foot + (front - foot) * 0.12, px + pw + spread * 0.3, foot + (front - foot) * 0.3, px + pw + spread, front);
    ctx.quadraticCurveTo(cx, front + s * 0.012, px - spread, front);
    ctx.bezierCurveTo(px - spread * 0.3, foot + (front - foot) * 0.3, px, foot + (front - foot) * 0.12, px, bend);
    ctx.closePath();
  };
  blurred(ctx, s * 0.07, "rgba(8,14,30,.5)", () => {
    ctx.save();
    ctx.translate(s * 0.012, s * 0.012);
    edge();
    ctx.restore();
  });
  ctx.save();
  ctx.beginPath();
  edge();
  ctx.clip();
  ctx.fillStyle = linear(ctx, 0, rollY, 0, front, [[0, tone.low], [0.16, tone.mid], [0.42, tone.hi], [0.62, tone.mid], [0.76, tone.low], [0.86, tone.mid], [1, tone.low]]);
  ctx.fillRect(0, 0, w, h);
  // Each lamp lights its own side, and the light meets in the middle.
  for (const [lx, a] of [[px + pw * 0.2, 0.42], [px + pw * 0.8, 0.34]]) {
    ctx.fillStyle = radial(ctx, lx, h * 0.36, pw * 0.62, [[0, sky ? `rgba(244,250,255,${a})` : `rgba(126,150,236,${a})`], [1, "rgba(150,180,240,0)"]]);
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = linear(ctx, px, 0, px + pw, 0, [[0, "rgba(10,20,60,.2)"], [0.09, "rgba(10,20,60,0)"], [0.9, "rgba(10,20,60,0)"], [1, "rgba(10,20,60,.26)"]]);
  ctx.fillRect(0, 0, w, foot);
  // Long, faint waves in the paper and one soft crease where people step on it.
  for (let i = 0; i < 9; i++) {
    const x = px + pw * (0.06 + (i / 9) * 0.92 + (rand() - 0.5) * 0.05);
    const wide = pw * (0.02 + rand() * 0.05);
    ctx.fillStyle = linear(ctx, x - wide, 0, x + wide, 0, [[0, "rgba(255,255,255,0)"], [0.35, `rgba(255,255,255,${0.01 + rand() * 0.025})`], [0.65, `rgba(8,18,56,${0.01 + rand() * 0.025})`], [1, "rgba(8,18,56,0)"]]);
    ctx.fillRect(x - wide, rollY, wide * 2, bend - rollY);
  }
  ctx.fillStyle = radial(ctx, cx, front, pw * 0.8, [[0, sky ? "rgba(255,255,255,.34)" : "rgba(120,140,220,.3)"], [1, "rgba(255,255,255,0)"]]);
  ctx.fillRect(0, bend, w, h - bend);
  grain(ctx, w, h, 0.045);
  ctx.restore();
  // The cut end of the paper catches the light.
  ctx.strokeStyle = sky ? "rgba(255,255,255,.85)" : "rgba(160,176,240,.6)";
  ctx.lineWidth = Math.max(1, s * 0.004);
  ctx.beginPath();
  ctx.moveTo(px - spread, front);
  ctx.quadraticCurveTo(cx, front + s * 0.012, px + pw + spread, front);
  ctx.stroke();

  // Roll, core and brackets.
  blurred(ctx, s * 0.05, "rgba(8,14,30,.6)", () => ctx.rect(px, rollY + roll * 0.7, pw, roll * 0.7));
  ctx.fillStyle = linear(ctx, 0, rollY - roll, 0, rollY + roll, [[0, tone.mid], [0.24, sky ? "#f2f8ff" : "#7f92df"], [0.55, tone.mid], [0.86, tone.deep], [1, tone.low]]);
  ctx.fillRect(px - s * 0.006, rollY - roll, pw + s * 0.012, roll * 2);
  for (const side of [-1, 1]) {
    const bx = cx + side * (pw / 2 + s * 0.02);
    ctx.fillStyle = linear(ctx, 0, rollY - roll * 0.5, 0, rollY + roll * 0.5, [[0, "#d8c3a0"], [0.4, "#f0e2c8"], [1, "#8f774f"]]);
    ctx.fillRect(Math.min(bx, bx - side * s * 0.016), rollY - roll * 0.5, s * 0.016, roll);
    ctx.fillStyle = linear(ctx, bx, 0, bx + side * s * 0.02, 0, [[0, "#30353c"], [0.4, "#8b939d"], [1, "#1a1d22"]]);
    ctx.fillRect(Math.min(bx, bx + side * s * 0.02), top + s * 0.006, s * 0.02, roll * 2.6);
  }
  // The bead chain that rolls it up.
  ctx.save();
  ctx.setLineDash([Math.max(1, s * 0.004), Math.max(1.5, s * 0.006)]);
  ctx.strokeStyle = sky ? "rgba(90,100,112,.8)" : "rgba(190,200,214,.6)";
  ctx.lineWidth = Math.max(1, s * 0.004);
  ctx.beginPath();
  ctx.moveTo(cx + pw / 2 + s * 0.024, rollY + roll);
  ctx.lineTo(cx + pw / 2 + s * 0.026, h * 0.56);
  ctx.moveTo(cx + pw / 2 + s * 0.036, rollY + roll);
  ctx.lineTo(cx + pw / 2 + s * 0.032, h * 0.56);
  ctx.stroke();
  ctx.restore();

  stool(ctx, cx + s * 0.01, foot + (front - foot) * 0.62, s * 0.27);
  const lamp = s * 0.32;
  const reach = Math.min(half * 0.96, cx - lamp * 0.34);
  softbox(ctx, cx - reach, h * 0.4, lamp, foot + (h - foot) * 0.62, 1);
  softbox(ctx, cx + reach, h * 0.4, lamp, foot + (h - foot) * 0.62, -1);
  // Corners of the picture fall off like in any photo of a small room.
  ctx.fillStyle = radial(ctx, cx, h * 0.45, Math.hypot(w, h) * 0.62, [[0, "rgba(8,12,24,0)"], [0.6, "rgba(8,12,24,.03)"], [1, sky ? "rgba(8,12,24,.32)" : "rgba(4,6,14,.5)"]]);
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, 0.05);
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
