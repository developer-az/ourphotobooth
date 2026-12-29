import { isStrip, type Layout } from "./layouts";
import { PLACES } from "./shots";

/** Original sticker art, stored once as vector paths and used by both the tray and the print. */
export interface StickerShape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
}

export interface StickerDef {
  id: string;
  name: string;
  /** Size on a card print, in print pixels. */
  size: number;
  shapes?: StickerShape[];
  image?: string;
  text?: string;
  ink?: string;
  /** White die-cut border around the art. */
  cut?: boolean;
}

const star = "M50 5 62.5 36.5 96 39 70 60.5 78.5 94 50 75.5 21.5 94 30 60.5 4 39 37.5 36.5Z";
const heart = "M50 90C20 68 6 51 8 32 10 14 34 6 50 28 66 6 90 14 92 32 94 51 80 68 50 90Z";
const bowWing = "M50 48C38 26 16 18 9 25 2 34 4 63 12 70 21 76 40 64 50 54Z";
const bowWing2 = "M50 48C62 26 84 18 91 25 98 34 96 63 88 70 79 76 60 64 50 54Z";

export const STICKERS: StickerDef[] = [
  { id: "bow", name: "Pink ribbon", size: 220, cut: true, shapes: [
    { d: "M46 54 30 94 42 89 48 97 52 58Z", fill: "#f0a3b8" }, { d: "M54 54 70 94 58 89 52 97 48 58Z", fill: "#f0a3b8" },
    { d: bowWing, fill: "#f8bccb" }, { d: bowWing2, fill: "#f8bccb" },
    { d: "M46 50C34 42 22 38 13 40M46 53C34 54 24 58 15 63M54 50C66 42 78 38 87 40M54 53C66 54 76 58 85 63", stroke: "#e58ba5", width: 2.4 },
    { d: "M42 42C46 38 54 38 58 42 61 48 61 54 58 60 54 63 46 63 42 60 39 54 39 48 42 42Z", fill: "#ef9db3" } ] },
  { id: "bow-black", name: "Black ribbon", size: 220, cut: true, shapes: [
    { d: "M46 54 34 90 42 86 49 92 52 58Z", fill: "#1b1c22" }, { d: "M54 54 66 90 58 86 51 92 48 58Z", fill: "#1b1c22" },
    { d: bowWing, fill: "#26272f" }, { d: bowWing2, fill: "#26272f" },
    { d: "M46 50C34 42 22 38 13 40M54 50C66 42 78 38 87 40", stroke: "#5a5d6b", width: 2.4 },
    { d: "M42 42C46 38 54 38 58 42 61 48 61 54 58 60 54 63 46 63 42 60 39 54 39 48 42 42Z", fill: "#15161b" } ] },
  { id: "heart", name: "Red heart", size: 170, cut: true, shapes: [
    { d: heart, fill: "#dc2f3f" }, { d: "M20 33C20 24 27 19 34 21", stroke: "#ffb9bd", width: 5 } ] },
  { id: "heart-line", name: "Heart outline", size: 170, shapes: [{ d: "M50 86C24 66 9 50 11 32 14 15 36 10 49 31 62 8 87 13 89 32 91 50 74 68 47 88", stroke: "#ffffff", width: 5 }] },
  { id: "star", name: "White star", size: 160, shapes: [{ d: star, fill: "#ffffff" }] },
  { id: "star-blue", name: "Grey blue star", size: 160, shapes: [{ d: star, fill: "#a9b8c9" }] },
  { id: "sparkle", name: "Sparkle", size: 170, shapes: [
    { d: "M42 6C46 38 52 46 84 52 52 58 46 66 42 98 38 66 32 58 0 52 32 46 38 38 42 6Z", fill: "#fff" },
    { d: "M82 4C84 18 86 21 99 24 86 27 84 30 82 43 80 30 78 27 66 24 78 21 80 18 82 4Z", fill: "#fff" } ] },
  { id: "cherry", name: "Cherries", size: 180, cut: true, shapes: [
    { d: "M30 68C34 42 48 22 66 12 68 34 70 48 72 62", stroke: "#4f7a4b", width: 4.5 },
    { d: "M66 12C78 4 92 8 97 18 86 26 72 24 66 12Z", fill: "#6fa066" },
    { d: "M10 74A19 19 0 1 0 48 74 19 19 0 1 0 10 74Z", fill: "#cf2436" }, { d: "M52 70A19 19 0 1 0 90 70 19 19 0 1 0 52 70Z", fill: "#b81a2c" },
    { d: "M18 70C19 65 23 62 27 62M60 66C61 61 65 58 69 58", stroke: "#ffc2c2", width: 4 } ] },
  { id: "bunny-ears", name: "Bunny ears", size: 360, shapes: [
    { d: "M36 92C18 62 14 26 27 10 40 4 50 40 47 90Z", fill: "#fdfcfb", stroke: "#e2dcdc", width: 1.4 },
    { d: "M64 92C82 62 86 26 73 10 60 4 50 40 53 90Z", fill: "#fdfcfb", stroke: "#e2dcdc", width: 1.4 },
    { d: "M37 80C27 58 24 32 29 20 37 24 42 54 42 80ZM63 80C73 58 76 32 71 20 63 24 58 54 58 80Z", fill: "#f6bfcb" } ] },
  { id: "cat-ears", name: "Cat ears", size: 400, shapes: [
    { d: "M8 78 14 30 44 56ZM92 78 86 30 56 56Z", fill: "#23242b" }, { d: "M16 68 19 42 35 57ZM84 68 81 42 65 57Z", fill: "#f1a9ba" },
    { d: "M6 82C20 58 80 58 94 82", stroke: "#23242b", width: 4 } ] },
  { id: "blush", name: "Blush", size: 330, shapes: [
    { d: "M4 50A15 9 0 1 0 34 50 15 9 0 1 0 4 50ZM66 50A15 9 0 1 0 96 50 15 9 0 1 0 66 50Z", fill: "#ff8fa466" },
    { d: "M12 53 16 46M19 54 23 47M26 53 29 47M74 53 78 46M81 54 85 47M88 53 91 47", stroke: "#e8607c99", width: 1.8 } ] },
  { id: "crown", name: "Tiny crown", size: 220, cut: true, shapes: [
    { d: "M12 80 6 34 30 52 50 20 70 52 94 34 88 80Z", fill: "#f0cd6b" }, { d: "M12 80 11 70 89 70 88 80Z", fill: "#d8ab3e" },
    { d: "M45 60 50 53 55 60 50 67Z", fill: "#d64055" }, { d: "M45 17A5 5 0 1 0 55 17 5 5 0 1 0 45 17ZM1 32A5 5 0 1 0 11 32 5 5 0 1 0 1 32ZM89 32A5 5 0 1 0 99 32 5 5 0 1 0 89 32Z", fill: "#fbe6a4" } ] },
  { id: "bear", name: "Bear", size: 210, cut: true, shapes: [
    { d: "M10 26A14 14 0 1 0 38 26 14 14 0 1 0 10 26ZM62 26A14 14 0 1 0 90 26 14 14 0 1 0 62 26Z", fill: "#a9744f" },
    { d: "M50 14C80 14 94 36 92 58 90 82 72 92 50 92 28 92 10 82 8 58 6 36 20 14 50 14Z", fill: "#b98560" },
    { d: "M50 56C64 56 70 64 68 72 66 80 58 83 50 83 42 83 34 80 32 72 30 64 36 56 50 56Z", fill: "#f3e2cf" },
    { d: "M28 50A4 4.6 0 1 0 36 50 4 4.6 0 1 0 28 50ZM64 50A4 4.6 0 1 0 72 50 4 4.6 0 1 0 64 50ZM45 62C48 60 52 60 55 62 55 66 52 68 50 68 48 68 45 66 45 62Z", fill: "#3a261b" },
    { d: "M50 68V73M50 73C48 76 44 76 42 74M50 73C52 76 56 76 58 74", stroke: "#3a261b", width: 2 } ] },
  { id: "bunny", name: "Bunny", size: 220, cut: true, shapes: [
    { d: "M36 40C22 22 22 4 32 3 43 3 47 20 46 38ZM64 40C78 22 78 4 68 3 57 3 53 20 54 38Z", fill: "#fbf8f6" },
    { d: "M36 28C31 18 31 10 34 9 38 11 41 20 41 30ZM64 28C69 18 69 10 66 9 62 11 59 20 59 30Z", fill: "#f6b9c6" },
    { d: "M50 32C76 32 88 48 86 66 84 86 68 94 50 94 32 94 16 86 14 66 12 48 24 32 50 32Z", fill: "#fbf8f6" },
    { d: "M31 62A3.6 4.4 0 1 0 38.2 62 3.6 4.4 0 1 0 31 62ZM61.8 62A3.6 4.4 0 1 0 69 62 3.6 4.4 0 1 0 61.8 62Z", fill: "#33292d" },
    { d: "M20 72A6 3.6 0 1 0 32 72 6 3.6 0 1 0 20 72ZM68 72A6 3.6 0 1 0 80 72 6 3.6 0 1 0 68 72Z", fill: "#f9c1cd" },
    { d: "M50 70V74M50 74C48 78 44 78 42 76M50 74C52 78 56 78 58 76", stroke: "#33292d", width: 2.2 } ] },
  { id: "cloud", name: "Cloud", size: 220, shapes: [{ d: "M24 78C6 78 2 56 18 50 16 32 38 24 48 36 58 18 86 26 82 46 100 48 100 76 80 78Z", fill: "#ffffff" }] },
  { id: "cat", name: "The shop cat", size: 230, image: "/stickers/cat.png" },
  { id: "cat-asleep", name: "The shop cat, asleep", size: 240, image: "/stickers/cat-asleep.png" },
  { id: "click", name: "찰칵! (click!)", size: 240, text: "찰칵!", ink: "#22252b" },
  { id: "best-friends", name: "베프 (best friends)", size: 220, text: "베프", ink: "#c8313f" },
  { id: "love", name: "사랑해 (love you)", size: 260, text: "사랑해", ink: "#e07c97" },
  { id: "today", name: "오늘의 우리 (us, today)", size: 340, text: "오늘의 우리", ink: "#4d6f95" },
];

