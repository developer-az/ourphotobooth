import type { Rect } from "./layouts";
import { context, makeCanvas } from "./random";
import { plainRoom, type BoothId } from "./booths";
import { paintWall } from "./rooms";

/** Drawn visitors for the sample prints on the shop wall. Nobody real. */
type Hair =
  | "fringe" | "parted" | "wavy" | "bob" | "bun" | "ponytail" | "pigtails" | "braids" | "curls" | "crop"
  | "sidepart" | "twoblock" | "bowl" | "perm" | "receding" | "scarf";
type Top = "tee" | "knit" | "shirt" | "sailor" | "strap" | "hoodie" | "turtle" | "stripes" | "dungarees" | "blazer";
type Age = "child" | "adult" | "elder";

interface Visitor {
  /** Skin, its shade, hair, its shine. */
  skin: string;
  shade: string;
  hair: string;
  shine: string;
  style: Hair;
  top: Top;
  cloth: string;
  fold: string;
  accent?: string;
  /** Width of the face and squareness of the jaw, 1 is average. */
  wide?: number;
  jaw?: number;
  eyes?: "round" | "narrow";
  lips?: string;
  age?: Age;
  extra?: ("glasses" | "round-glasses" | "beard" | "moustache" | "earrings" | "freckles" | "cap" | "beret" | "beanie")[];
}

type Mood = "smile" | "laugh" | "pout" | "wink" | "calm" | "wow";
type Gesture = "soft" | "peace" | "open" | "fist" | "point" | "finger-heart";
type Prop = "cup" | "flowers" | "bear" | "phone" | "balloon" | "camera" | "fan";
type Wear = "cat" | "bunny" | "bow" | "party" | "shades" | "crown";

interface Pose {
  mood: Mood;
  /** Tilt of the head in radians, and where it looks: -1 left, 1 right. */
  tilt?: number;
  look?: number;
  /** Elbow, hand, gesture and its turn. The first arm is on the left of the picture. */
  left?: [ex: number, ey: number, hx: number, hy: number, gesture: Gesture, turn: number];
  right?: [ex: number, ey: number, hx: number, hy: number, gesture: Gesture, turn: number];
}

const SKIN: Record<string, [string, string]> = {
  pale: ["#fbe4d9", "#e7b8a4"], fair: ["#f6d9c6", "#dca58a"], warm: ["#efc7a6", "#cd9470"],
  tan: ["#d9a47d", "#b17a54"], brown: ["#b07850", "#855432"], deep: ["#80503a", "#573222"],
};
const HAIR: Record<string, [string, string]> = {
  black: ["#1b191f", "#4c4a59"], soft: ["#2c211f", "#6a5148"], brown: ["#4b3228", "#8d6650"], auburn: ["#74402c", "#b87450"],
  honey: ["#a87b4e", "#dfba84"], ash: ["#8d8276", "#c4b8a8"], grey: ["#8f9299", "#cfd2d8"], white: ["#c9cbd0", "#f5f6f8"], rose: ["#b3707d", "#e5a9b1"],
};

const someone = (skin: keyof typeof SKIN, hair: keyof typeof HAIR, style: Hair, top: Top, cloth: string, fold: string, more: Partial<Visitor> = {}): Visitor => ({
  skin: SKIN[skin][0], shade: SKIN[skin][1], hair: HAIR[hair][0], shine: HAIR[hair][1], style, top, cloth, fold, ...more,
});

export const VISITORS: Visitor[] = [
  someone("pale", "black", "fringe", "knit", "#f6f4f4", "#cdd0da"), // 0
  someone("fair", "soft", "bob", "turtle", "#23263a", "#10121f", { extra: ["earrings"] }),
  someone("pale", "honey", "wavy", "strap", "#faf8f6", "#d5d2d9", { lips: "#c94f62" }),
  someone("warm", "black", "twoblock", "tee", "#ece7dc", "#beb5a5", { jaw: 1.15 }),
  someone("pale", "black", "bun", "sailor", "#ffffff", "#ccd3e2"),
  someone("deep", "black", "curls", "tee", "#e9b44c", "#b98326", { extra: ["earrings"], lips: "#a34a4f" }), // 5
  someone("fair", "soft", "sidepart", "shirt", "#dfe8f2", "#a9b8cb", { jaw: 1.2, extra: ["glasses"] }),
  someone("warm", "grey", "perm", "knit", "#a8566a", "#75354a", { age: "elder", extra: ["round-glasses", "earrings"], wide: 1.06 }),
  someone("fair", "white", "receding", "blazer", "#5b6470", "#383f49", { age: "elder", jaw: 1.15, extra: ["glasses", "moustache"], wide: 1.05 }),
  someone("pale", "black", "bowl", "stripes", "#fbf7ee", "#cfc7b6", { age: "child", accent: "#d64d4d" }),
  someone("fair", "brown", "pigtails", "dungarees", "#f7ecd6", "#d1c09c", { age: "child", accent: "#4f77a8" }), // 10
  someone("tan", "black", "ponytail", "hoodie", "#5f8f7c", "#3b6353", { extra: ["earrings"] }),
  someone("brown", "black", "scarf", "blazer", "#c9b7a1", "#9a8468", { accent: "#4d6a72", lips: "#b0525a" }),
  someone("deep", "black", "crop", "hoodie", "#c84f3b", "#8b2e22", { jaw: 1.2, extra: ["beard"] }),
  someone("fair", "auburn", "parted", "dungarees", "#fbf6ea", "#d3c8b2", { accent: "#55606e", extra: ["freckles"] }),
  someone("warm", "soft", "braids", "stripes", "#fdfbf6", "#cfcabf", { accent: "#2f5486", extra: ["beret"], lips: "#b83e4e" }), // 15
  someone("tan", "soft", "crop", "shirt", "#40566f", "#26364a", { jaw: 1.18, extra: ["moustache", "cap"], accent: "#e6e1d5" }),
  someone("pale", "rose", "bob", "strap", "#24252c", "#111216", { lips: "#b03a4c", extra: ["earrings"] }),
  someone("brown", "soft", "wavy", "knit", "#e4dccb", "#b7a98d", { lips: "#a8474f" }),
  someone("fair", "black", "twoblock", "blazer", "#2a2d36", "#14161c", { jaw: 1.1, eyes: "narrow" }),
  someone("pale", "ash", "parted", "turtle", "#d8dfe9", "#a3afc0", { eyes: "narrow", lips: "#c2606b" }), // 20
  someone("deep", "black", "braids", "strap", "#6f4c93", "#47295f", { lips: "#96404d", extra: ["earrings"] }),
  someone("warm", "black", "crop", "tee", "#3f4349", "#212429", { wide: 1.1, jaw: 1.2, extra: ["round-glasses"] }),
  someone("tan", "brown", "bowl", "hoodie", "#eec24f", "#bd8f25", { age: "child" }),
  someone("fair", "soft", "bun", "shirt", "#fbfbfd", "#c7cedb", { extra: ["round-glasses"], wide: 0.95 }),
  someone("deep", "black", "pigtails", "tee", "#f3a6b5", "#c97186", { age: "child" }), // 25
  someone("warm", "brown", "sidepart", "knit", "#7b8c62", "#525f3d", { jaw: 1.12, extra: ["beard"] }),
  someone("pale", "soft", "ponytail", "sailor", "#fdfdfd", "#c9d0df", { extra: ["freckles"] }),
  someone("fair", "black", "parted", "blazer", "#8a2f3b", "#581a24", { lips: "#a92f3f", extra: ["earrings"], eyes: "narrow" }),
  someone("tan", "grey", "crop", "knit", "#35557c", "#1f3552", { age: "elder", jaw: 1.2, extra: ["beard"], wide: 1.05 }),
  someone("fair", "honey", "crop", "hoodie", "#dcd6cc", "#a9a193", { extra: ["beanie", "freckles"], accent: "#b8433f", jaw: 1.05 }), // 30
  someone("brown", "black", "curls", "shirt", "#f2f0ea", "#c4beb0", { jaw: 1.12, extra: ["glasses"] }),
];

