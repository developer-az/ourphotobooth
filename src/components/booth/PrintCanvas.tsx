"use client";

import { useEffect, useRef } from "react";
import type { Layout } from "@/lib/layouts";
import { layPair, loadPrintFonts, renderFrame, renderStickers, type Design, type Photo } from "@/lib/print";
import { context, makeCanvas } from "@/lib/random";
import { gradeFor, loadSheet, sheetAtHand } from "@/lib/sheets";
import { loadStickerImages, type PlacedSticker } from "@/lib/stickers";

/** The print on screen. Same renderer as the saved file, at screen size. */
export default function PrintCanvas({ layout, design, photos, date, label, sheet = false, mini = false }: {
  layout: Layout;
  design: Design;
  photos: (Photo | null)[];
  date: Date;
  /** Without one it is decoration. */
  label?: string;
  /** Two strips side by side on one sheet. */
  sheet?: boolean;
  /** A little print on a button, with a coarser material. */
  mini?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  /** Everything but the stickers, which move with the finger while the rest stands still. */
  const base = useRef<{ canvas: HTMLCanvasElement; scale: number } | null>(null);
  const stickers = useRef<PlacedSticker[]>(design.stickers);
  const across = sheet ? 2 : 1;
  const { frame, caption, showDate, showQr } = design;

  const finish = () => {
    const canvas = ref.current;
    if (!canvas || !base.current) return;
    const { canvas: under, scale } = base.current;
    if (canvas.width !== under.width * across || canvas.height !== under.height) {
      canvas.width = under.width * across;
      canvas.height = under.height;
    }
    const ctx = canvas.getContext("2d")!;
    if (!sheet) {
      ctx.drawImage(under, 0, 0);
      return renderStickers(ctx, stickers.current, scale);
    }
    const strip = makeCanvas(under.width, under.height);
    const sctx = context(strip);
    sctx.drawImage(under, 0, 0);
    renderStickers(sctx, stickers.current, scale);
    layPair(ctx, strip, scale);
    strip.width = strip.height = 0;
  };

  useEffect(() => {
    const canvas = ref.current!;
    let live = true;
    let ready = false;
    let request = 0;
    const draw = () => {
      // Width of one print; a sheet is a whole number of them, so its middle falls between two pixels.
      const width = Math.min(layout.width, Math.round((canvas.clientWidth / across) * Math.min(3, window.devicePixelRatio || 1)));
      if (!live || !ready || !width) return;
      const scale = width / layout.width;
      const grade = mini ? gradeFor(scale) : 1;
      const paint = () => {
        const art = base.current?.canvas ?? makeCanvas(1, 1);
        const height = Math.round(layout.height * scale);
        if (art.width !== width || art.height !== height) {
          art.width = width;
          art.height = height;
        }
        renderFrame(context(art), layout, { frame, caption, showDate, showQr }, photos, date, scale, grade);
        base.current = { canvas: art, scale };
        finish();
      };
      // A coarser sheet from a little print is there at once. The fine one follows.
      if (sheetAtHand(frame, layout.id, grade)) paint();
      loadSheet(frame, layout.id, grade).then((sheet) => {
        if (live && sheet !== drawn) paint();
        drawn = sheet;
      });
    };
    let drawn: unknown = null;
    const queue = () => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => {
        drawn = null;
        draw();
      });
    };
    const observer = new ResizeObserver(queue);
    observer.observe(canvas);
    Promise.all([loadPrintFonts(caption), loadStickerImages()]).then(() => {
      ready = true;
      queue();
    });
    return () => {
      live = false;
      cancelAnimationFrame(request);
      observer.disconnect();
    };
    // `finish` only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, frame, caption, showDate, showQr, photos, date, across, mini]);

  useEffect(() => {
    stickers.current = design.stickers;
    const request = requestAnimationFrame(finish);
    return () => cancelAnimationFrame(request);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design.stickers]);

  return <canvas ref={ref} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ width: "100%", aspectRatio: `${layout.width * across} / ${layout.height}` }} />;
}