export const stickerById = (id: string) => STICKERS.find((sticker) => sticker.id === id)!;

export interface PlacedSticker {
  key: number;
  id: string;
  /** Centre, in print pixels. */
  x: number;
  y: number;
  size: number;
  /** Radians. */
  turn: number;
}

/** Width and height of the art for a given size. */
export function stickerBox(sticker: PlacedSticker) {
  const text = stickerById(sticker.id).text;
  return { w: sticker.size, h: text ? sticker.size * Math.min(1, 1.25 / text.length + 0.12) : sticker.size };
}

/** Stickers are smaller on a strip, which is half as wide as a card. */
export const stickerScale = (layout: Layout) => (isStrip(layout) ? 0.7 : 1);

/** Moves stickers along when the visitor changes to another frame, so all of them stay on the paper. */
export function refit(stickers: PlacedSticker[], from: Layout, to: Layout): PlacedSticker[] {
  const grow = stickerScale(to) / stickerScale(from);
  return stickers.map((sticker) => ({
    ...sticker,
    x: (sticker.x / from.width) * to.width,
    y: (sticker.y / from.height) * to.height,
    size: sticker.size * grow,
  }));
}

/**
 * Finds a spot for a new sticker, away from faces, the lettering and the other
 * stickers. `people` says where the visitor is in each photo. Without that, the
 * middle of the photo counts as the visitor.
 */
