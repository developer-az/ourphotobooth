"use client";

import { useEffect, useRef } from "react";
import type { BoothId } from "@/lib/booths";
import { framesOn, type FrameId } from "@/lib/frames";
import { LAYOUTS, type LayoutId } from "@/lib/layouts";
import { loadPrintFonts } from "@/lib/print";
import { seeded } from "@/lib/random";
import { loadWalls } from "@/lib/rooms";
import { samplePrint } from "@/lib/samples";
import { gradeFor, loadSheet } from "@/lib/sheets";
import styles from "./ShopWall.module.css";

const PRINTS: [LayoutId, BoothId, FrameId, boolean?][] = [
  ["card4", "sky", "studio"], ["strip4", "navy", "gallery"], ["card4", "red", "gallery"], ["card4", "elevator", "lift"],
  ["strip4", "sky", "studio"], ["card4", "navy", "snow"], ["strip3", "red", "hanji"], ["card4", "own", "film", true],
  ["card6", "sky", "jelly"], ["strip4", "navy", "film", true], ["card4", "navy", "ticket"], ["strip4", "elevator", "lift"],
  ["card4", "sky", "hanji"], ["card6", "red", "studio"], ["strip3", "sky", "jelly"], ["card4", "elevator", "gallery", true], ["card4", "sky", "studio"],
];
const TAPES = ["rgba(250,248,240,.78)", "rgba(168,196,224,.75)", "rgba(36,40,46,.72)", "rgba(206,62,66,.72)", "rgba(250,248,240,.78)"];

const scaleOf = (card: number, ratio: number) => (card * 1.05 * ratio) / 1200;

type Ctx = CanvasRenderingContext2D;

function paintWall(ctx: Ctx, w: number, h: number, counterTop: number) {
  const light = ctx.createRadialGradient(w * 0.46, h * 0.1, 0, w * 0.46, h * 0.2, Math.max(w, h) * 0.8);
  light.addColorStop(0, "#fbf8f1");
  light.addColorStop(0.6, "#f0ebe0");
  light.addColorStop(1, "#ddd5c6");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  const shade = ctx.createLinearGradient(0, counterTop - 70, 0, counterTop);
  shade.addColorStop(0, "rgba(120,104,78,0)");
  shade.addColorStop(1, "rgba(120,104,78,.2)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, counterTop - 70, w, 70);
}

/** What lies in the bins, side by side in one picture made from the sticker art. Working the stickers out here would keep the wall waiting. */
const PROPS = { src: "/stickers/counter.webp", names: ["bunny-ears", "bow", "cat-ears", "crown", "bow-black", "heart", "bear"], cell: 288 };

/** White prop counter: open bins on top, locker doors with little keys below. */
function paintCounter(ctx: Ctx, w: number, h: number, top: number, props: HTMLImageElement) {
  const depth = Math.min(46, (h - top) * 0.26);
  const face = depth * 0.95;
  ctx.fillStyle = "#cfd3d6";
  ctx.fillRect(0, top, w, depth);
  const inside = ctx.createLinearGradient(0, top, 0, top + depth);
  inside.addColorStop(0, "#b9bec3");
  inside.addColorStop(1, "#dfe2e4");
  ctx.fillStyle = inside;
  ctx.fillRect(0, top + 5, w, depth);
  ctx.fillStyle = "#fbfbfb";
  ctx.fillRect(0, top, w, 6);
  const bin = w < 700 ? w / 2 : w / 4;
  for (let i = 0; i * bin < w; i++) {
    PROPS.names.forEach((id, k) => {
      const size = depth * (id.includes("ears") ? 2.5 : 1.5) * 1.26;
      const x = i * bin + bin * (0.14 + k * 0.125) + ((i * 37 + k * 17) % 13);
      if (!props.naturalWidth || (i + k) % 3 === 0 || (i === 0 && k < 5)) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top - 60, w, 60 + depth);
      ctx.clip();
      ctx.translate(x, top + depth * 0.62);
      ctx.rotate(((i * 5 + k * 3) % 7) / 7 - 0.4);
      ctx.drawImage(props, k * PROPS.cell, 0, PROPS.cell, PROPS.cell, -size / 2, -size / 2, size, size);
      ctx.restore();
    });
    ctx.fillStyle = "#f4f5f5";
    ctx.beginPath();
    ctx.moveTo(i * bin - 4, top + 2);
    ctx.lineTo(i * bin + 4, top + 2);
    ctx.lineTo(i * bin + 7, top + depth);
    ctx.lineTo(i * bin - 7, top + depth);
    ctx.fill();
  }
  const front = ctx.createLinearGradient(0, top + depth, 0, h);
  front.addColorStop(0, "#fdfdfd");
  front.addColorStop(0.3, "#eff1f2");
  front.addColorStop(1, "#d3d8dc");
  ctx.fillStyle = front;
  ctx.fillRect(0, top + depth, w, h);
  const doorTop = top + depth + face;
  ctx.fillStyle = "rgba(90,98,108,.22)";
  ctx.fillRect(0, doorTop - 4, w, 5);
  ctx.fillStyle = "rgba(60,68,78,.5)";
  ctx.fillRect(0, doorTop, w, 1.5);
  const door = w < 700 ? w / 3 : w / 7;
  for (let i = 1; i * door < w + 1; i++) {
    ctx.fillStyle = "rgba(60,68,78,.45)";
    ctx.fillRect(i * door, doorTop, 1.5, h);
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.fillRect(i * door + 1.5, doorTop, 1.5, h);
    const x = i * door - 20;
    const y = doorTop + 26;
    ctx.fillStyle = "#aab1b8";
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#5f676f";
    ctx.fillRect(x - 1, y - 3, 2, 6);
    ctx.strokeStyle = "#8b939b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.quadraticCurveTo(x + 4, y + 12, x + 1, y + 19);
    ctx.stroke();
    ctx.fillRect(x - 2, y + 18, 5, 9);
  }
}

