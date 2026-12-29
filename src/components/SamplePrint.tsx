"use client";

import { useEffect, useRef } from "react";
import type { BoothId } from "@/lib/booths";
import type { FinishId } from "@/lib/finishes";
import { LAYOUTS, type LayoutId } from "@/lib/layouts";
import { loadPrintFonts } from "@/lib/print";
import { loadWalls } from "@/lib/rooms";
import { samplePrint } from "@/lib/samples";

/** A finished example print, drawn by the same renderer as the visitor's own. */
export default function SamplePrint({ layout, booth, finish, variant, className }: {
  layout: LayoutId;
  booth: BoothId;
  finish: FinishId;
  variant: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = LAYOUTS[layout];

  useEffect(() => {
    const canvas = ref.current!;
    let live = true;
    const draw = () => {
      const scale = Math.min(1, (canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)) / width);
      if (!scale) return;
      const art = samplePrint(LAYOUTS[layout], booth, finish, scale, variant);
      canvas.width = art.width;
      canvas.height = art.height;
      canvas.getContext("2d")?.drawImage(art, 0, 0);
    };
    Promise.all([loadPrintFonts(), loadWalls([booth])]).then(() => {
      if (live) draw();
    });
    return () => {
      live = false;
    };
  }, [layout, booth, finish, variant, width]);

  return <canvas ref={ref} width={2} height={3} className={className} style={{ aspectRatio: `${width} / ${height}` }} aria-hidden="true" />;
}