export function freeSpot(layout: Layout, id: string, size: number, placed: PlacedSticker[], people: (number[] | undefined)[]) {
  const costs = layout.cells.map((_, i) => costOfCovering(people[i]));
  const cost = (x: number, y: number) => {
    if (x < 0 || y < 0 || x > layout.width || y > layout.height) return 40;
    // The name on top and the caption, date and code below.
    if (y < layout.header || y > layout.height - layout.footer) return 5;
    const at = layout.cells.findIndex((cell) => x >= cell.x && y >= cell.y && x < cell.x + cell.w && y < cell.y + cell.h);
    if (at < 0) return 0;
    const cell = layout.cells[at];
    return costs[at][Math.floor(((y - cell.y) / cell.h) * PLACES) * PLACES + Math.floor(((x - cell.x) / cell.w) * PLACES)];
  };
  const box = stickerBox({ key: 0, id, x: 0, y: 0, size, turn: 0 });
  let best = { x: layout.width / 2, y: layout.height / 2 };
  let least = Infinity;
  for (let y = box.h / 2; y <= layout.height - box.h / 2; y += 20) {
    for (let x = box.w / 2; x <= layout.width - box.w / 2; x += 20) {
      let sum = 0;
      for (let i = 0; i < 25; i++) sum += cost(x + ((i % 5) / 4 - 0.5) * box.w * 0.9, y + (Math.floor(i / 5) / 4 - 0.5) * box.h * 0.9);
      for (const other of placed) {
        const near = stickerBox(other);
        const lapX = (box.w + near.w) / 2 - Math.abs(x - other.x);
        const lapY = (box.h + near.h) / 2 - Math.abs(y - other.y);
        if (lapX > 0 && lapY > 0) sum += 15 + (60 * lapX * lapY) / (box.w * box.h);
      }
      // Among equals, the one nearest to the middle of the print.
      sum += Math.hypot(x / layout.width - 0.5, y / layout.height - 0.45) * 2;
      if (sum < least) {
        least = sum;
        best = { x, y };
      }
    }
  }
  return best;
}