function hang(ctx: Ctx, art: HTMLCanvasElement, x: number, y: number, pw: number, turn: number, mono: boolean, tape: string, rand: () => number) {
  const ph = (pw * art.height) / art.width;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.shadowColor = "rgba(66,52,28,.42)";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = "#fff";
  ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
  ctx.shadowColor = "transparent";
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art, -pw / 2, -ph / 2, pw, ph);
  if (mono) {
    ctx.globalCompositeOperation = "saturation";
    ctx.fillStyle = "#888";
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctx.globalCompositeOperation = "source-over";
  }
  const gloss = ctx.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
  gloss.addColorStop(0, "rgba(255,255,255,.22)");
  gloss.addColorStop(0.4, "rgba(255,255,255,0)");
  gloss.addColorStop(1, "rgba(40,30,10,.08)");
  ctx.fillStyle = gloss;
  ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
  ctx.fillStyle = tape;
  const corners = pw < 52 ? [[0, -1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]].slice(0, rand() > 0.45 ? 4 : 2);
  for (const [sx, sy] of corners) {
    ctx.save();
    ctx.translate((sx * pw) / 2, (sy * ph) / 2);
    ctx.rotate(sx === 0 ? (rand() - 0.5) * 0.2 : sx * sy * -0.78 + (rand() - 0.5) * 0.3);
    ctx.fillRect(-13, -4.5, 26, 9);
    ctx.restore();
  }
  ctx.restore();
}

export default function ShopWall({ mirrorId }: { mirrorId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let last = "";
    let live = true;

    // First snow only hangs here while it falls.
    const today = framesOn(new Date()).map(({ id }) => id);
    const prints = PRINTS.map((print): (typeof PRINTS)[number] => (today.includes(print[2]) ? print : [print[0], print[1], "gallery"]));

    const props = new Image();
    props.src = PROPS.src;

    const draw = async () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      if (!live || !w || !h || last === `${w}x${h}`) return;
      last = `${w}x${h}`;
      const card = w < 700 ? 52 : Math.min(92, w * 0.058);
      const top = h * (h <= 520 && w > h ? 0.83 : w <= 700 ? 0.79 : 0.75);
      await Promise.all(prints.map(([layout, , frame]) => loadSheet(frame, layout, gradeFor(scaleOf(card, ratio)))));
      if (!live || last !== `${w}x${h}`) return;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(ratio, ratio);
      paintWall(ctx, w, h, top);

      const mirror = document.getElementById(mirrorId)!.getBoundingClientRect();
      const wall = canvas.getBoundingClientRect();
      const mx = mirror.left + mirror.width / 2 - wall.left;
      const my = mirror.top + mirror.height / 2 - wall.top;
      const rand = seeded(20);
      let n = 0;
      let hung = 0;
      for (let y = card * 0.45; y < top - card * 0.3; y += card * 1.56) {
        let x = -card * (0.2 + rand() * 0.5);
        while (x < w + card * 0.5) {
          // Every place on the wall gets its own print: another party, another booth and frame.
          const [layoutId, booth, frame, mono] = prints[(n * 7) % prints.length];
          const strip = LAYOUTS[layoutId].width === 600;
          const pw = card * (strip ? 0.5 : 1) * (0.92 + rand() * 0.14);
          const sideways = !strip && rand() > 0.9;
          const cx = x + pw / 2;
          const cy = y + (rand() - 0.5) * card * 0.34;
          const turn = (rand() - 0.5) * 0.24 + (sideways ? Math.PI / 2 : 0);
          x += (sideways ? pw * 1.5 : pw) + card * (0.06 + rand() * 0.14);
          n++;
          // Leave the mirror clear.
          const dx = (cx - mx) / (mirror.width / 2 + pw * 0.36);
          const dy = (cy - my) / (mirror.height / 2 + pw * 0.6);
          if (Math.abs(dx) ** 3 + Math.abs(dy) ** 3 < 1) continue;
          if (cy + pw * 0.75 > top - 4) continue;
          const art = samplePrint(layoutId, booth, frame, scaleOf(card, ratio), hung++);
          hang(ctx, art, cx, cy, pw, turn, !!mono, TAPES[n % TAPES.length], rand);
          art.width = art.height = 0;
        }
      }
      paintCounter(ctx, w, h, top, props);
      canvas.dataset.ready = "true";
    };

    const observer = new ResizeObserver(() => {
      if (canvas.dataset.loaded) draw();
    });
    observer.observe(canvas);
    Promise.all([props.decode().catch(() => {}), loadPrintFonts(), loadWalls(PRINTS.map(([, booth]) => booth))]).then(() => {
      canvas.dataset.loaded = "true";
      draw();
    });
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [mirrorId]);

  return <canvas ref={ref} className={styles.wall} aria-hidden="true" />;
}
