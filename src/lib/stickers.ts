import { isStrip, type Layout } from "./layouts";
import { PLACES } from "./shots";
import { HEART, makeSticker, MARGIN, type Art, type Piece, type Sprite } from "./stickerArt";

export interface StickerDef {
  id: string;
  name: string;
  /** Size on a card print, in print pixels. */
  size: number;
  art: Art;
  /** Height as a share of the width, where the art is not square. */
  tall?: number;
  /** Worn by the visitor, so it has no white border. */
  worn?: boolean;
}

const star = (points: number, inner: number) =>
  `M${Array.from({ length: points * 2 }, (_, i) => {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const r = i % 2 ? inner : 48;
    return `${(50 + Math.cos(a) * r).toFixed(1)} ${(52 + Math.sin(a) * r).toFixed(1)}`;
  }).join("L")}Z`;

const ink = "#422433";
const cream = "#fff6e5";
const pink = "#ff91ad";
const gold = "#ffcd52";
const mint = "#87ce91";
const berry = "#e33b59";
const oval = (x: number, y: number, r: number, h = r) =>
  `M${x-r} ${y}a${r} ${h} 0 1 0 ${2*r} 0a${r} ${h} 0 1 0 ${-2*r} 0Z`;
const puff = (fill: string, d: string, rise = 16): Piece => ({ d, fill, rise, finish: "gloss" });
const pen = (d: string, line = 4, fill = ink): Piece => ({ d, line, fill, finish: "ink" });
const eyes = (x: number, y: number, apart = 15, r = 4) =>
  puff(ink, oval(x-apart,y,r,r+1) + oval(x+apart,y,r,r+1), r);
const cheeks = (y: number) => ({ d: oval(25,y,7,4) + oval(75,y,7,4), fill: pink, finish: "ink" } as const);
const miniHeart = puff(berry, "M50 33C46 29 35 23 37 15Q41 5 50 14Q59 5 63 15C65 23 54 29 50 33", 6);
const laugh = "M12 32H41L37 67M13 48H38M59 32H88L84 67M60 48H85";

