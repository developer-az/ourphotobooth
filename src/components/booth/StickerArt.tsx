"use client";

import { useEffect, useRef } from "react";
import { drawSticker, loadStickerImages, type StickerDef } from "@/lib/stickers";

/** Tray version of a sticker, from the same art the print uses. */
export default function StickerArt({ sticker }: { sticker: StickerDef }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    loadStickerImages().then(() => {
      // One sticker per task, so the tray opens at once and fills up.
      if (live) timer = setTimeout(() => {
        const canvas = ref.current!;
        const size = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1));
        canvas.width = canvas.height = size;
        // Leaves room for the white border.
        if (size) drawSticker(canvas.getContext("2d")!, { key: 0, id: sticker.id, x: size / 2, y: size / 2, size: size * 0.86, turn: 0 });
      }, 0);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [sticker]);
  return <canvas ref={ref} width={2} height={2} style={{ width: "100%", aspectRatio: 1 }} aria-hidden="true" />;
}