const POSES = {
  chin: { mood: "pout", tilt: -0.08, look: -0.25, right: [30, 117, 9, 82, "soft", -0.5] },
  heart: { mood: "laugh", left: [-41, 62, -13, 24, "soft", 1.15], right: [41, 62, 13, 24, "soft", -1.15] },
  peace: { mood: "wink", tilt: 0.1, look: 0.2, right: [39, 112, 28, 70, "peace", 0.16] },
  cheeks: { mood: "smile", tilt: 0.05, left: [-32, 115, -16, 74, "soft", 0.22], right: [32, 115, 16, 74, "soft", -0.22] },
  calm: { mood: "calm", tilt: -0.05, look: 0.55 },
  wave: { mood: "laugh", tilt: 0.06, left: [-42, 104, -34, 60, "open", -0.12] },
  profile: { mood: "calm", tilt: -0.1, look: -0.95, right: [36, 114, 21, 62, "soft", -0.4] },
  salute: { mood: "smile", tilt: 0.08, look: 0.15, right: [46, 80, 23, 40, "open", -1.05] },
  hair: { mood: "pout", tilt: 0.12, look: 0.5, left: [-44, 72, -21, 36, "soft", 0.7], right: [44, 72, 21, 36, "soft", -0.7] },
  fingerHeart: { mood: "wink", tilt: -0.1, left: [-36, 116, -26, 76, "finger-heart", 0.1] },
  twoPeace: { mood: "laugh", left: [-38, 114, -29, 70, "peace", -0.2], right: [38, 114, 29, 70, "peace", 0.2] },
  shh: { mood: "calm", tilt: 0.04, look: -0.1, right: [31, 118, 3, 78, "point", -0.1] },
  wow: { mood: "wow", tilt: -0.04, left: [-34, 114, -20, 70, "open", 0.25], right: [34, 114, 20, 70, "open", -0.25] },
  cheer: { mood: "laugh", tilt: 0.05, left: [-40, 62, -33, 22, "fist", -0.1], right: [40, 62, 33, 22, "fist", 0.1] },
  hold: { mood: "smile", tilt: -0.07, left: [-31, 118, -10, 104, "fist", 1.2], right: [31, 118, 10, 106, "fist", -1.2] },
  lookUp: { mood: "smile", tilt: -0.2, look: 0.7 },
  shy: { mood: "smile", tilt: 0.17, look: 0.35, right: [30, 118, 13, 83, "soft", -0.7] },
} satisfies Record<string, Pose>;
type PoseId = keyof typeof POSES;

/** A group that came in together, with what they did in each cut. */
interface Party {
  who: number[];
  poses: PoseId[];
  prop?: Prop;
  wear?: Wear;
  /** How close they stood to the camera, 1 is normal. */
  near?: number;
}

const PARTIES: Party[] = [
  { who: [0], poses: ["chin", "hair", "cheeks", "shy"] },
  { who: [7, 8], poses: ["calm", "peace", "heart", "wave"] },
  { who: [3], poses: ["calm", "salute", "peace", "chin"], near: 1.12 },
  { who: [5, 11, 18], poses: ["twoPeace", "peace", "cheer", "wow"] },
  { who: [28], poses: ["profile", "calm", "hair", "shh"], near: 1.2 },
  { who: [2, 17], poses: ["fingerHeart", "cheeks", "peace", "calm"], wear: "shades" },
  { who: [14], poses: ["hold", "shy", "hold", "wave"], prop: "flowers" },
  { who: [6, 24, 9], poses: ["wave", "peace", "cheeks", "heart"] },
  { who: [13], poses: ["cheer", "calm", "peace", "lookUp"], near: 1.08 },
  { who: [4, 27], poses: ["heart", "salute", "twoPeace", "shy"] },
  { who: [21], poses: ["calm", "shy", "hair", "peace"], wear: "bow" },
  { who: [19, 20], poses: ["calm", "profile", "chin", "peace"], near: 1.1 },
  { who: [10, 25], poses: ["wow", "cheer", "twoPeace", "cheeks"], wear: "party" },
  { who: [12], poses: ["shy", "peace", "chin", "hold"], prop: "cup" },
  { who: [30, 16, 22, 31], poses: ["cheer", "peace", "wave", "twoPeace"] },
  { who: [1], poses: ["shh", "chin", "profile", "fingerHeart"], near: 1.15 },
  { who: [29, 23], poses: ["peace", "calm", "wave", "cheer"], wear: "cat" },
  { who: [15], poses: ["hold", "profile", "peace", "chin"], prop: "camera" },
  { who: [26, 2], poses: ["calm", "heart", "shy", "peace"] },
  { who: [9], poses: ["wow", "twoPeace", "cheeks", "hold"], prop: "bear" },
  { who: [0, 1, 4], poses: ["cheeks", "peace", "heart", "wow"], wear: "bunny" },
  { who: [31], poses: ["lookUp", "peace", "salute", "calm"] },
  { who: [20], poses: ["hold", "calm", "shy", "hair"], prop: "fan" },
  { who: [7, 10], poses: ["cheeks", "peace", "wave", "heart"] },
  { who: [22, 24], poses: ["fingerHeart", "twoPeace", "calm", "lookUp"], prop: "balloon" },
  { who: [17], poses: ["profile", "shh", "peace", "calm"], wear: "shades", near: 1.2 },
  { who: [18, 13, 23], poses: ["peace", "wave", "wow", "cheeks"] },
  { who: [27], poses: ["salute", "peace", "cheeks", "wave"] },
  { who: [12, 5], poses: ["peace", "calm", "fingerHeart", "heart"] },
  { who: [30], poses: ["cheer", "chin", "wow", "peace"] },
  { who: [28, 19, 1, 6], poses: ["calm", "peace", "salute", "wow"], near: 1.05 },
  { who: [11], poses: ["hold", "peace", "lookUp", "shy"], prop: "phone" },
  { who: [21, 25], poses: ["cheeks", "wave", "heart", "peace"], wear: "crown" },
  { who: [8], poses: ["calm", "peace", "salute", "lookUp"], near: 1.12 },
  { who: [15, 14], poses: ["chin", "twoPeace", "profile", "fingerHeart"] },
  { who: [16], poses: ["peace", "calm", "cheer", "salute"] },
  { who: [24], poses: ["shy", "wow", "hold", "cheeks"], prop: "bear" },
];

