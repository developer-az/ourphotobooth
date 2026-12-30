"use client";

import { useEffect, useRef } from "react";
import type { BoothId } from "@/lib/booths";
import { frameById, type FrameId } from "@/lib/frames";
import { LAYOUTS, type LayoutId } from "@/lib/layouts";
import { loadPrintFonts } from "@/lib/print";
import { loadWalls } from "@/lib/rooms";
import { samplePrint } from "@/lib/samples";
import { gradeFor, loadSheet } from "@/lib/sheets";

/** A finished example print, drawn by the same renderer as the visitor's own. */
export default function SamplePrint({ layout, booth, frame, variant, className }: {
  layout: LayoutId;
  booth: BoothId;
  frame: FrameId;
  variant: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = LAYOUTS[layout];

  useEffect(() => {
    const canvas = ref.current!;
    let live = true;
    // The width is asked again after loading, in case the window changed meanwhile.
    const size = () => Math.min(1, (canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)) / width);
    Promise.all([loadPrintFonts(frameById(frame).sample), loadWalls([booth]), loadSheet(frame, layout, gradeFor(size()))]).then(() => {
      const scale = size();
      if (!live || !scale) return;
      const art = samplePrint(layout, booth, frame, scale, variant);
      canvas.width = art.width;
      canvas.height = art.height;
      canvas.getContext("2d")?.drawImage(art, 0, 0);
      art.width = art.height = 0;
    });
    return () => {
      live = false;
    };
  }, [layout, booth, frame, variant, width]);

  return <canvas ref={ref} width={2} height={3} className={className} style={{ aspectRatio: `${width} / ${height}` }} aria-hidden="true" />;
}