export const STICKER_GROUPS: { name: string; items: StickerDef[] }[] = [
  { name: "Little friends", items: [
    { id: "pup", name: "Floppy puppy", size: 225, art: { kind: "pieces", pieces: [
      puff(cream, oval(50,55,39,36)),
      puff("#b57450", "M32 22C5 8 -7 71 12 71Q24 71 32 22M68 22C95 8 107 71 88 71Q76 71 68 22", 10),
      eyes(50,51), cheeks(62), puff(berry, oval(50,73,7,9), 6),
      pen("M40 68Q45 73 50 66Q55 73 60 68M50 66V61", 3), puff(ink, oval(50,60,6,4), 4),
    ] } },
    { id: "frog", name: "Winking frog", size: 215, art: { kind: "pieces", pieces: [
      puff(mint, "M10 45C1 11 35 5 43 26H57C65 5 99 11 90 45C113 103 -13 103 10 45Z"),
      puff(ink, oval(26,35,5,6), 5), pen("M68 39L79 34L69 29M34 56Q50 74 66 56"), cheeks(52),
    ] } },
    { id: "chick", name: "Surprised chick", size: 210, art: { kind: "pieces", pieces: [
      puff(gold, "M43 22C21 -1 51 -2 51 16C65 -5 74 14 58 22C105 32 111 94 50 94S-5 32 43 22"),
      eyes(50,52,17), cheeks(65), puff("#f07b25", oval(50,65,10,12), 9), puff(ink, oval(50,65,5,7), 4),
    ] } },
    { id: "penguins", name: "Penguin pals", size: 295, art: { kind: "pieces", pieces: [
      miniHeart, puff("#384665", oval(27,61,24,29) + oval(74,61,23,29)),
      puff(cream, oval(29,65,19,21) + oval(72,65,18,21), 10),
      eyes(30,58,9,2.8), pen("M59 59Q63 52 67 59M76 59Q80 52 84 59", 3),
      puff("#ff952e", oval(31,67,6,4) + oval(71,67,6,4), 4),
    ] } },
    { id: "kittens", name: "Napping kittens", size: 290, tall: 0.72, art: { kind: "pieces", pieces: [
      puff("#eea662", "M4 53L9 21L26 34L46 25L53 55C56 91 -4 86 4 53"),
      puff("#adbce2", "M45 62L48 31L67 39L87 24L96 54C105 86 41 94 45 62"),
      pen("M11 53q5 7 10 0M31 53q5 7 10 0M56 58q5 7 10 0M77 58q5 7 10 0M25 62h3M70 67h3", 3.6),
    ] } },
  ] },
  { name: "Treats & blooms", items: [
    { id: "flan", name: "Cherry pudding", size: 215, art: { kind: "pieces", pieces: [
      puff("#ffda77","M21 34H79L91 78C94 100 6 100 9 78Z"),
      puff("#ad5737","M17 48L21 33C21 20 79 20 79 33L83 49Q76 43 70 49T54 48T37 48T17 48", 9),
      puff(berry,oval(50,20,13),13), eyes(50,65), pen("M44 71Q50 80 56 71",3),
    ] } },
    { id: "melon-bar", name: "Melon ice pop", size: 215, art: { kind: "pieces", pieces: [
      puff("#dca364","M43 64H57V88A7 7 0 0 1 43 88Z",7),
      puff("#9de3be","M19 61V34A31 29 0 0 1 81 34V61Q81 73 70 73H30Q19 73 19 61"),
      pen("M33 39L41 44L33 49M67 39L59 44L67 49"), puff(ink,oval(50,55,5,6),4),
    ] } },
    { id: "strawberry", name: "Strawberry", size: 200, art: { kind: "pieces", pieces: [
      puff(berry,"M50 95C19 95 -26 7 50 22C126 7 81 95 50 95",25),
      puff("#60a763","M50 28Q30 41 17 32L34 21L24 8L44 15L51 3L58 15L78 8L67 21L83 32Q68 41 50 28",7),
      pen("M29 46v3M50 46v3M71 46v3M39 61v3M61 61v3M50 76v2",4,cream),
    ] } },
    { id: "daisy", name: "Happy daisy", size: 210, art: { kind: "pieces", pieces: [
      puff(pink,"M34 25C33 -3 67 -3 66 25C91 9 106 42 80 50C106 58 91 91 66 75C67 103 33 103 34 75C9 91 -6 58 20 50C-6 42 9 9 34 25"),
      puff(gold,oval(50,50,21),20), eyes(50,47,9,3), pen("M44 55Q50 64 56 55",3),
    ] } },
    { id: "tulip", name: "Tulip", size: 210, art: { kind: "pieces", pieces: [
      pen("M50 50V91",7,"#549968"), puff(mint,"M50 93Q12 93 10 58Q41 59 50 93Q57 59 90 58Q87 93 50 93",10),
      puff(berry,"M33 30Q50 -18 67 30V50H33Z"), puff(pink,"M18 12Q44 16 50 34Q56 16 82 12C94 87 6 87 18 12"),
    ] } },
  ] },
  { name: "Ribbons & charms", items: [
  { id: "bow", name: "Pink ribbon", size: 230, art: { kind: "bow", satin: "#f2a9ba" } },
  { id: "bow-black", name: "Black ribbon", size: 230, art: { kind: "bow", satin: "#26272f" } },
  { id: "heart", name: "Red heart", size: 170, art: { kind: "pieces", pieces: [{ d: HEART, fill: "#dd2338", finish: "gloss", rise: 22 }] } },
  { id: "heart-line", name: "Silver heart", size: 170, art: { kind: "pieces", pieces: [{ d: "M50 86C38 76 11 59 11 34 11 20 20 12 31 12 40 12 47 18 50 27 53 18 60 12 69 12 80 12 89 20 89 34 89 59 62 76 50 86Z", fill: "#e3e7ee", line: 9, finish: "foil", rise: 4.5 }] } },
  { id: "star", name: "Silver star", size: 170, art: { kind: "pieces", pieces: [{ d: star(5, 21), fill: "#e6e9ef", finish: "foil", rise: 30 }] } },
  { id: "star-blue", name: "Blue star", size: 170, art: { kind: "pieces", pieces: [{ d: "M50 8C54 8 57 12 60 19 63 27 65 31 73 32 82 33 92 33 94 38 96 43 90 48 83 54 76 60 74 63 77 71 79 80 82 89 78 92 73 95 67 90 60 86 53 82 47 82 40 86 33 90 27 95 22 92 18 89 21 80 23 71 26 63 24 60 17 54 10 48 4 43 6 38 8 33 18 33 27 32 35 31 37 27 40 19 43 12 46 8 50 8Z", fill: "#8fb6e6", finish: "gloss", rise: 17 }] } },
  { id: "sparkle", name: "Gold sparkle", size: 170, art: { kind: "pieces", pieces: [
    { d: "M43 10C46 40 52 47 82 53 52 59 46 66 43 97 40 66 34 59 4 53 34 47 40 40 43 10Z", fill: "#f1c866", finish: "foil", rise: 20 },
    { d: "M81 4C83 18 85 21 98 23 85 25 83 28 81 42 79 28 77 25 64 23 77 21 79 18 81 4Z", fill: "#f1c866", finish: "foil", rise: 10 } ] } },
  { id: "cherry", name: "Cherries", size: 190, art: { kind: "pieces", pieces: [
    { d: "M29 60C34 40 48 22 66 12M71 56C70 40 68 26 66 12", fill: "#5c8a4c", line: 4 },
    { d: "M66 12C78 3 93 7 98 17 87 27 72 25 66 12Z", fill: "#6fa861", rise: 5 },
    { d: "M9 74A20 20 0 1 0 49 74 20 20 0 1 0 9 74Z", fill: "#cd1f34", finish: "gloss", rise: 19 },
    { d: "M51 71A20 20 0 1 0 91 71 20 20 0 1 0 51 71Z", fill: "#c0182d", finish: "gloss", rise: 19 } ] } },
  ] },
  { name: "Dress up", items: [
  { id: "bunny-ears", name: "Bunny ears", size: 360, worn: true, art: { kind: "pieces", pieces: [
    { d: "M36 92C18 62 14 26 27 10 40 4 50 40 47 90Z", fill: "#fbf8f5", rise: 9 },
    { d: "M64 92C82 62 86 26 73 10 60 4 50 40 53 90Z", fill: "#fbf8f5", rise: 9 },
    { d: "M37 80C27 58 24 32 29 20 37 24 42 54 42 80Z", fill: "#f3b7c4", rise: 5 }, { d: "M63 80C73 58 76 32 71 20 63 24 58 54 58 80Z", fill: "#f3b7c4", rise: 5 } ] } },
  { id: "cat-ears", name: "Cat ears", size: 400, worn: true, art: { kind: "pieces", pieces: [
    { d: "M6 82C20 58 80 58 94 82", fill: "#26272f", line: 4 },
    { d: "M9 76C8 60 9 42 14 31 25 36 37 46 44 57 31 60 18 67 9 76Z", fill: "#2a2b33", rise: 7 }, { d: "M91 76C92 60 91 42 86 31 75 36 63 46 56 57 69 60 82 67 91 76Z", fill: "#2a2b33", rise: 7 },
    { d: "M15 66C15 56 16 48 18 42 25 46 31 51 35 56 27 58 20 62 15 66Z", fill: "#eeaaba", rise: 4 }, { d: "M85 66C85 56 84 48 82 42 75 46 69 51 65 56 73 58 80 62 85 66Z", fill: "#eeaaba", rise: 4 } ] } },
  { id: "blush", name: "Blush", size: 330, worn: true, art: { kind: "blush" } },
  { id: "crown", name: "Tiny crown", size: 220, art: { kind: "pieces", pieces: [
    { d: "M13 80 6 35 30 53 50 21 70 53 94 35 87 80Z", fill: "#f0c661", finish: "foil", rise: 14 },
    { d: "M12 72H88V84H12Z", fill: "#e3b24a", finish: "foil", rise: 6 },
    { d: "M44 18A6 6 0 1 0 56 18 6 6 0 1 0 44 18ZM0 32A6 6 0 1 0 12 32 6 6 0 1 0 0 32ZM88 32A6 6 0 1 0 100 32 6 6 0 1 0 88 32Z", fill: "#fdfaf2", finish: "gloss", rise: 6 },
    { d: "M43 62A7 7 0 1 0 57 62 7 7 0 1 0 43 62Z", fill: "#d3263d", finish: "gloss", rise: 7 } ] } },
  ] },
  { name: "Booth favorites", items: [
  { id: "bear", name: "Bear", size: 210, art: { kind: "pieces", pieces: [
    { d: "M9 26A15 15 0 1 0 39 26 15 15 0 1 0 9 26ZM61 26A15 15 0 1 0 91 26 15 15 0 1 0 61 26Z", fill: "#a8734e", rise: 10 },
    { d: "M50 14C80 14 94 36 92 58 90 82 72 92 50 92 28 92 10 82 8 58 6 36 20 14 50 14Z", fill: "#bd8862", rise: 20 },
    { d: "M50 56C64 56 70 64 68 72 66 80 58 83 50 83 42 83 34 80 32 72 30 64 36 56 50 56Z", fill: "#f5e5d3", rise: 9 },
    { d: "M28 50A4 4.6 0 1 0 36 50 4 4.6 0 1 0 28 50ZM64 50A4 4.6 0 1 0 72 50 4 4.6 0 1 0 64 50ZM45 62C48 60 52 60 55 62 55 66 52 68 50 68 48 68 45 66 45 62Z", fill: "#33211a", finish: "gloss", rise: 4 },
    { d: "M50 68V73M50 73C48 76 44 76 42 74M50 73C52 76 56 76 58 74", fill: "#33211a", line: 1.8, finish: "ink" } ] } },
  { id: "bunny", name: "Bunny", size: 220, art: { kind: "pieces", pieces: [
    { d: "M36 40C22 22 22 4 32 3 43 3 47 20 46 38ZM64 40C78 22 78 4 68 3 57 3 53 20 54 38Z", fill: "#fbf6f3", rise: 8 },
    { d: "M36 28C31 18 31 10 34 9 38 11 41 20 41 30ZM64 28C69 18 69 10 66 9 62 11 59 20 59 30Z", fill: "#f3b3c2", rise: 3 },
    { d: "M50 32C76 32 88 48 86 66 84 86 68 94 50 94 32 94 16 86 14 66 12 48 24 32 50 32Z", fill: "#fbf6f3", rise: 20 },
    { d: "M31 62A3.6 4.4 0 1 0 38.2 62 3.6 4.4 0 1 0 31 62ZM61.8 62A3.6 4.4 0 1 0 69 62 3.6 4.4 0 1 0 61.8 62Z", fill: "#33292d", finish: "gloss", rise: 4 },
    { d: "M20 72A6 3.6 0 1 0 32 72 6 3.6 0 1 0 20 72ZM68 72A6 3.6 0 1 0 80 72 6 3.6 0 1 0 68 72Z", fill: "#f8c0cc", finish: "ink" },
    { d: "M50 70V74M50 74C48 78 44 78 42 76M50 74C52 78 56 78 58 76", fill: "#33292d", line: 2, finish: "ink" } ] } },
  { id: "cloud", name: "Cloud", size: 220, art: { kind: "pieces", pieces: [{ d: "M24 78C6 78 2 56 18 50 16 32 38 24 48 36 58 18 86 26 82 46 100 48 100 76 80 78Z", fill: "#dfeaf7", finish: "gloss", rise: 19 }] } },
  { id: "cat", name: "The shop cat", size: 230, art: { kind: "picture", src: "/stickers/cat.png" } },
  { id: "cat-asleep", name: "The shop cat, asleep", size: 240, art: { kind: "picture", src: "/stickers/cat-asleep.png" } },
  ] },
  { name: "Say it in Korean", items: [
    { id: "laugh", name: "ㅋㅋ (LOL)", size: 250, tall: 0.55, art: { kind: "pieces", pieces: [
      { d: laugh, line: 11, fill: "#5689da", finish: "gloss", rise: 5 },
    ] } },
    { id: "giggle", name: "ㅎㅎ (hehe)", size: 250, tall: 0.68, art: { kind: "pieces", pieces: [
      { d: "M21 22H31M9 37H43M69 22H79M57 37H91" + oval(26,62,14) + oval(74,62,14), line: 9, fill: "#ef688c", finish: "gloss", rise: 4 },
    ] } },
    { id: "yay", name: "짱! (awesome!)", size: 260, art: { kind: "pieces", pieces: [
      pen("M7 17H48M18 17Q18 39 6 48M17 32L27 45M39 17Q39 39 29 48M38 32L49 45M61 11V54M61 31H72" + oval(37,76,20,13),8,"#7544a3"),
      puff(berry,"M80 19Q89 10 96 19L91 59H83Z" + oval(86,76,7),7),
    ] } },
  { id: "click", name: "찰칵! (click!)", size: 290, tall: 0.6, art: { kind: "click" } },
  { id: "best-friends", name: "베프 (best friends)", size: 250, tall: 0.62, art: { kind: "friends" } },
  { id: "love", name: "사랑해 (love you)", size: 290, tall: 0.55, art: { kind: "love" } },
  { id: "today", name: "오늘의 우리 (us, today)", size: 240, art: { kind: "today" } },
  ] },
];

