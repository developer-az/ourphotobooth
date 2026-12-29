import type { Rect } from "./layouts";
import { context, makeCanvas } from "./random";
import { paintBackdrop, type BoothId } from "./booths";

/** Drawn visitors for the sample prints on the shop wall. Nobody real. */
export interface Visitor {
  skin: string;
  shade: string;
  hair: string;
  hairLight: string;
  style: "long" | "bob" | "bun" | "short" | "wavy";
  top: string;
  topShade: string;
  collar?: "sailor" | "round" | "strap";
}

export type Pose = "chin" | "heart" | "peace" | "cheeks" | "tilt" | "wave";

export const VISITORS: Visitor[] = [
  { skin: "#fbe3d8", shade: "#eebfae", hair: "#1c1a20", hairLight: "#43404c", style: "long", top: "#f7f6f8", topShade: "#cfd5e2" },
  { skin: "#f7dac9", shade: "#e2ac94", hair: "#2a1c18", hairLight: "#5b4038", style: "bob", top: "#20243a", topShade: "#0e1122", collar: "round" },
  { skin: "#fbe6db", shade: "#f0c2b2", hair: "#c9a173", hairLight: "#ecd2a6", style: "wavy", top: "#fbfaf9", topShade: "#d8d5dc", collar: "strap" },
  { skin: "#dca887", shade: "#b87b5a", hair: "#1a1517", hairLight: "#463a3c", style: "short", top: "#e9e4da", topShade: "#bdb4a4", collar: "round" },
  { skin: "#fae0d2", shade: "#e8b39e", hair: "#17171d", hairLight: "#3c3d4c", style: "bun", top: "#ffffff", topShade: "#ccd3e2", collar: "sailor" },
  { skin: "#8f5b41", shade: "#6b3f2b", hair: "#120e10", hairLight: "#3a2d30", style: "wavy", top: "#b9cbe2", topShade: "#8ba3c2", collar: "round" },
  { skin: "#f3d0ba", shade: "#d99f82", hair: "#35241e", hairLight: "#6d5044", style: "short", top: "#2b2d35", topShade: "#15161b" },
];

type Ctx = CanvasRenderingContext2D;

function shape(ctx: Ctx, d: string, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(d));
}

function arm(ctx: Ctx, v: Visitor, side: number, elbow: [number, number], hand: [number, number], bare: boolean) {
  const shoulder: [number, number] = [side * 24, 92];
  const draw = (colour: string, width: number, dx = 0) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(shoulder[0] + dx, shoulder[1]);
    ctx.quadraticCurveTo(elbow[0] * 1.06 + dx, elbow[1], elbow[0] + (hand[0] - elbow[0]) * 0.2 + dx, elbow[1] + (hand[1] - elbow[1]) * 0.2);
    ctx.lineTo(hand[0] + dx, hand[1]);
    ctx.stroke();
  };
  const base = bare ? v.skin : v.top;
  const dark = bare ? v.shade : v.topShade;
  draw(dark, 13.2, side * 0.6);
  draw(base, 11.4, -side * 0.5);
  if (!bare) {
    // Cuff.
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const ax = hand[0] - elbow[0];
    const ay = hand[1] - elbow[1];
    const len = Math.hypot(ax, ay) || 1;
    ctx.moveTo(hand[0] - (ay / len) * 5.4, hand[1] + (ax / len) * 5.4);
    ctx.lineTo(hand[0] + (ay / len) * 5.4, hand[1] - (ax / len) * 5.4);
    ctx.stroke();
  }
}

function handShape(ctx: Ctx, v: Visitor, x: number, y: number, turn: number, kind: "soft" | "peace" | "open") {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.strokeStyle = v.skin;
  ctx.lineCap = "round";
  const finger = (x0: number, y0: number, x1: number, y1: number, width = 3.1) => {
    ctx.strokeStyle = v.shade;
    ctx.lineWidth = width + 0.7;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.strokeStyle = v.skin;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  if (kind === "peace") {
    finger(-1.6, -3, -4.6, -13.5);
    finger(1.6, -3, 4.2, -13.8);
  } else if (kind === "open") {
    [-4.4, -1.5, 1.5, 4.2].forEach((dx, i) => finger(dx * 0.8, -3, dx * 1.35, -11 + Math.abs(i - 1.5) * 1.1, 2.7));
    finger(4, 1, 8, -4, 2.8);
  } else {
    [-3.4, -1.1, 1.2, 3.4].forEach((dx) => finger(dx, -2, dx * 0.85, -8, 2.6));
  }
  ctx.fillStyle = v.skin;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind === "peace") {
    ctx.strokeStyle = v.shade;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-2.5, -1);
    ctx.lineTo(3, -0.4);
    ctx.moveTo(-2.2, 1.4);
    ctx.lineTo(2.8, 1.8);
    ctx.stroke();
  }
  ctx.restore();
}

