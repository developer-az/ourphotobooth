import { brushedSteel } from "./booths";
import { context, makeCanvas, seeded } from "./random";

export type FinishId = "white" | "black" | "steel" | "sky" | "navy" | "red" | "stars" | "cream";

export interface Finish {
  id: FinishId;
  name: string;
  korean: string;
  /** Flat stand-in colour for swatches. */
  swatch: string;
  /** Lettering printed on the frame. */
  ink: string;
}

export const FINISHES: Finish[] = [
  { id: "white", name: "White", korean: "화이트", swatch: "#fdfdfc", ink: "#4b6d8c" },
  { id: "black", name: "Black", korean: "블랙", swatch: "#111215", ink: "#f4f4f2" },
  { id: "steel", name: "Steel", korean: "메탈", swatch: "linear-gradient(115deg,#7d858e,#dfe4e8 38%,#8b949d 55%,#c8ced4)", ink: "#0f1317" },
  { id: "sky", name: "Sky blue", korean: "하늘색", swatch: "#b9d2ee", ink: "#2c4c72" },
  { id: "navy", name: "Navy", korean: "네이비", swatch: "#1c2860", ink: "#dfe7ff" },
  { id: "red", name: "Red", korean: "레드", swatch: "#c81c28", ink: "#fff3ee" },
  { id: "stars", name: "Stars", korean: "별", swatch: "#b1bcc9", ink: "#26364a" },
  { id: "cream", name: "Cream", korean: "크림", swatch: "#f3ead8", ink: "#7a5a43" },
];

export const finishById = (id: FinishId) => FINISHES.find((finish) => finish.id === id)!;

export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.46 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

const cache = new Map<string, HTMLCanvasElement>();

/** Paints the paper or metal of the frame at print coordinates. */
export function paintFinish(ctx: CanvasRenderingContext2D, id: FinishId, w: number, h: number) {
  if (id !== "steel" && id !== "stars") {
    ctx.fillStyle = finishById(id).swatch;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const key = `${id}-${w}`;
  let art = cache.get(key);
  if (!art) {
    art = makeCanvas(w, h);
    const actx = context(art);
    if (id === "steel") paintSteelPlate(actx, w, h);
    else paintStars(actx, w, h);
    cache.set(key, art);
  }
  ctx.drawImage(art, 0, 0, w, h);
}

function paintSteelPlate(ctx: CanvasRenderingContext2D, w: number, h: number) {
  brushedSteel(ctx, w, h, 5, false, 188);
  const edge = ctx.createLinearGradient(0, 0, w, h);
  edge.addColorStop(0, "rgba(255,255,255,.28)");
  edge.addColorStop(0.3, "rgba(20,24,30,.14)");
  edge.addColorStop(0.52, "rgba(255,255,255,.2)");
  edge.addColorStop(1, "rgba(14,18,24,.24)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(255,255,255,.5)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  const inset = w > 800 ? 40 : 27;
  for (const [x, y] of [[inset, inset], [w - inset, inset], [inset, h - inset], [w - inset, h - inset]]) {
    const r = w > 800 ? 13 : 9;
    const head = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
    head.addColorStop(0, "#f7f9fb");
    head.addColorStop(1, "#6c757f");
    ctx.fillStyle = "rgba(10,14,18,.5)";
    ctx.beginPath();
    ctx.arc(x + 1, y + 2, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3a4149";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, y + r * 0.35);
    ctx.lineTo(x + r * 0.6, y - r * 0.35);
    ctx.stroke();
  }
}

function paintStars(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#b1bcc9";
  ctx.fillRect(0, 0, w, h);
  const rand = seeded(12);
  ctx.fillStyle = "#fff";
  const count = Math.round((w * h) / 16000);
  for (let i = 0; i < count; i++) {
    starPath(ctx, rand() * w, rand() * h, 9 + rand() * 21, rand() * 1.2);
    ctx.fill();
  }
}

export function clearFinishCache() {
  for (const canvas of cache.values()) canvas.width = canvas.height = 0;
  cache.clear();
}