export const STICKERS = STICKER_GROUPS.flatMap((group) => group.items);

export const stickerById = (id: string) => STICKERS.find((sticker) => sticker.id === id)!;

export interface PlacedSticker {
  key: number;
  id: string;
  /** Centre, in print pixels. */
  x: number;
  y: number;
  size: number;
  /** Radians. */
  turn: number;
}

/** Width and height of the art for a given size. */
export function stickerBox(sticker: PlacedSticker) {
  return { w: sticker.size, h: sticker.size * (stickerById(sticker.id).tall ?? 1) };
}

/** Stickers are smaller on a strip, which is half as wide as a card. */
export const stickerScale = (layout: Layout) => (isStrip(layout) ? 0.7 : 1);

/** Moves stickers along when the visitor changes to another frame, so all of them stay on the paper. */
export function refit(stickers: PlacedSticker[], from: Layout, to: Layout): PlacedSticker[] {
  const grow = stickerScale(to) / stickerScale(from);
  return stickers.map((sticker) => ({
    ...sticker,
    x: (sticker.x / from.width) * to.width,
    y: (sticker.y / from.height) * to.height,
    size: sticker.size * grow,
  }));
}

/**
 * Finds a spot for a new sticker, away from faces, the lettering and the other
 * stickers. `people` says where the visitor is in each photo. Without that, the
 * middle of the photo counts as the visitor.
 */
