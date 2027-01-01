"use client";

import { useEffect, useRef } from "react";

export default function ShotThumb({ image, label }: { image: ImageData; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.putImageData(image, 0, 0);
  }, [image]);
  return <canvas ref={ref} style={{ width: "100%", height: "auto" }} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
