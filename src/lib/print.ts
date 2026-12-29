import { finishById, paintFinish, type FinishId } from "./finishes";
import type { Layout } from "./layouts";
import { context, makeCanvas } from "./random";
import { drawSticker, type PlacedSticker } from "./stickers";
import type { FilterId } from "./filters";

export interface Design {
  filter: FilterId;
  /** Turns the photos left to right. Stickers, lettering and frame stay as they are. */
  flip: boolean;
  finish: FinishId;
  stickers: PlacedSticker[];
  caption: string;
  showDate: boolean;
  showQr: boolean;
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

export function printFonts() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    script: read("--font-script", "cursive"),
    hand: read("--font-hand", "cursive"),
    sans: read("--font-sans", "sans-serif"),
  };
}

/** Canvas text silently falls back unless the webfont is already loaded. */
export async function loadPrintFonts(text = "") {
  const fonts = printFonts();
  await Promise.allSettled([
    document.fonts.load(`80px ${fonts.script}`, "OurPhotobooth"),
    document.fonts.load(`700 80px ${fonts.hand}`, `찰칵!베프사랑해오늘의 우리0123456789.${text}`),
  ]);
}

export function formatDate(date: Date) {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())}`;
}

/**
 * Draws one print. The editor preview, the PNG, the JPG and every GIF frame
 * all come through here. `scale` is output pixels per print pixel.
 */
export function renderPrint(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  design: Design,
  photos: (CanvasImageSource | null)[],
  date: Date,
  scale: number,
) {
  const fonts = printFonts();
  const { width: w, height: h, header, footer } = layout;
  const ink = finishById(design.finish).ink;
  const narrow = w < 800;
  const steel = design.finish === "steel";
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  paintFinish(ctx, design.finish, w, h);

  layout.cells.forEach((cell, i) => {
    const photo = photos[i];
    if (steel) {
      ctx.fillStyle = "rgba(12,16,20,.62)";
      ctx.fillRect(cell.x - 4, cell.y - 5, cell.w + 7, cell.h + 7);
      ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.fillRect(cell.x, cell.y + cell.h, cell.w + 4, 4);
    }
    if (photo && design.flip) {
      ctx.save();
      ctx.translate(cell.x * 2 + cell.w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(photo, cell.x, cell.y, cell.w, cell.h);
      ctx.restore();
    } else if (photo) ctx.drawImage(photo, cell.x, cell.y, cell.w, cell.h);
    else {
      ctx.fillStyle = "#e3e7ec";
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
    }
  });

  const margin = layout.cells[0].x;
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (steel) {
    // Etched lettering: a light edge just below the dark cut.
    ctx.font = `${narrow ? 60 : 86}px ${fonts.script}`;
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.fillText("OurPhotobooth", w / 2, header / 2 + 8);
    ctx.fillStyle = ink;
  }
  ctx.font = `${narrow ? 60 : 86}px ${fonts.script}`;
  ctx.fillText("OurPhotobooth", w / 2, header / 2 + 6);

  const footTop = h - footer;
  const qrSize = 100;
  const textLeft = steel ? margin + (narrow ? 22 : 36) : margin + 4;
  const qrX = w - margin - qrSize - 16 - (steel ? (narrow ? 20 : 32) : 0);
  const textWidth = (design.showQr ? qrX - 24 : w - margin) - textLeft;
  ctx.textAlign = "left";
  const caption = design.caption.trim();
  const dateText = design.showDate ? formatDate(date) : "";
  const line = (text: string, y: number, size: number) => {
    let px = size;
    ctx.font = `700 ${px}px ${fonts.hand}`;
    const wide = ctx.measureText(text).width;
    if (wide > textWidth) px *= textWidth / wide;
    ctx.font = `700 ${px}px ${fonts.hand}`;
    ctx.fillText(text, textLeft, y);
  };
  if (caption && dateText) {
    line(caption, footTop + footer * 0.38, narrow ? 46 : 58);
    line(dateText, footTop + footer * 0.72, narrow ? 34 : 40);
  } else if (caption || dateText) {
    line(caption || dateText, footTop + footer * 0.52, caption ? (narrow ? 50 : 64) : (narrow ? 40 : 48));
  }

  if (design.showQr) {
    // Four clear modules on every side, as the QR standard asks for.
    const y = footTop + (footer - qrSize - 32) / 2;
    ctx.fillStyle = "#fff";
    ctx.fillRect(qrX - 16, y, qrSize + 32, qrSize + 32);
    ctx.fillStyle = "#14161a";
    QR.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) if (row[rx] === "1") ctx.fillRect(qrX + rx * 4, y + 16 + ry * 4, 4, 4);
    });
  }

  for (const sticker of design.stickers) drawSticker(ctx, sticker, fonts.hand);
  ctx.restore();
}

export function printCanvas(layout: Layout, design: Design, photos: (CanvasImageSource | null)[], date: Date, scale = 1) {
  const canvas = makeCanvas(layout.width * scale, layout.height * scale);
  renderPrint(context(canvas), layout, design, photos, date, scale);
  return canvas;
}

/**
 * Two strips on one 4 × 6 inch sheet, ready to cut down the middle.
 * The preview and the saved sheet both come through here.
 */
export function renderSheet(...[ctx, layout, design, photos, date, scale]: Parameters<typeof renderPrint>) {
  const strip = printCanvas(layout, design, photos, date, scale);
  const { width, height } = strip;
  ctx.drawImage(strip, 0, 0);
  ctx.drawImage(strip, width, 0);
  strip.width = strip.height = 0;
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