export function freeSpot(layout: Layout, id: string, size: number, placed: PlacedSticker[], people: (number[] | undefined)[]) {
  const costs = layout.cells.map((_, i) => costOfCovering(people[i]));
  const first = layout.cells[0];
  const last = layout.cells[layout.cells.length - 1];
  const cost = (x: number, y: number) => {
    if (x < 0 || y < 0 || x > layout.width || y > layout.height) return 40;
    // The border around the photos carries the name, the caption, the date and the code.
    if (y < first.y || y > last.y + last.h || x < first.x || x > last.x + last.w) return 5;
    const at = layout.cells.findIndex((cell) => x >= cell.x && y >= cell.y && x < cell.x + cell.w && y < cell.y + cell.h);
    if (at < 0) return 0;
    const cell = layout.cells[at];
    return costs[at][Math.floor(((y - cell.y) / cell.h) * PLACES) * PLACES + Math.floor(((x - cell.x) / cell.w) * PLACES)];
  };
  const box = stickerBox({ key: 0, id, x: 0, y: 0, size, turn: 0 });
  let best = { x: layout.width / 2, y: layout.height / 2 };
  let least = Infinity;
  for (let y = box.h / 2; y <= layout.height - box.h / 2; y += 20) {
    for (let x = box.w / 2; x <= layout.width - box.w / 2; x += 20) {
      let sum = 0;
      for (let i = 0; i < 25; i++) sum += cost(x + ((i % 5) / 4 - 0.5) * box.w * 0.9, y + (Math.floor(i / 5) / 4 - 0.5) * box.h * 0.9);
      for (const other of placed) {
        const near = stickerBox(other);
        const lapX = (box.w + near.w) / 2 - Math.abs(x - other.x);
        const lapY = (box.h + near.h) / 2 - Math.abs(y - other.y);
        if (lapX > 0 && lapY > 0) sum += 15 + (60 * lapX * lapY) / (box.w * box.h);
      }
      // Among equals, the one nearest to the middle of the print.
      sum += Math.hypot(x / layout.width - 0.5, y / layout.height - 0.45) * 2;
      if (sum < least) {
        least = sum;
        best = { x, y };
      }
    }
  }
  return best;
}

