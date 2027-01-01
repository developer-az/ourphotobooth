"use client";

import { useEffect, useRef } from "react";

/** A canvas that fills its box and repaints when the box or the painter changes. */
export default function Painted({ paint, className }: {
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let last = "";
    const draw = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(canvas.clientWidth * ratio);
      const h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h || last === `${w}x${h}`) return;
      last = `${w}x${h}`;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) paint(ctx, w, h);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      canvas.width = canvas.height = 0;
    };
  }, [paint]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