/** How bad it is to cover each square of a photo: worst for heads, less for clothes, free for the backdrop. */
function costOfCovering(person: number[] | undefined) {
  const costs = new Array<number>(PLACES * PLACES).fill(0);
  for (let col = 0; col < PLACES; col++) {
    let top = -1;
    for (let row = 0; row < PLACES; row++) {
      const across = (col + 0.5) / PLACES - 0.5;
      const down = (row + 0.5) / PLACES;
      const share = person ? person[row * PLACES + col] : Math.hypot(across / 0.3, (down - 0.42) / 0.36) < 1 || (down > 0.7 && Math.abs(across) < 0.4) ? 1 : 0;
      if (share < 0.15) continue;
      if (top < 0) top = row;
      costs[row * PLACES + col] = share * (row - top < PLACES * 0.45 ? 8 : 1.5);
    }
  }
  return costs;
}

const images = new Map<string, HTMLImageElement>();
export async function loadStickerImages() {
  await Promise.all(STICKERS.filter((s) => s.image && !images.has(s.id)).map(async (s) => {
    const image = new Image();
    image.src = s.image!;
    try {
      await image.decode();
      images.set(s.id, image);
    } catch {
      // The rest of the tray still works without the cat.
    }
  }));
}

export function drawSticker(ctx: CanvasRenderingContext2D, sticker: PlacedSticker, handFont: string) {
  const def = stickerById(sticker.id);
  ctx.save();
  ctx.translate(sticker.x, sticker.y);
  ctx.rotate(sticker.turn);
  if (def.text) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = `700 100px ${handFont}`;
    const scale = (sticker.size * 0.88) / ctx.measureText(def.text).width;
    ctx.scale(scale, scale);
    ctx.lineWidth = 22;
    ctx.strokeStyle = "#fffefb";
    ctx.strokeText(def.text, 0, 4);
    ctx.fillStyle = def.ink!;
    ctx.fillText(def.text, 0, 4);
  } else if (def.image) {
    const image = images.get(def.id);
    if (image) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, -sticker.size / 2, -sticker.size / 2, sticker.size, sticker.size);
    }
  } else {
    ctx.scale(sticker.size / 100, sticker.size / 100);
    ctx.translate(-50, -50);
    ctx.lineCap = ctx.lineJoin = "round";
    const paths = def.shapes!.map((shape) => ({ ...shape, path: new Path2D(shape.d) }));
    if (def.cut) {
      ctx.strokeStyle = "#fffefb";
      for (const shape of paths) {
        ctx.lineWidth = (shape.width ?? 0) + 8;
        ctx.stroke(shape.path);
      }
    }
    for (const shape of paths) {
      if (shape.fill) {
        ctx.fillStyle = shape.fill;
        ctx.fill(shape.path);
      }
      if (shape.stroke) {
        ctx.strokeStyle = shape.stroke;
        ctx.lineWidth = shape.width!;
        ctx.stroke(shape.path);
      }
    }
  }
  ctx.restore();
}