/** How bad it is to cover each square of a photo: worst for heads, less for clothes, free for the backdrop. */
function costOfCovering(person: number[] | undefined) {
  const costs = new Array<number>(PLACES * PLACES).fill(0);
  for (let col = 0; col < PLACES; col++) {
    let top = -1;
    for (let row = 0; row < PLACES; row++) {
      const across = (col + 0.5) / PLACES - 0.5;
      const down = (row + 0.5) / PLACES;
      const share = person ? person[row * PLACES + col] : Math.hypot(across / 0.3, (down - 0.42) / 0.36) < 1 || (down > 0.7 && Math.abs(across) < 0.4) ? 1 : 0;
      if (share < 0.15) continue;
      if (top < 0) top = row;
      costs[row * PLACES + col] = share * (row - top < PLACES * 0.45 ? 8 : 1.5);
    }
  }
  return costs;
}

const images = new Map<string, HTMLImageElement>();
export async function loadStickerImages() {
  await Promise.all(STICKERS.map(async ({ id, art }) => {
    if (art.kind !== "picture" || images.has(id)) return;
    const image = new Image();
    image.src = art.src;
    try {
      await image.decode();
      images.set(id, image);
    } catch {
      // The rest of the tray still works without the cat.
    }
  }));
}

const sprites = new Map<string, Sprite>();

