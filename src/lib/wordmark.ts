import type { context } from "./random";

type Ctx = ReturnType<typeof context>;

/**
 * The name, drawn as centrelines so its weight can follow the size it is shown
 * at. Baseline at 0, small letters 100 high. The two o's of "booth" overlap, and
 * the lens where they meet is filled.
 */
export const NAME = {
  width: 1424,
  line: "M0 -50A50 50 0 1 1 100 -50A50 50 0 1 1 0 -50ZM132 -100V-42A42 42 0 0 0 216 -42V-100M216 -42V0M252 -100V0M252 -52A46 46 0 0 1 296 -98M332 -100V48M332 -50A50 50 0 1 1 432 -50A50 50 0 1 1 332 -50ZM464 -152V0M464 -58A42 42 0 0 1 548 -58V0M580 -50A50 50 0 1 1 680 -50A50 50 0 1 1 580 -50ZM724 -140V-30A30 30 0 0 0 754 0L762 0M700 -100H760M790 -50A50 50 0 1 1 890 -50A50 50 0 1 1 790 -50ZM922 -152V0M922 -50A50 50 0 1 1 1022 -50A50 50 0 1 1 922 -50ZM1050 -50A50 50 0 1 1 1150 -50A50 50 0 1 1 1050 -50ZM1122 -50A50 50 0 1 1 1222 -50A50 50 0 1 1 1122 -50ZM1266 -140V-30A30 30 0 0 0 1296 0L1304 0M1242 -100H1302M1336 -152V0M1336 -58A42 42 0 0 1 1420 -58V0",
  lens: "M1136 -84.7A50 50 0 0 1 1136 -15.3A50 50 0 0 1 1136 -84.7Z",
};

/** 우리사진관, "our photo studio", letter by letter for the upright seal. Each is about 100 wide and 132 high. */
const SEAL = [["M20 -98A30 30 0 1 1 80 -98A30 30 0 1 1 20 -98ZM0 -48H100M50 -48V0", 100], ["M0 -118H56V-66H0V-14H60M94 -130V2", 94], ["M36 -118C36 -70 22 -34 0 -14M36 -86C40 -54 52 -30 70 -14M92 -130V2M92 -66H114", 114], ["M0 -124H66M33 -124C33 -94 20 -72 0 -58M33 -104C38 -82 50 -66 68 -58M94 -130V-40M16 -36V0H98", 98], ["M4 -122H60V-82M32 -84V-56M0 -56H70M92 -130V-34M92 -84H114M18 -34V0H98", 114]] as [string, number][];

const paths = new Map<string, Path2D>();
const pathOf = (d: string) => {
  let path = paths.get(d);
  if (!path) paths.set(d, (path = new Path2D(d)));
  return path;
};

/** Thin at a large size, sturdier when small, like the sizes of a metal type. */
export const weightAt = (width: number) => Math.min(15, Math.max(9, (1.35 * NAME.width) / width + 6));

export interface NameSpot {
  /** Where the name's left edge, middle or right edge goes. */
  x: number;
  /** Baseline. */
  y: number;
  width: number;
  align?: "left" | "center" | "right";
  weight?: number;
}

/** Draws the name in the current fill colour. */
export function drawName(ctx: Ctx, { x, y, width, align = "left", weight = weightAt(width) }: NameSpot) {
  const scale = width / NAME.width;
  ctx.save();
  ctx.translate(x - (align === "left" ? 0 : align === "center" ? width / 2 : width), y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = weight;
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  ctx.stroke(pathOf(NAME.line));
  ctx.fill(pathOf(NAME.lens));
  ctx.restore();
}

/** 우리사진관 as an upright seal, cut out of its block of ink. `x`, `y` is the top left corner. */
export function drawSeal(ctx: Ctx, x: number, y: number, width: number, ink: string, paper: string) {
  const step = width * 0.86;
  const height = step * 5 + width * 0.3;
  ctx.save();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, width * 0.1);
  ctx.fill();
  ctx.strokeStyle = paper;
  ctx.lineWidth = 13;
  ctx.lineJoin = "round";
  SEAL.forEach(([d, w], i) => {
    ctx.save();
    const scale = (width * 0.56) / 114;
    ctx.translate(x + width / 2 - (w * scale) / 2, y + width * 0.2 + step * i + 130 * scale);
    ctx.scale(scale, scale);
    ctx.stroke(pathOf(d));
    ctx.restore();
  });
  ctx.restore();
  return height;
}
