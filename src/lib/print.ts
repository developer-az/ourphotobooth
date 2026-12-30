import type { FilterId } from "./filters";
import { frameById, type Fonts, type FrameId } from "./frames";
import type { Layout, Rect } from "./layouts";
import { context, makeCanvas } from "./random";
import { sheetAtHand, type Grade } from "./sheets";
import { drawSticker, type PlacedSticker } from "./stickers";

export interface Design {
  filter: FilterId;
  /** Turns the visitors left to right. The photos handed to the renderer are flipped already, see `facing`. */
  flip: boolean;
  frame: FrameId;
  stickers: PlacedSticker[];
  caption: string;
  showDate: boolean;
  showQr: boolean;
}

/** Edges of an area, as shares of a photo. */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Photo {
  image: HTMLCanvasElement;
  /** Where the visitors' heads are. Missing without a cut-out. */
  heads?: Area;
}

/** QR version 2-L for https://ourphotobooth.vercel.app */
const QR = [
  "1111111011100010001111111", "1000001000001000001000001", "1011101001010110101011101", "1011101001011100101011101",
  "1011101001101110101011101", "1000001000111110001000001", "1111111010101010101111111", "0000000010000101100000000",
  "1101101000011010101000001", "1101000000010001010111110", "0000101001010001001101001", "1100010110110000001111111",
  "1000001101111001001100001", "1010010110010011110010010", "1111011001000101001011111", "1010010100111011000101101",
  "1011111001111110111110110", "0000000010100100100010110", "1111111001111000101010001", "1000001000011111100010001",
  "1011101011100011111110001", "1011101010110000111000000", "1011101000010101100011111", "1000001011010000011110111",
  "1111111011111000111001001",
];

/**
 * The type on the prints. The booth's pages bring all of it, the entrance only
 * the figures of the serif, so its wall is not kept waiting.
 */
