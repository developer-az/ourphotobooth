import type { GifJob } from "./gif.worker";
import { isStrip, type Layout } from "./layouts";
import { loadPrintFonts, renderPrint, renderSheet, type Design } from "./print";
import { context, makeCanvas } from "./random";
import { developed, facing, movingScale, shrink, type Shot } from "./shots";
import { loadStickerImages } from "./stickers";

export type FileKind = "png" | "jpg" | "gif";

/** How long the moment before the cut lasts, in milliseconds. */
const MOTION_TIME = 1100;

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser could not save the picture"))), type, quality));
}

export async function exportStill(kind: "png" | "jpg", layout: Layout, design: Design, shots: Shot[], date: Date, sheet: boolean) {
  await Promise.all([loadPrintFonts(design.caption), loadStickerImages()]);
  const photos = shots.map((shot) => developed(facing(shot, design.flip), design.filter));
  const pair = sheet && isStrip(layout);
  const canvas = makeCanvas(layout.width * (pair ? 2 : 1), layout.height);
  (pair ? renderSheet : renderPrint)(context(canvas), layout, design, photos, date, 1);
  try {
    return await toBlob(canvas, kind === "png" ? "image/png" : "image/jpeg", 0.94);
  } finally {
    for (const used of [canvas, ...photos]) used.width = used.height = 0;
  }
}

/** `before` holds the finished frames ahead of each cut, and the cut itself is always the last one. */
export async function exportGif(layout: Layout, design: Design, shots: Shot[], before: ImageData[][], date: Date, onProgress: (share: number) => void) {
  await Promise.all([loadPrintFonts(design.caption), loadStickerImages()]);
  const scale = movingScale(layout);
  const canvas = makeCanvas(layout.width * scale, layout.height * scale);
  const ctx = context(canvas, { willReadFrequently: true });
  const rolls = shots.map((shot, i) => [...before[i], facing(shot, design.flip)]);
  const count = Math.max(2, ...rolls.map((roll) => roll.length));
  const frames: ArrayBuffer[] = [];
  for (let f = 0; f < count; f++) {
    const photos = rolls.map((roll) => {
      const image = roll[Math.round((f / (count - 1)) * (roll.length - 1))];
      const small = scale < 1 && image.width > layout.cells[0].w * scale + 1;
      return developed(small ? shrink(image, Math.round(layout.cells[0].w * scale)) : image, design.filter);
    });
    renderPrint(ctx, layout, design, photos, date, scale);
    frames.push(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
    for (const photo of photos) photo.width = photo.height = 0;
    onProgress(((f + 1) / count) * 0.4);
    // Let the page breathe between frames.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const forward = frames.map((_, i) => i);
  const job: GifJob = {
    frames,
    order: [...forward, ...forward.slice(1, -1).reverse()],
    width: canvas.width,
    height: canvas.height,
    delay: Math.round(MOTION_TIME / count / 10) * 10,
  };
  canvas.width = canvas.height = 0;
  const worker = new Worker(new URL("./gif.worker.ts", import.meta.url));
  try {
    return await new Promise<Blob>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<{ progress?: number; bytes?: Uint8Array<ArrayBuffer> }>) => {
        if (data.bytes) resolve(new Blob([data.bytes], { type: "image/gif" }));
        else onProgress(0.4 + (data.progress ?? 0) * 0.6);
      };
      worker.onerror = () => reject(new Error("The GIF could not be made"));
      worker.postMessage(job, frames);
    });
  } finally {
    worker.terminate();
  }
}

export function canShareFiles() {
  try {
    const probe = new File([new Uint8Array(1)], "print.png", { type: "image/png" });
    // Desktop share sheets are a detour; there a download is what people expect.
    return matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

/** Returns what happened. A cancelled share sheet counts as "cancelled", never as a download. */
export async function saveFile(blob: Blob, name: string): Promise<"shared" | "cancelled" | "downloaded" | "tap-again"> {
  const file = new File([blob], name, { type: blob.type });
  if (canShareFiles() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      const reason = error instanceof DOMException ? error.name : "";
      if (reason === "AbortError") return "cancelled";
      // The tap expired while the file was being made; the next tap can share it.
      if (reason === "NotAllowedError") return "tap-again";
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}