/** The finished sticker at one of a few sizes, at least as large as it is shown. */
function spriteOf(def: StickerDef, pixels: number) {
  const size = [96, 192, 288, 384, 768].find((step) => step >= pixels * 0.9) ?? 1152;
  const key = `${def.id}-${size}`;
  let sprite = sprites.get(key);
  if (!sprite) {
    sprite = makeSticker(def.art, !!def.worn, size, images.get(def.id));
    if (def.art.kind === "picture" && !images.has(def.id)) return sprite;
    sprites.set(key, sprite);
    if (sprites.size > 60) sprites.delete(sprites.keys().next().value!);
  }
  return sprite;
}

/** Draws a sticker where it was stuck. The context is in print pixels. */
export function drawSticker(ctx: CanvasRenderingContext2D, sticker: PlacedSticker) {
  const { a, b } = ctx.getTransform();
  const whole = sticker.size * (1 + (MARGIN * 2) / 100);
  const { art, shadow } = spriteOf(stickerById(sticker.id), whole * Math.hypot(a, b));
  const lay = (picture: HTMLCanvasElement, dx: number, dy: number) => {
    ctx.save();
    ctx.translate(sticker.x + dx, sticker.y + dy);
    ctx.rotate(sticker.turn);
    ctx.drawImage(picture, -whole / 2, -whole / 2, whole, whole);
    ctx.restore();
  };
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (shadow) {
    ctx.globalAlpha = 0.42;
    lay(shadow, sticker.size * 0.007, sticker.size * 0.013);
    ctx.globalAlpha = 1;
  }
  lay(art, 0, 0);
  ctx.restore();
}