function hairBack(ctx: Ctx, v: Visitor) {
  const g = ctx.createLinearGradient(-26, 20, 26, 110);
  g.addColorStop(0, v.hairLight);
  g.addColorStop(0.35, v.hair);
  g.addColorStop(1, v.hair);
  if (v.style === "long") shape(ctx, "M0 22C-18 21 -26 36 -25 56 -24 78 -30 98 -27 116 -18 122 -8 118 0 118 8 118 18 122 27 116 30 98 24 78 25 56 26 36 18 21 0 22Z", g);
  if (v.style === "wavy") shape(ctx, "M0 21C-20 20 -28 36 -26 52 -32 62 -26 70 -31 80 -26 90 -33 98 -26 110 -16 116 -10 108 0 110 10 108 16 116 26 110 33 98 26 90 31 80 26 70 32 62 26 52 28 36 20 20 0 21Z", g);
  if (v.style === "bob") shape(ctx, "M0 22C-19 21 -26 36 -26 54 -27 66 -27 74 -22 79 -12 82 12 82 22 79 27 74 27 66 26 54 26 36 19 21 0 22Z", g);
  if (v.style === "bun") {
    shape(ctx, "M0 23C-17 22 -23 36 -22 54 -21 64 21 64 22 54 23 36 17 22 0 23Z", g);
    shape(ctx, "M0 5C9 5 13 11 12 17 11 25 -11 25 -12 17 -13 11 -9 5 0 5Z", g);
  }
  if (v.style === "short") shape(ctx, "M0 21C-18 20 -24 34 -22 52 -20 60 20 60 22 52 24 34 18 20 0 21Z", g);
}

function face(ctx: Ctx, v: Visitor, pose: Pose) {
  const g = ctx.createRadialGradient(-5, 46, 3, 0, 52, 27);
  g.addColorStop(0, v.skin);
  g.addColorStop(0.75, v.skin);
  g.addColorStop(1, v.shade);
  shape(ctx, "M0 29C13 29 18.5 38 18 50 17.4 61 9 72.5 0 73.5 -9 72.5 -17.4 61 -18 50 -18.5 38 -13 29 0 29Z", g);
  const sheen = ctx.createRadialGradient(-5, 42, 0, -5, 42, 13);
  sheen.addColorStop(0, "rgba(255,246,238,.3)");
  sheen.addColorStop(1, "rgba(255,246,238,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(-18, 29, 26, 26);
  // Cheeks.
  for (const side of [-1, 1]) {
    const blush = ctx.createRadialGradient(side * 10.5, 59, 0, side * 10.5, 59, 6.4);
    blush.addColorStop(0, "rgba(240,110,120,.42)");
    blush.addColorStop(1, "rgba(240,110,120,0)");
    ctx.fillStyle = blush;
    ctx.fillRect(side * 10.5 - 7, 52, 14, 14);
  }
  // Eyes.
  for (const side of [-1, 1]) {
    const x = side * 7.7;
    ctx.strokeStyle = "#2a1c1d";
    ctx.lineCap = "round";
    if (pose === "peace" && side === 1) {
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 3.4, 52.4);
      ctx.quadraticCurveTo(x, 55, x + 3.6, 51.8);
      ctx.stroke();
      continue;
    }
    if (pose === "heart") {
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x - 3.4, 53.6);
      ctx.quadraticCurveTo(x, 49.6, x + 3.4, 53.6);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = "#fffdfc";
    ctx.beginPath();
    ctx.ellipse(x, 52.4, 3.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#38231f";
    ctx.beginPath();
    ctx.ellipse(x + (pose === "tilt" ? 0.9 : 0), 52.3, 2.35, 2.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x + 0.9, 51.2, 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(x - side * 3, 51);
    ctx.quadraticCurveTo(x + side * 0.6, 48.2, x + side * 4.4, 51.4);
    ctx.stroke();
  }
  ctx.strokeStyle = v.hair;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 4.6, 45.6);
    ctx.quadraticCurveTo(side * 8, 44.2, side * 11.6, 46);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = v.shade;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-1, 59);
  ctx.quadraticCurveTo(0.2, 60, 1.3, 59);
  ctx.stroke();
  // Mouth.
  if (pose === "chin") shape(ctx, "M-2.4 65.6C-1.4 63.8 -.5 64.6 0 64.9 .5 64.6 1.4 63.8 2.4 65.6 1.4 67.8 -1.4 67.8 -2.4 65.6Z", "#dc6672");
  else if (pose === "heart" || pose === "wave") {
    shape(ctx, "M-4.4 63.8Q0 65 4.4 63.8C3.6 69 -3.6 69 -4.4 63.8Z", "#b8404e");
    shape(ctx, "M-3.6 64.2Q0 65.2 3.6 64.2L3 65.6Q0 66.2 -3 65.6Z", "#fff");
  } else {
    ctx.strokeStyle = "#d25b69";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.4, 64.6);
    ctx.quadraticCurveTo(0, 67.4, 3.4, 64.6);
    ctx.stroke();
  }
}

