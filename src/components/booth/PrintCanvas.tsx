"use client";

import { useEffect, useRef } from "react";
import type { Layout } from "@/lib/layouts";
import { loadPrintFonts, renderPrint, type Design } from "@/lib/print";
import { loadStickerImages } from "@/lib/stickers";

/** The print on screen. Same renderer as the saved file, at screen size. */
export default function PrintCanvas({ layout, design, photos, date, label }: {
  layout: Layout;
  design: Design;
  photos: (CanvasImageSource | null)[];
  date: Date;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let live = true;
    let frame = 0;
    const draw = () => {
      const width = Math.min(layout.width, Math.round(canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1)));
      if (!live || !width) return;
      const scale = width / layout.width;
      const height = Math.round(layout.height * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      renderPrint(canvas.getContext("2d")!, layout, design, photos, date, scale);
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
  }, [layout, design, photos, date]);

  return <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", aspectRatio: `${layout.width} / ${layout.height}` }} />;
}