type Ctx = CanvasRenderingContext2D;

function shape(ctx: Ctx, d: string, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(d));
}

function line(ctx: Ctx, d: string, colour: string, width: number) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke(new Path2D(d));
}

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Hair shape with a few lighter strands inside it. */
function locks(ctx: Ctx, v: Visitor, d: string, strands = "") {
  const g = ctx.createLinearGradient(-22, 18, 24, 104);
  g.addColorStop(0, v.hair);
  g.addColorStop(0.16, v.shine);
  g.addColorStop(0.34, v.hair);
  g.addColorStop(1, v.hair);
  shape(ctx, d, g);
  if (!strands) return;
  ctx.save();
  ctx.clip(new Path2D(d));
  ctx.globalAlpha = 0.4;
  line(ctx, strands, v.shine, 0.8);
  ctx.restore();
}

const FALL = "M-21 50C-23 70 -25 90 -23 116M-17 60C-19 80 -20 96 -18 116M21 50C23 70 25 90 23 116M17 60C19 80 20 96 18 116M-24 62C-26 84 -28 100 -26 112M24 62C26 84 28 100 26 112";

function hairBack(ctx: Ctx, v: Visitor) {
  switch (v.style) {
    case "fringe":
      return locks(ctx, v, "M0 22C-18 21 -26 36 -25 56 -24 78 -30 98 -27 116 -18 122 -8 118 0 118 8 118 18 122 27 116 30 98 24 78 25 56 26 36 18 21 0 22Z", FALL);
    case "parted":
      return locks(ctx, v, "M0 22C-17 21 -24 35 -24 54 -24 76 -27 92 -24 108 -16 113 -8 110 0 110 8 110 16 113 24 108 27 92 24 76 24 54 24 35 17 21 0 22Z", FALL);
    case "wavy":
      return locks(ctx, v, "M0 21C-20 20 -28 36 -26 52 -32 62 -26 70 -31 80 -26 90 -33 98 -26 110 -16 116 -10 108 0 110 10 108 16 116 26 110 33 98 26 90 31 80 26 70 32 62 26 52 28 36 20 20 0 21Z",
        "M-24 52C-29 62 -23 70 -28 80 -23 90 -30 98 -23 108M24 52C29 62 23 70 28 80 23 90 30 98 23 108M-20 66C-24 76 -19 84 -23 96M20 66C24 76 19 84 23 96");
    case "bob":
      return locks(ctx, v, "M0 22C-19 21 -26 36 -26 54 -27 66 -27 74 -22 79 -12 82 12 82 22 79 27 74 27 66 26 54 26 36 19 21 0 22Z", "M-23 50C-24 62 -24 70 -20 78M23 50C24 62 24 70 20 78");
    case "bun":
      locks(ctx, v, "M0 5C10 5 14 11 13 17 12 25 -12 25 -13 17 -14 11 -10 5 0 5Z", "M-9 9C-4 13 4 13 9 9M-11 15C-4 19 4 19 11 15");
      return locks(ctx, v, "M0 23C-17 22 -23 36 -21 54 -20 62 20 62 21 54 23 36 17 22 0 23Z");
    case "ponytail":
      locks(ctx, v, "M6 20C20 10 36 20 36 40 37 62 30 78 35 96 26 92 22 80 24 62 25 46 20 32 8 30Z", "M22 20C32 30 30 56 28 74 28 82 30 88 32 92");
      return locks(ctx, v, "M0 23C-17 22 -23 36 -21 54 -20 62 20 62 21 54 23 36 17 22 0 23Z");
    case "pigtails":
      locks(ctx, v, "M-20 48C-34 44 -40 58 -36 72 -35 80 -30 86 -27 90 -23 82 -22 66 -18 58ZM20 48C34 44 40 58 36 72 35 80 30 86 27 90 23 82 22 66 18 58Z", "M-26 52C-32 62 -31 74 -28 84M26 52C32 62 31 74 28 84");
      return locks(ctx, v, "M0 23C-18 22 -24 36 -22 56 -20 62 20 62 22 56 24 36 18 22 0 23Z");
    case "braids": {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) blob(ctx, side * (20.5 + Math.sin(i * 1.3) * 0.9), 66 + i * 7.6, 4.6 - i * 0.3, 5, i % 2 ? v.hair : mix(v.hair, v.shine, 0.35));
        blob(ctx, side * 20.5, 110, 2.4, 4.4, v.hair);
      }
      return locks(ctx, v, "M0 23C-18 22 -24 36 -22 58 -21 68 21 68 22 58 24 36 18 22 0 23Z");
    }
    case "curls": {
      const rings: [number, number, number][] = [[0, 24, 13], [-14, 27, 12], [14, 27, 12], [-23, 38, 11], [23, 38, 11], [-26, 51, 10], [26, 51, 10], [-23, 63, 9], [23, 63, 9]];
      for (const [x, y, r] of rings) blob(ctx, x, y, r, r, v.hair);
      ctx.save();
      ctx.globalAlpha = 0.5;
      for (const [x, y, r] of rings) line(ctx, `M${x - r * 0.6} ${y}A${r * 0.6} ${r * 0.6} 0 0 1 ${x + r * 0.5} ${y - r * 0.3}`, v.shine, 1);
      ctx.restore();
      return;
    }
    case "perm":
      for (const [x, y] of [[0, 25], [-10, 26], [10, 26], [-18, 33], [18, 33], [-21, 43], [21, 43], [-20, 53], [20, 53]]) blob(ctx, x, y, 7.6, 7.2, v.hair);
      return;
    case "scarf":
      return;
    case "receding":
      return locks(ctx, v, "M-17 40C-22 44 -21 56 -17 60L17 60C21 56 22 44 17 40Z");
    default:
      return locks(ctx, v, "M0 21C-18 20 -23 34 -21 50 -19 58 19 58 21 50 23 34 18 20 0 21Z");
  }
}