function hairFront(ctx: Ctx, v: Visitor) {
  const g = ctx.createLinearGradient(-14, 22, 12, 50);
  g.addColorStop(0, v.hair);
  g.addColorStop(0.35, v.hairLight);
  g.addColorStop(0.6, v.hair);
  if (v.style === "short") {
    shape(ctx, "M-19 50C-23 32 -14 19 2 20 16 20 23 32 19 50 18 44 16 40 12 38 4 42 -4 38 -7 41 -12 39 -17 43 -19 50Z", g);
    return;
  }
  if (v.style === "wavy") {
    shape(ctx, "M-2 23C-16 24 -21 38 -20 60 -23 66 -24 58 -25 52 -26 32 -14 20 0 21 14 20 26 32 25 52 24 58 23 66 20 60 20 46 14 32 -2 23Z", g);
    return;
  }
  // Full see-through fringe with side locks.
  shape(ctx, "M-18.6 62C-21 60 -23 48 -22 42 -20 27 -10 21 0 21 10 21 20 27 22 42 23 48 21 60 18.6 62 18 54 17.6 49 16 44.5 14 46.5 12.6 46 11.4 44.6 9 47.4 6.6 46.4 5.4 45 3 47.6 .4 46.8 -.8 45 -3 47.4 -5.6 46.8 -6.8 45 -9 47.2 -11.4 46.4 -12.6 44.8 -14 46.4 -15.2 46.4 -16 44.8 -17.6 49 -18 54 -18.6 62Z", g);
}

