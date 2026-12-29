"use client";

import { useEffect, useRef } from "react";
import type { Layout } from "@/lib/layouts";
import { loadPrintFonts, renderPrint, renderSheet, type Design } from "@/lib/print";
import { loadStickerImages } from "@/lib/stickers";

/** The print on screen. Same renderer as the saved file, at screen size. */
export default function PrintCanvas({ layout, design, photos, date, label, sheet = false }: {
  layout: Layout;
  design: Design;
  photos: (CanvasImageSource | null)[];
  date: Date;
  label: string;
  /** Two strips side by side on one sheet. */
  sheet?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const across = sheet ? 2 : 1;

  useEffect(() => {
    const canvas = ref.current!;
    let live = true;
    let frame = 0;
    const draw = () => {
      // Width of one print; a sheet is a whole number of them, so its middle falls between two pixels.
      const width = Math.min(layout.width, Math.round((canvas.clientWidth / across) * Math.min(3, window.devicePixelRatio || 1)));
      if (!live || !width) return;
      const scale = width / layout.width;
      const height = Math.round(layout.height * scale);
      if (canvas.width !== width * across || canvas.height !== height) {
        canvas.width = width * across;
        canvas.height = height;
      }
      (sheet ? renderSheet : renderPrint)(canvas.getContext("2d")!, layout, design, photos, date, scale);
    };
    const queue = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(queue);
    observer.observe(canvas);
    Promise.all([loadPrintFonts(design.caption), loadStickerImages()]).then(queue);
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [layout, design, photos, date, sheet, across]);

  return <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", aspectRatio: `${layout.width * across} / ${layout.height}` }} />;
}