function hairFront(ctx: Ctx, v: Visitor) {
  switch (v.style) {
    case "fringe":
    case "bob":
    case "bowl":
      // See-through fringe with side locks.
      return locks(ctx, v, "M-18.6 62C-21 60 -23 48 -22 42 -20 27 -10 21 0 21 10 21 20 27 22 42 23 48 21 60 18.6 62 18 54 17.6 49 16 44.5 14 46.5 12.6 46 11.4 44.6 9 47.4 6.6 46.4 5.4 45 3 47.6 .4 46.8 -.8 45 -3 47.4 -5.6 46.8 -6.8 45 -9 47.2 -11.4 46.4 -12.6 44.8 -14 46.4 -15.2 46.4 -16 44.8 -17.6 49 -18 54 -18.6 62Z",
        "M-4 24C-8 30 -10 36 -11 44M2 24C2 32 1 38 0 45M7 25C10 31 11 38 11 44M-10 27C-15 33 -17 40 -17 48M13 28C17 34 18 40 18 48");
    case "parted":
    case "braids":
      return locks(ctx, v, "M1 24C-6 25 -13 32 -16 42 -18 50 -19 58 -20 66 -24 58 -24 42 -20 33 -15 24 -7 21 0 21 9 21 17 25 21 34 24 43 24 58 20 66 19 58 18 50 16 43 13 33 8 26 1 24Z",
        "M-2 24C-10 28 -16 36 -18 50M4 24C11 28 16 36 18 50M-7 23C-15 28 -20 38 -21 52M9 23C16 28 20 38 21 52");
    case "wavy":
      return locks(ctx, v, "M-4 23C-16 26 -20 38 -20 60 -23 66 -24 58 -25 52 -26 32 -14 20 0 21 14 20 26 32 25 52 24 58 23 66 20 60 21 44 14 30 -4 23Z", "M0 23C12 27 19 38 21 54M-7 24C-17 29 -21 40 -22 54");
    case "bun":
    case "ponytail":
      return locks(ctx, v, "M-18.6 54C-22 36 -14 21 0 21 14 21 22 36 18.6 54 18 44 13 33 1 32 -12 33 -18 44 -18.6 54Z", "M-14 34C-9 27 -3 24 1 23M14 34C9 27 4 24 1 23M-6 32C-3 28 0 25 1 23M8 32C5 28 3 25 1 23");
    case "pigtails":
      return locks(ctx, v, "M0 23C-6 26 -14 34 -18.6 52 -23 40 -18 21 0 21 18 21 23 40 18.6 52 14 34 6 26 0 23Z", "M-3 24C-11 28 -16 36 -19 46M3 24C11 28 16 36 19 46");
    case "curls":
      for (const [x, y, r] of [[-13, 32, 6], [-5, 29, 6.4], [4, 29, 6.4], [13, 32, 6], [-18.5, 40, 4.6], [18.5, 40, 4.6]]) blob(ctx, x, y, r, r, v.hair);
      return;
    case "perm":
      for (const [x, y] of [[-14, 34], [-7, 30], [1, 29], [9, 30], [15, 35]]) blob(ctx, x, y, 5.4, 5, v.hair);
      ctx.save();
      ctx.globalAlpha = 0.6;
      for (const [x, y] of [[-14, 33], [-7, 29], [1, 28], [9, 29], [15, 34], [-20, 43], [20, 43]]) line(ctx, `M${x - 3} ${y}A3 3 0 0 1 ${x + 3} ${y}`, v.shine, 1);
      ctx.restore();
      return;
    case "crop":
      return locks(ctx, v, "M-18.6 48C-22 32 -14 21 1 21 15 21 22 32 18.6 48 18 42 16 38 14 35 6 33 -6 33 -13 35 -16 38 -18 42 -18.6 48Z", "M-10 32L-9 25M-3 31L-2 23M4 31L4 23M11 33L10 26");
    case "sidepart":
      return locks(ctx, v, "M-18.6 48C-23 32 -14 18 3 19 17 19 23 31 18.6 48 18 42 17 39 15 36 5 37 -5 34 -9 28 -11 33 -17 39 -18.6 48Z", "M-8 27C-2 32 8 35 15 35M-5 24C2 28 12 30 18 36M-11 26C-15 31 -18 37 -18 43");
    case "twoblock":
      return locks(ctx, v, "M-18.6 50C-24 32 -15 18 2 19 18 19 24 33 18.6 50 18 45 17 42 15 40 11 44 7 38 2 42 -2 45 -5 39 -8 43 -11 46 -14 41 -15 42 -17 44 -18 46 -18.6 50Z", "M-2 22C-8 28 -12 34 -12 43M3 22C3 30 1 36 0 42M8 23C13 29 14 35 13 41");
    case "scarf": {
      const cloth = v.accent!;
      const dark = mix(cloth, "#000000", 0.32);
      ctx.fillStyle = cloth;
      ctx.fill(new Path2D("M0 17C-22 17 -27 36 -25 54 -24 70 -30 84 -34 98 -18 108 18 108 34 98 30 84 24 70 25 54 27 36 22 17 0 17ZM0 32C11 32 16.4 40 16 51 15.6 61 9 71.5 0 72.4 -9 71.5 -15.6 61 -16 51 -16.4 40 -11 32 0 32Z"), "evenodd");
      return line(ctx, "M-17 60C-14 74 -4 78 6 77M-22 72C-14 86 4 90 20 84M-26 88C-12 98 10 98 26 90M-20 34C-12 24 8 22 18 30", dark, 1);
    }
    case "receding":
      return locks(ctx, v, "M-18.4 54C-22 44 -20 34 -14 31 -16 38 -17 44 -18.4 54ZM18.4 54C22 44 20 34 14 31 16 38 17 44 18.4 54Z");
  }
}