export function drawVisitor(ctx: Ctx, w: number, h: number, v: Visitor, pose: Pose) {
  const tall = h > w;
  const s = tall ? h / 128 : h / 100;
  ctx.save();
  ctx.translate(w / 2, tall ? h * 0.06 : -h * 0.06);
  ctx.scale(s, s);
  // Shadow on the paper behind.
  ctx.save();
  ctx.translate(7, 5);
  ctx.globalAlpha = 0.1;
  for (const grow of [1.16, 1.09, 1.03]) {
    ctx.save();
    ctx.translate(0, 60);
    ctx.scale(grow, grow);
    ctx.translate(0, -60);
    shape(ctx, "M0 21C-20 21 -26 40 -25 60 -26 76 -36 86 -38 140L38 140C36 86 26 76 25 60 26 40 20 21 0 21Z", "#0a1430");
    ctx.restore();
  }
  ctx.restore();
  const lean = { chin: -0.07, heart: 0, peace: 0.1, cheeks: 0.05, tilt: -0.14, wave: 0.06 }[pose];
  const turnHead = (paint: () => void) => {
    ctx.save();
    ctx.translate(0, 74);
    ctx.rotate(lean);
    ctx.translate(0, -74);
    paint();
    ctx.restore();
  };
  turnHead(() => hairBack(ctx, v));
  const strap = v.collar === "strap";
  // Neck and body.
  shape(ctx, "M-7 66L-7.6 82C-14 86 -22 87 -27 92L27 92C22 87 14 86 7.6 82L7 66Z", v.skin);
  shape(ctx, "M-7 70C-3 76 3 76 7 70L7.2 77C3 81 -3 81 -7.2 77Z", v.shade);
  const cloth = ctx.createLinearGradient(-30, 80, 34, 130);
  cloth.addColorStop(0, v.top);
  cloth.addColorStop(0.55, v.top);
  cloth.addColorStop(1, v.topShade);
  if (strap) {
    shape(ctx, "M-30 92C-24 86 -14 86 -8 83L8 83C14 86 24 86 30 92L30 140 -30 140Z", v.skin);
    shape(ctx, "M-23 98Q0 106 23 98L25 140 -25 140Z", cloth);
    ctx.strokeStyle = v.top;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, 101);
    ctx.lineTo(-12, 85);
    ctx.moveTo(14, 101);
    ctx.lineTo(12, 85);
    ctx.stroke();
  } else {
    shape(ctx, "M-9 82C-16 86 -27 86 -31 95 -34 106 -33 124 -33 140L33 140C33 124 34 106 31 95 27 86 16 86 9 82 6 88 -6 88 -9 82Z", cloth);
  }
  if (v.collar === "sailor") {
    shape(ctx, "M-9 81L-19 86 -20 101 0 98 20 101 19 86 9 81 0 96Z", "#22305f");
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 0.9;
    ctx.stroke(new Path2D("M-17.4 87 -18.2 98.6 0 95.8 18.2 98.6 17.4 87"));
    shape(ctx, "M0 97L-8 104 -5 108 0 101 5 108 8 104Z", "#c22d3d");
  }
  if (v.collar === "round") {
    ctx.strokeStyle = v.topShade;
    ctx.lineWidth = 1.5;
    ctx.stroke(new Path2D("M-9 82.6C-6 89.4 6 89.4 9 82.6"));
  }
  turnHead(() => {
    face(ctx, v, pose);
    hairFront(ctx, v);
  });
  const bare = strap;
  if (pose === "chin") {
    arm(ctx, v, 1, [30, 116], [9, 82], bare);
    handShape(ctx, v, 6.6, 76, -0.5, "soft");
  } else if (pose === "peace") {
    arm(ctx, v, 1, [39, 112], [29, 76], bare);
    handShape(ctx, v, 27.6, 69, 0.16, "peace");
  } else if (pose === "cheeks") {
    arm(ctx, v, -1, [-32, 114], [-17, 80], bare);
    arm(ctx, v, 1, [32, 114], [17, 80], bare);
    handShape(ctx, v, -15, 72, 0.22, "soft");
    handShape(ctx, v, 15, 72, -0.22, "soft");
  } else if (pose === "heart") {
    arm(ctx, v, -1, [-41, 62], [-20, 25], bare);
    arm(ctx, v, 1, [41, 62], [20, 25], bare);
    handShape(ctx, v, -12, 20, 1.15, "soft");
    handShape(ctx, v, 12, 20, -1.15, "soft");
  } else if (pose === "wave") {
    arm(ctx, v, -1, [-42, 104], [-35, 66], bare);
    handShape(ctx, v, -34.4, 58, -0.12, "open");
  } else {
    arm(ctx, v, -1, [-32, 116], [-6, 104], bare);
    arm(ctx, v, 1, [32, 118], [4, 110], bare);
    handShape(ctx, v, -3, 103, 1.3, "soft");
  }
  ctx.restore();
}

/** One sample photo: a booth backdrop with one or two drawn visitors in front. */
export function samplePhoto(cell: Pick<Rect, "w" | "h">, scale: number, booth: BoothId, who: number[], pose: Pose) {
  const canvas = makeCanvas(cell.w * scale, cell.h * scale);
  const ctx = context(canvas);
  paintBackdrop(ctx, canvas.width, canvas.height, booth);
  if (who.length === 1) {
    drawVisitor(ctx, canvas.width, canvas.height, VISITORS[who[0]], pose);
  } else {
    who.forEach((person, i) => {
      ctx.save();
      ctx.translate(canvas.width * (i ? 0.2 : -0.2), canvas.height * (i ? 0.05 : 0.1));
      drawVisitor(ctx, canvas.width, canvas.height, VISITORS[person], i ? pose : pose === "peace" ? "tilt" : "peace");
      ctx.restore();
    });
  }
  return canvas;
}