export function printFonts(): Fonts {
  const style = getComputedStyle(document.querySelector("main") ?? document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  const list = (...names: string[]) => names.filter(Boolean).join(", ");
  const sans = list(read("--font-print"), read("--font-sans"), "sans-serif");
  return { serif: list(read("--font-serif"), "AppleMyungjo", "Batang", "serif"), sans, mono: list(read("--font-mono"), sans) };
}

/** Canvas text silently falls back unless the webfont is already loaded. */
export async function loadPrintFonts(caption = "") {
  const { serif, sans, mono } = printFonts();
  const figures = "0123456789. ";
  await Promise.allSettled([
    document.fonts.load(`40px ${serif}`, `${figures}입장권${caption}`),
    document.fonts.load(`20px ${sans}`, figures),
    document.fonts.load(`500 20px ${sans}`, `입장권${caption}`),
    document.fonts.load(`700 20px ${sans}`, `${figures}${caption}`),
    document.fonts.load(`500 20px ${mono}`, `${figures}A▸`),
  ]);
}

export function formatDate(date: Date) {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())}`;
}

/** The part of a photo that fills a place of this shape: centred, a little high, and never through a head if that can be helped. */
export function crop({ image, heads }: Photo, { w, h }: Rect) {
  const k = Math.max(w / image.width, h / image.height);
  const across = w / k / image.width;
  const down = h / k / image.height;
  const place = (size: number, usual: number, from: number, to: number) => {
    const spare = 1 - size;
    if (spare < 0.001) return 0;
    let at = spare * usual;
    if (to - from > size) at = (from + to - size) / 2;
    else at = Math.max(Math.min(at, from), to - size);
    return Math.min(spare, Math.max(0, at));
  };
  const x = place(across, 0.5, heads?.left ?? 0.5, heads?.right ?? 0.5);
  // Of a head that is too tall for the place, the chin goes first.
  const y = heads ? Math.min(place(down, 0.3, heads.top, heads.bottom), Math.max(0, heads.top)) : (1 - down) * 0.3;
  return { x: x * image.width, y: y * image.height, w: across * image.width, h: down * image.height };
}

/** Sheets at the size they are shown, because shrinking one takes longer than everything else on a print. */
const fitted = new Map<CanvasImageSource, Map<number, HTMLCanvasElement>>();

function fit(sheet: HTMLCanvasElement | ImageBitmap, w: number, h: number) {
  if (sheet.width === w && sheet.height === h) return sheet;
  let sizes = fitted.get(sheet);
  if (!sizes) {
    fitted.set(sheet, (sizes = new Map()));
    // The newest sheets only. The preview and the little prints beside it use ten or so.
    if (fitted.size > 24) fitted.delete(fitted.keys().next().value!);
  }
  let small = sizes.get(w);
  if (!small || small.height !== h) {
    if (sizes.size > 2) sizes.clear();
    small = makeCanvas(w, h);
    const ctx = context(small);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sheet, 0, 0, w, h);
    sizes.set(w, small);
  }
  return small;
}

type Print<D = Design> = [ctx: CanvasRenderingContext2D, layout: Layout, design: D, photos: (Photo | null)[], date: Date, scale: number, grade?: Grade];

/**
 * Draws one print without its stickers. The editor preview, the PNG, the JPG and
 * every GIF frame all come through here. `scale` is output pixels per print pixel.
 * The sheet must be loaded first, with `loadSheet`.
 */
export function renderFrame(...[ctx, layout, design, photos, date, scale, grade = 1]: Print<Pick<Design, "frame" | "caption" | "showDate" | "showQr">>) {
  const frame = frameById(design.frame);
  const plan = frame.plan(layout.id);
  const sheet = sheetAtHand(design.frame, layout.id, grade);
  if (!sheet) throw new Error("The frame is not ready");
  const w = Math.round(plan.w * scale);
  const h = Math.round(plan.h * scale);
  const radius = frame.radius?.(plan) ?? 0;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fit(sheet.under, w, h), 0, 0);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  plan.cells.forEach((cell, i) => {
    const photo = photos[i];
    ctx.save();
    ctx.beginPath();
    if (radius) ctx.roundRect(cell.x, cell.y, cell.w, cell.h, radius);
    else ctx.rect(cell.x, cell.y, cell.w, cell.h);
    ctx.clip();
    if (photo) {
      const part = crop(photo, cell);
      ctx.drawImage(photo.image, part.x, part.y, part.w, part.h, cell.x, cell.y, cell.w, cell.h);
    } else {
      ctx.fillStyle = "#d9dcdf";
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
    }
    ctx.restore();
  });
  if (sheet.over) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fit(sheet.over, w, h), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  frame.words(ctx, plan, { caption: design.caption.trim(), date: design.showDate ? date : null, code: design.showQr ? QR : null, fonts: printFonts() });
  ctx.restore();
}

export function renderStickers(ctx: CanvasRenderingContext2D, stickers: PlacedSticker[], scale: number) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  for (const sticker of stickers) drawSticker(ctx, sticker);
  ctx.restore();
}

export function renderPrint(...print: Print) {
  const [ctx, , design, , , scale] = print;
  renderFrame(...print);
  renderStickers(ctx, design.stickers, scale);
}

/** Lays two copies of a strip on one 4 × 6 inch sheet, ready to cut down the middle. The preview and the saved sheet both come through here. */
export function layPair(ctx: CanvasRenderingContext2D, strip: HTMLCanvasElement, scale: number) {
  const { width, height } = strip;
  ctx.drawImage(strip, 0, 0);
  ctx.drawImage(strip, width, 0);
  ctx.save();
  ctx.strokeStyle = "rgba(120,128,138,.55)";
  // A hairline: one pixel in the file, and never thinner than one on a small screen.
  ctx.lineWidth = 1;
  ctx.setLineDash([10 * scale, 10 * scale]);
  ctx.beginPath();
  ctx.moveTo(width, 0);
  ctx.lineTo(width, height);
  ctx.stroke();
  ctx.restore();
}