function mix(a: string, b: string, share: number) {
  const read = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(read(a, i) * (1 - share) + read(b, i) * share)).join()})`;
}

function face(ctx: Ctx, v: Visitor, pose: Pose) {
  const jaw = v.jaw ?? 1;
  const child = v.age === "child";
  const low = child ? 70.5 : 73.5;
  const cheek = 9 * (0.5 + jaw * 0.5);
  const outline = `M0 28C13 28 18.6 38 18 50 17.6 60 ${cheek + 1.5} ${low - 1.5} 0 ${low} ${-cheek - 1.5} ${low - 1.5} -17.6 60 -18 50 -18.6 38 -13 28 0 28Z`;
  if (v.style !== "scarf") {
    for (const side of [-1, 1]) {
      blob(ctx, side * 18, 53, 2.8, 4.8, v.shade);
      blob(ctx, side * 17.6, 52.6, 2.2, 4, v.skin);
    }
  }
  const g = ctx.createRadialGradient(-6, 45, 3, 0, 51, 28);
  g.addColorStop(0, mix(v.skin, "#ffffff", 0.2));
  g.addColorStop(0.5, v.skin);
  g.addColorStop(1, v.shade);
  shape(ctx, outline, g);

  ctx.save();
  ctx.clip(new Path2D(outline));
  // Shade under the hair and along the side away from the light.
  const brow = ctx.createLinearGradient(0, 28, 0, 48);
  brow.addColorStop(0, "rgba(70,30,20,.34)");
  brow.addColorStop(1, "rgba(70,30,20,0)");
  ctx.fillStyle = brow;
  ctx.fillRect(-20, 28, 40, 20);

  // Everything on the face slides along when the head turns.
  const look = pose.look ?? 0;
  ctx.translate(look * 5.6, 0);
  for (const side of [-1, 1]) {
    const x = side * 10.4;
    const blush = ctx.createRadialGradient(x, 59.5, 0, x, 59.5, 6);
    blush.addColorStop(0, child ? "rgba(236,96,104,.42)" : "rgba(230,96,104,.26)");
    blush.addColorStop(1, "rgba(230,96,104,0)");
    ctx.fillStyle = blush;
    ctx.fillRect(x - 7, 52, 14, 14);
  }
  if (v.extra?.includes("freckles")) for (const [x, y] of [[-9, 57], [-6.6, 58.4], [-11.4, 58.6], [9, 57], [6.6, 58.4], [11.4, 58.6], [-3, 57.6], [3, 57.6]]) blob(ctx, x, y, 0.5, 0.5, v.shade);
  if (v.age === "elder") {
    ctx.globalAlpha = 0.75;
    line(ctx, "M-5.6 60.5C-7.6 62 -8.4 64 -8.2 66M5.6 60.5C7.6 62 8.4 64 8.2 66M-13.4 51C-14.8 50.4 -15.4 49.4 -15.8 48.4M13.4 51C14.8 50.4 15.4 49.4 15.8 48.4M-6 37.6C-2 36.8 2 36.8 6 37.6M-5 40.4C-2 39.8 2 39.8 5 40.4", v.shade, 0.8);
    ctx.globalAlpha = 1;
  }

  const open = v.eyes === "narrow" ? 0.72 : child ? 1.22 : 1;
  for (const side of [-1, 1]) {
    // The far eye gets narrower as the head turns away.
    const squeeze = 1 - Math.max(0, look * side) * 0.34;
    ctx.save();
    ctx.translate(side * 7.3 * squeeze, 52);
    ctx.scale(squeeze, 1);
    const shut = pose.mood === "laugh" || (pose.mood === "wink" && side === 1);
    if (shut) line(ctx, "M-3.2 .8C-1.6 -1.7 1.6 -1.7 3.2 .8", "#2a1a19", 1.25);
    else {
      const tall = pose.mood === "wow" ? 1.35 : pose.mood === "calm" ? 0.86 : 1;
      const eye = `M-3.3 .5C-1.8 ${-2.5 * open * tall} 1.6 ${-2.7 * open * tall} 3.4 ${side > 0 ? -0.5 : 0.1} 2 ${1.9 * open} -1.6 ${2.1 * open} -3.3 .5Z`;
      shape(ctx, eye, "#fbf6f3");
      ctx.save();
      ctx.clip(new Path2D(eye));
      blob(ctx, look * 1.1, -0.2, 1.75, 1.95, "#2e1b17");
      blob(ctx, look * 1.1 + 0.6, -0.9, 0.55, 0.55, "#ffffff");
      ctx.restore();
      line(ctx, `M${side > 0 ? -3.2 : -3.8} .3C-1.8 ${-2.6 * open * tall} 1.6 ${-2.8 * open * tall} ${side > 0 ? 3.9 : 3.3} -.4`, "#241614", v.jaw && v.jaw > 1.08 ? 0.75 : 1.1);
    }
    const lift = pose.mood === "wow" ? -2 : pose.mood === "laugh" ? -0.6 : 0;
    ctx.globalAlpha = 0.8;
    line(ctx, side < 0 ? `M-4.6 ${-5.4 + lift}C-2.6 ${-7.2 + lift} .6 ${-7 + lift} 2.8 ${-6 + lift}` : `M4.6 ${-5.4 + lift}C2.6 ${-7.2 + lift} -.6 ${-7 + lift} -2.8 ${-6 + lift}`,
      v.age === "elder" || v.style === "scarf" ? mix(v.hair, "#443a36", 0.4) : v.hair, v.jaw && v.jaw > 1.08 ? 1.7 : 1.05);
    ctx.restore();
  }

  // Nose: a soft side and the wings.
  ctx.globalAlpha = 0.5;
  line(ctx, `M${1.2 + look} 52C${1.8 + look * 1.6} 55 ${2.2 + look * 2} 57.4 ${1.9 + look * 2} 59`, v.shade, 1.1);
  ctx.globalAlpha = 1;
  line(ctx, `M${-1.9 + look} 59.6C${-0.8 + look * 1.4} 60.8 ${0.8 + look * 1.4} 60.8 ${2 + look} 59.6`, v.shade, 0.95);

  const lips = v.lips ?? (v.jaw && v.jaw > 1.08 ? mix(v.shade, "#a4454a", 0.45) : "#cf6470");
  if (pose.mood === "laugh") {
    shape(ctx, "M-5 63.4C-2.4 64.4 2.4 64.4 5 63.4 4.4 69.2 -4.4 69.2 -5 63.4Z", "#7d2530");
    shape(ctx, "M-4.4 63.7C-2 64.6 2 64.6 4.4 63.7L3.8 65.7C1.6 66.2 -1.6 66.2 -3.8 65.7Z", "#fffaf6");
    line(ctx, "M-5 63.4C-2.4 64.4 2.4 64.4 5 63.4 4.2 69 -4.2 69 -5 63.4Z", lips, 0.9);
  } else if (pose.mood === "wow") {
    blob(ctx, 0, 66, 2.6, 3.2, "#7d2530");
    line(ctx, "M-2.6 66A2.6 3.2 0 1 0 2.6 66 2.6 3.2 0 1 0 -2.6 66Z", lips, 1.1);
  } else if (pose.mood === "pout") {
    shape(ctx, "M-2.6 65.4C-1.6 63.6 -.6 64.2 0 64.6 .6 64.2 1.6 63.6 2.6 65.4 1.6 68 -1.6 68 -2.6 65.4Z", lips);
  } else {
    const up = pose.mood === "calm" ? 0.2 : 1.3;
    shape(ctx, `M-4.2 ${65.4 - up}C-2 ${64.6 + up * 0.3} -.8 ${64 + up * 0.4} 0 ${64.6 + up * 0.4} .8 ${64 + up * 0.4} 2 ${64.6 + up * 0.3} 4.2 ${65.4 - up} 2 ${68 + up * 0.2} -2 ${68 + up * 0.2} -4.2 ${65.4 - up}Z`, lips);
    line(ctx, `M-4.2 ${65.4 - up}C-1.6 ${65.8 + up * 0.5} 1.6 ${65.8 + up * 0.5} 4.2 ${65.4 - up}`, mix(v.shade, "#5a1c24", 0.6), 0.7);
  }

  ctx.globalAlpha = v.age === "elder" ? 0.95 : 0.78;
  if (v.extra?.includes("beard")) {
    ctx.fillStyle = v.hair;
    ctx.fill(new Path2D("M-17 53C-16 60 -10.6 62.6 -5.6 61.4 -2 60.6 2 60.6 5.6 61.4 10.6 62.6 16 60 17 53L18.6 60 11 76 -11 76 -18.6 60ZM-5 65C-3.6 63.2 3.6 63.2 5 65 3.6 69.4 -3.6 69.4 -5 65Z"), "evenodd");
  }
  if (v.extra?.includes("moustache")) shape(ctx, "M0 61.4C-3 60.6 -6 62 -7.2 64.6 -4 64.4 -2 63.8 0 63.4 2 63.8 4 64.4 7.2 64.6 6 62 3 60.6 0 61.4Z", v.hair);
  ctx.globalAlpha = 1;
  ctx.restore();

  ctx.save();
  ctx.translate(look * 5, 0);
  if (v.extra?.includes("glasses")) {
    line(ctx, "M-12.2 48.6H-3.2C-2.6 55 -4 57 -7.6 57 -11.6 57 -12.8 54.6 -12.2 48.6ZM12.2 48.6H3.2C2.6 55 4 57 7.6 57 11.6 57 12.8 54.6 12.2 48.6ZM-3 50.4C-1.4 49.6 1.4 49.6 3 50.4M-12.4 50L-17.4 49M12.4 50L17.4 49", "#24262b", 1.15);
  } else if (v.extra?.includes("round-glasses")) {
    line(ctx, "M-12.6 52.4A5 5 0 1 0 -2.6 52.4 5 5 0 1 0 -12.6 52.4ZM2.6 52.4A5 5 0 1 0 12.6 52.4 5 5 0 1 0 2.6 52.4ZM-2.6 51.6C-1.4 50.6 1.4 50.6 2.6 51.6M-12.6 51.4L-17.4 50M12.6 51.4L17.4 50", "#8a6b3a", 0.9);
  }
  ctx.restore();
  if (v.extra?.includes("earrings")) for (const side of [-1, 1]) blob(ctx, side * 18.6, 60, 1.3, 1.9, "#e9c665");
}

function hat(ctx: Ctx, v: Visitor) {
  const colour = v.accent ?? "#33373f";
  const dark = mix(colour, "#000000", 0.3);
  if (v.extra?.includes("cap")) {
    shape(ctx, "M-19.6 37C-21 22 -11 14 1 14 13 14 21 22 19.6 37 7 32 -7 32 -19.6 37Z", colour);
    shape(ctx, "M-19.6 37C-8 30 10 30 20 36 28 37 30 41 26 42 12 36 -6 37 -19.6 41Z", dark);
    line(ctx, "M1 14C-2 20 -2 27 -1 32M1 14C-9 18 -13 26 -13 34M1 14C10 18 13 26 13 33", dark, 0.6);
  }
  if (v.extra?.includes("beret")) {
    shape(ctx, "M-21 34C-31 26 -20 12 1 12 24 11 31 24 22 34 10 27 -8 27 -21 34Z", "#8c2f39");
    line(ctx, "M-20 34C-8 28 10 28 21 34", "#641f27", 2.4);
    line(ctx, "M2 12L4 8.6", "#641f27", 1.8);
  }
  if (v.extra?.includes("beanie")) {
    shape(ctx, "M-20 38C-22 20 -11 11 0 11 11 11 22 20 20 38Z", colour);
    shape(ctx, "M-21 32H21V41C8 38 -8 38 -21 41Z", dark);
    line(ctx, "M-15 33V39M-9 33V38M-3 33V37.6M3 33V37.6M9 33V38M15 33V39M-10 14C-13 20 -14 26 -14 31M0 11V31M10 14C13 20 14 26 14 31", colour, 0.8);
  }
}

function wearing(ctx: Ctx, wear: Wear, look: number) {
  if (wear === "cat") {
    shape(ctx, "M-20 32-21 11-6 22ZM20 32 21 11 6 22Z", "#24252b");
    shape(ctx, "M-17.6 27-18.4 16-10 22ZM17.6 27 18.4 16 10 22Z", "#f0a7b8");
  } else if (wear === "bunny") {
    shape(ctx, "M-12 26C-22 8 -20 -12 -13 -13 -5 -12 -4 8 -5 23ZM12 26C22 8 20 -12 13 -13 5 -12 4 8 5 23Z", "#fbf9f7");
    shape(ctx, "M-11 19C-16 6 -16 -6 -13 -7 -9 -6 -8 8 -8 18ZM11 19C16 6 16 -6 13 -7 9 -6 8 8 8 18Z", "#f4b8c5");
  } else if (wear === "bow") {
    shape(ctx, "M12 24C4 12 -6 14 -4 24 -5 33 4 34 12 26 20 34 29 33 28 24 30 14 20 12 12 24Z", "#d8394b");
    blob(ctx, 12, 25, 3.4, 4, "#a92536");
  } else if (wear === "party") {
    shape(ctx, "M-9 26 2 -4 13 26C6 23 -3 23 -9 26Z", "#f2c14e");
    line(ctx, "M-5 17 8 13M-2 8 5 6M-8 24 12 21", "#d5485a", 2.2);
    blob(ctx, 2, -5, 3.4, 3.4, "#5b8fd0");
  } else if (wear === "crown") {
    shape(ctx, "M-15 27-18 9-8 17 0 5 8 17 18 9 15 27C5 23 -5 23 -15 27Z", "#ecc55a");
    for (const [x, y] of [[-18, 8], [0, 4], [18, 8]]) blob(ctx, x, y, 2, 2, "#fff0b8");
  } else {
    ctx.save();
    ctx.translate(look * 5, 0);
    shape(ctx, "M-14 47.6H-1.8C-1.4 55 -3.6 58 -7.8 58 -12.4 58 -14.4 54.6 -14 47.6ZM14 47.6H1.8C1.4 55 3.6 58 7.8 58 12.4 58 14.4 54.6 14 47.6Z", "#17181d");
    line(ctx, "M-14 48H14M-14 49L-18 48.4M14 49L18 48.4", "#17181d", 1.6);
    line(ctx, "M-11.6 50L-8.6 55M4 50L7 55", "rgba(255,255,255,.35)", 1.4);
    ctx.restore();
  }
}

function body(ctx: Ctx, v: Visitor) {
  const child = v.age === "child";
  const wide = child ? 0.84 : (v.jaw ?? 1) > 1.08 ? 1.13 : 1;
  ctx.save();
  ctx.scale(wide, 1);
  shape(ctx, "M-7 64L-7.6 82C-14 86 -22 87 -26 92L26 92C22 87 14 86 7.6 82L7 64Z", v.skin);
  shape(ctx, "M-7 69C-3 76.5 3 76.5 7 69L7.4 79C3 83 -3 83 -7.4 79Z", v.shade);
  const cloth = ctx.createLinearGradient(-32, 80, 36, 132);
  cloth.addColorStop(0, mix(v.cloth, "#ffffff", 0.12));
  cloth.addColorStop(0.5, v.cloth);
  cloth.addColorStop(1, v.fold);
  const torso = "M-9 82C-16 86 -27 86 -31 95 -34 106 -33 124 -33 200L33 200C33 124 34 106 31 95 27 86 16 86 9 82 6 88 -6 88 -9 82Z";
  if (v.top === "strap") {
    shape(ctx, "M-30 92C-24 86 -14 86 -8 83L8 83C14 86 24 86 30 92L30 200 -30 200Z", v.skin);
    line(ctx, "M-15 88C-9 90.6 -4 91 -1.6 92.4M15 88C9 90.6 4 91 1.6 92.4", v.shade, 0.9);
    shape(ctx, "M-23 100Q0 108 23 100L25 200 -25 200Z", cloth);
    line(ctx, "M-14 103L-12 85M14 103L12 85", v.cloth, 1.7);
  } else shape(ctx, torso, cloth);
  ctx.save();
  ctx.clip(new Path2D(torso));
  if (v.top === "stripes") for (let y = 93; y < 200; y += 6.4) line(ctx, `M-36 ${y}C-12 ${y + 3} 12 ${y + 3} 36 ${y}`, v.accent!, 2.2);
  if (v.top === "dungarees") {
    shape(ctx, "M-15 106H15L19 200H-19ZM-15 108L-17 84H-12L-9.6 108ZM15 108L17 84H12L9.6 108Z", v.accent!);
    line(ctx, "M-14 107.6H14M-7 116H7V126H-7Z", mix(v.accent!, "#ffffff", 0.35), 0.7);
    blob(ctx, -12, 108, 1.5, 1.5, "#e8d28e");
    blob(ctx, 12, 108, 1.5, 1.5, "#e8d28e");
  }
  // Creases.
  ctx.globalAlpha = 0.55;
  if (v.top !== "strap") line(ctx, "M-24 98C-22 108 -23 120 -20 134M24 98C22 108 23 120 20 134M-12 112C-6 116 2 117 8 114", v.fold, 1.1);
  ctx.globalAlpha = 1;
  ctx.restore();
  if (v.top === "knit" || v.top === "tee" || v.top === "stripes" || v.top === "dungarees") line(ctx, "M-9.4 82.4C-6 90 6 90 9.4 82.4", v.fold, v.top === "knit" ? 2.4 : 1.4);
  if (v.top === "turtle") {
    shape(ctx, "M-9.6 74C-5 78 5 78 9.6 74L10.4 88C4 92 -4 92 -10.4 88Z", v.cloth);
    line(ctx, "M-9.8 79C-4 83 4 83 9.8 79", v.fold, 1.2);
  }
  if (v.top === "hoodie") {
    shape(ctx, "M-10 78C-20 82 -22 90 -14 95 -6 98 6 98 14 95 22 90 20 82 10 78 8 88 -8 88 -10 78Z", v.cloth);
    line(ctx, "M-10 79C-8 89 8 89 10 79M-17 92C-8 98.6 8 98.6 17 92", v.fold, 1.4);
    line(ctx, "M-5 94L-5.6 108M5 94L5.4 106", "#f7f4ee", 1.2);
  }
  if (v.top === "shirt" || v.top === "blazer") {
    if (v.top === "blazer") shape(ctx, "M-9 82L0 116 9 82C5 88 -5 88 -9 82Z", v.style === "scarf" ? v.accent! : "#fbfaf7");
    const collar = v.top === "blazer" ? v.cloth : mix(v.cloth, "#ffffff", 0.35);
    shape(ctx, v.top === "blazer" ? "M-9.4 81L-20 88 -14 98 -17 101 0 120 -3 108ZM9.4 81L20 88 14 98 17 101 0 120 3 108Z" : "M-9.4 80L-15 90 -5 96 0 88.6 5 96 15 90 9.4 80 0 88Z", collar);
    line(ctx, v.top === "blazer" ? "M-9.4 81L-20 88 -14 98 -17 101 0 120 17 101 14 98 20 88 9.4 81" : "M-9.4 80L-15 90 -5 96 0 88.6 5 96 15 90 9.4 80M0 90V200", v.fold, 1);
    if (v.top === "shirt") for (const y of [100, 111, 122]) blob(ctx, 0, y, 0.9, 0.9, v.fold);
  }
  if (v.top === "sailor") {
    shape(ctx, "M-9 81L-19 86 -20 101 0 98 20 101 19 86 9 81 0 96Z", "#22305f");
    line(ctx, "M-17.4 87 -18.2 98.6 0 95.8 18.2 98.6 17.4 87", "#ffffff", 0.9);
    shape(ctx, "M0 97L-8 104 -5 108 0 101 5 108 8 104Z", "#c22d3d");
  }
  ctx.restore();
}

function arm(ctx: Ctx, v: Visitor, side: number, [ex, ey, hx, hy, gesture, turn]: NonNullable<Pose["left"]>) {
  const bare = v.top === "strap";
  const short = v.top === "tee";
  const sx = side * (v.age === "child" ? 20 : 24);
  const path = `M${sx} 93Q${ex * 1.06} ${ey} ${ex + (hx - ex) * 0.2} ${ey + (hy - ey) * 0.2}L${hx} ${hy}`;
  const skin = bare || short;
  line(ctx, path, skin ? v.shade : v.fold, skin ? 9.6 : 13.4);
  line(ctx, path, skin ? v.skin : v.cloth, skin ? 8 : 11.4);
  if (short) {
    const sleeve = `M${sx} 93L${sx + (ex - sx) * 0.62} ${93 + (ey - 93) * 0.62}`;
    line(ctx, sleeve, v.fold, 14.6);
    line(ctx, sleeve, v.cloth, 13);
  }
  if (v.top === "stripes") {
    ctx.save();
    ctx.setLineDash([1.8, 4.6]);
    ctx.lineCap = "butt";
    ctx.strokeStyle = v.accent!;
    ctx.lineWidth = 11.4;
    ctx.stroke(new Path2D(`M${ex + (hx - ex) * 0.2} ${ey + (hy - ey) * 0.2}L${hx} ${hy}`));
    ctx.restore();
  }
  hand(ctx, v, hx, hy, turn, gesture);
}

function hand(ctx: Ctx, v: Visitor, x: number, y: number, turn: number, gesture: Gesture) {
  ctx.save();
  ctx.translate(x, y - 3);
  ctx.rotate(turn);
  const finger = (x0: number, y0: number, x1: number, y1: number, width = 2.8) => {
    line(ctx, `M${x0} ${y0}L${x1} ${y1}`, v.shade, width + 0.8);
    line(ctx, `M${x0} ${y0}L${x1} ${y1}`, v.skin, width);
  };
  if (gesture === "peace") {
    finger(-1.6, -3, -4.8, -13.5);
    finger(1.6, -3, 4, -13.8);
  } else if (gesture === "open") {
    [-4.4, -1.5, 1.5, 4.2].forEach((dx, i) => finger(dx * 0.8, -3, dx * 1.35, -11.4 + Math.abs(i - 1.5) * 1.1, 2.6));
    finger(4, 1, 8, -4, 2.6);
  } else if (gesture === "point") finger(-0.6, -3, -0.8, -13, 2.8);
  else if (gesture === "finger-heart") {
    finger(-1, -2, 2.4, -9.6, 3);
    finger(3, -1, -0.8, -8.6, 3);
  } else if (gesture === "soft") [-3.4, -1.1, 1.2, 3.4].forEach((dx) => finger(dx, -2, dx * 0.85, -8.4, 2.5));
  blob(ctx, 0, 0, 5.3, 5.8, v.shade);
  blob(ctx, 0, -0.2, 4.8, 5.4, v.skin);
  if (gesture !== "open" && gesture !== "soft") line(ctx, "M-2.8 -1.2L3 -.8M-2.6 1.2L2.8 1.6", v.shade, 0.7);
  ctx.restore();
}

function holding(ctx: Ctx, prop: Prop) {
  if (prop === "flowers") {
    line(ctx, "M0 112L-10 90M0 112L0 86M0 112L10 90", "#5d7f52", 1.6);
    for (const [x, y, colour] of [[-12, 88, "#f2a0b2"], [-4, 82, "#fff3e6"], [5, 83, "#ee7f96"], [13, 89, "#f8d27a"], [0, 91, "#e9657f"]] as const) {
      for (let i = 0; i < 5; i++) blob(ctx, x + Math.cos(i * 1.257) * 3, y + Math.sin(i * 1.257) * 3, 2.7, 2.7, colour);
      blob(ctx, x, y, 1.8, 1.8, "#f6c04f");
    }
    shape(ctx, "M-12 96L12 96 4 122 -4 122Z", "#efe4d0");
    line(ctx, "M-6 97L-1.6 120M6 97L1.6 120", "#cbbb9e", 0.8);
  } else if (prop === "cup") {
    shape(ctx, "M-7 88H7L5.4 112H-5.4Z", "#fdfaf4");
    shape(ctx, "M-6.5 95H6.5L5.8 105H-5.8Z", "#b98a5c");
    shape(ctx, "M-8 85.4H8V89H-8Z", "#3a3029");
    line(ctx, "M2 85L5 75", "#d9455a", 1.8);
  } else if (prop === "bear") {
    for (const side of [-1, 1]) blob(ctx, side * 8, 86, 4.4, 4.4, "#9d6b46");
    blob(ctx, 0, 113, 13, 13, "#a9764e");
    blob(ctx, 0, 94, 11.6, 10.4, "#b98560");
    blob(ctx, 0, 98, 5, 4, "#f0dcc5");
    for (const side of [-1, 1]) blob(ctx, side * 4.4, 92.6, 1.2, 1.4, "#2b1c14");
    blob(ctx, 0, 96.4, 1.6, 1.1, "#2b1c14");
  } else if (prop === "phone") {
    shape(ctx, "M-6.4 84H6.4Q8 84 8 85.6V109H-8V85.6Q-8 84 -6.4 84Z", "#25272e");
    blob(ctx, -4, 88, 1.9, 1.9, "#5a6070");
    blob(ctx, -4, 93, 1.9, 1.9, "#5a6070");
  } else if (prop === "camera") {
    shape(ctx, "M-13 90H-6L-4 86H5L7 90H13V108H-13Z", "#2a2c33");
    shape(ctx, "M-13 95H13V101H-13Z", "#8a6a4d");
    blob(ctx, 0, 99, 6.6, 6.6, "#d7dbe0");
    blob(ctx, 0, 99, 4.8, 4.8, "#14161b");
    blob(ctx, -1.6, 97.4, 1.3, 1.3, "#9fc0e6");
  } else if (prop === "fan") {
    line(ctx, "M0 116V100", "#c9a06a", 2.6);
    blob(ctx, 0, 90, 13, 12, "#f6efe1");
    line(ctx, "M-10 90C-4 84 4 96 10 88", "#4a78b0", 3);
    line(ctx, "M-9 86C-4 81 4 90 9 84", "#cf3c48", 3);
  } else {
    line(ctx, "M10 104C16 80 26 50 30 34", "#e9edf2", 0.8);
    shape(ctx, "M31 32C14 22 14 2 22 -4 28 -7 32 -2 32.6 2 34 -3 40 -6 45 -1 52 8 46 24 31 32Z", "#e2485a");
    line(ctx, "M20 4C20 0 23 -2 25 -1", "#ffc4ca", 1.8);
  }
}

/** One visitor on their own see-through layer, lit from the upper left like the booth. */
function drawVisitor(ctx: Ctx, v: Visitor, pose: Pose, party: Party, lead: boolean, spot: number) {
  const head = (paint: () => void) => {
    ctx.save();
    ctx.translate(0, 76);
    ctx.rotate(pose.tilt ?? 0);
    ctx.scale((v.wide ?? 1) * (v.age === "child" ? 1.02 : 0.93), v.age === "child" ? 0.98 : 0.95);
    ctx.translate(0, -76);
    paint();
    ctx.restore();
  };
  const holds = lead && party.prop && pose === POSES.hold;
  head(() => {
    if (party.wear === "bunny") wearing(ctx, "bunny", 0);
    hairBack(ctx, v);
  });
  body(ctx, v);
  head(() => {
    face(ctx, v, pose);
    hairFront(ctx, v);
    hat(ctx, v);
    if (party.wear && party.wear !== "bunny" && (!v.extra?.some((it) => ["cap", "beret", "beanie"].includes(it)) || party.wear === "shades")) wearing(ctx, party.wear, pose.look ?? 0);
  });
  if (holds) holding(ctx, party.prop!);
  if (lead && party.prop === "balloon") holding(ctx, "balloon");
  // In a group, an arm on the side of a friend stays down unless it is close to its owner.
  const free = (side: number, [ex, , hx]: NonNullable<Pose["left"]>) => party.who.length === 1 || spot * side > 0 || (Math.abs(ex) < 35 && Math.abs(hx) < 18);
  if (pose.left && free(-1, pose.left)) arm(ctx, v, -1, pose.left);
  if (pose.right && free(1, pose.right)) arm(ctx, v, 1, pose.right);
}

/** Where everybody stands, back row first: across, up, size. In heads, not pixels. */
const PLACES: Record<number, [x: number, y: number, size: number][]> = {
  1: [[0, 0, 1]],
  2: [[-20, 2, 0.9], [20, 7, 0.9]],
  3: [[0, -17, 0.78], [-27, 14, 0.8], [27, 16, 0.8]],
  4: [[-16, -20, 0.68], [17, -17, 0.68], [-31, 17, 0.72], [31, 20, 0.72]],
};

/** One sample photo: a booth backdrop with a drawn party in front. `cut` is which of their poses it shows. */
export function samplePhoto(cell: Pick<Rect, "w" | "h">, scale: number, booth: BoothId, variant: number, cut: number) {
  const party = PARTIES[variant % PARTIES.length];
  const canvas = makeCanvas(cell.w * scale, cell.h * scale);
  const { width: w, height: h } = canvas;
  const ctx = context(canvas);
  if (booth === "own") plainRoom(ctx, w, h);
  else paintWall(ctx, w, h, booth);
  const tall = h > w;
  const s = (tall ? h / 128 : h / 104) * (party.near ?? 1);
  const layer = makeCanvas(w, h);
  const lctx = context(layer);
  const places = PLACES[party.who.length];
  // Children stand in front, so they come last.
  const order = [...party.who].sort((a, b) => Number(VISITORS[a].age === "child") - Number(VISITORS[b].age === "child"));
  order.forEach((id, i) => {
    const v = VISITORS[id];
    const [px, py, size] = places[i];
    const pose: Pose = POSES[party.poses[(cut + i * (party.who.length > 1 ? 1 : 0)) % party.poses.length]];
    const small = v.age === "child" ? 0.84 : 1;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = "source-over";
    lctx.clearRect(0, 0, w, h);
    // Nobody stands on the same spot twice.
    const sway = Math.sin(cut * 2.3 + variant + i) * 3;
    lctx.translate(w / 2 + (px + sway) * s, (tall ? h * 0.08 : h * 0.02) + py * s + (1 - size * small) * 62 * s);
    lctx.scale(s * size * small, s * size * small);
    drawVisitor(lctx, v, pose, party, i === order.length - 1, px);
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = "source-atop";
    const light = lctx.createLinearGradient(w * 0.2, 0, w * 0.85, h);
    light.addColorStop(0, "rgba(255,252,246,.16)");
    light.addColorStop(0.45, "rgba(255,252,246,0)");
    light.addColorStop(1, booth === "red" ? "rgba(70,0,8,.42)" : booth === "elevator" ? "rgba(12,16,24,.42)" : "rgba(16,24,58,.3)");
    lctx.fillStyle = light;
    lctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.shadowColor = booth === "sky" || booth === "own" ? "rgba(20,38,80,.34)" : "rgba(4,4,14,.55)";
    ctx.shadowBlur = 0.075 * h;
    ctx.shadowOffsetX = 0.028 * h;
    ctx.shadowOffsetY = 0.02 * h;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  });
  layer.width = layer.height = 0;
  return canvas;
}
