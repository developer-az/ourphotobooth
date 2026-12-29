import type { BoothId } from "./booths";
import { measuredLight, type MeasuredRoom, type RoomLight, type Scene } from "./light";
import { context, makeCanvas } from "./random";
import elevator from "./rooms/elevator.json";
import navy from "./rooms/navy.json";
import red from "./rooms/red.json";
import sky from "./rooms/sky.json";
import type { Deep } from "./depth";

/**
 * The four booths are real rooms, path traced from the models in `scripts/rooms`.
 * Each has its pictures in `public/rooms/ID` and what was measured in it here.
 */
export type RoomId = Exclude<BoothId, "own">;

const MEASURED = { sky, navy, red, elevator };

/** Where the 360 degree view starts, in degrees to the right of the camera and up. `web.sh` makes the still for the same look. */
export const FIRST_LOOK: Record<RoomId, [yaw: number, pitch: number]> = {
  sky: [148, -4], navy: [165, -4], red: [176, -4], elevator: [160, -4],
};

export const roomFile = (id: RoomId, name: "still" | "wall" | "sphere" | "sphere-small" | "backdrop" | "depth") => `/rooms/${id}/${name}.webp`;

export async function loadPicture(url: string, signal?: AbortSignal) {
  const answer = await fetch(url, { signal });
  if (!answer.ok) throw new Error(`${url} did not load`);
  return createImageBitmap(await answer.blob());
}

const walls = new Map<RoomId, Promise<ImageBitmap>>();
const ready = new Map<RoomId, ImageBitmap>();

/** Fetches the small pictures behind sample prints. A picture that fails is tried again next time. */
export async function loadWalls(booths: BoothId[]) {
  await Promise.allSettled([...new Set(booths)].map((id) => {
    if (id === "own") return;
    if (!walls.has(id)) {
      const wall = loadPicture(roomFile(id, "wall"));
      walls.set(id, wall);
      wall.then((picture) => ready.set(id, picture), () => walls.delete(id));
    }
    return walls.get(id);
  }));
}

/** Share of the background that is shown. The rest is there for when it shifts. */
const KEEP = 0.92;

/** The part of a picture with these sides that fills a photo of this shape. */
function crop(width: number, height: number, ratio: number) {
  const own = width / height;
  const w = width * (ratio > own ? KEEP : (KEEP * ratio) / own);
  return { x: (width - w) / 2, y: (height - w / ratio) / 2, w, h: w / ratio };
}

/** The booth behind a sample print. Plain until `loadWalls` has fetched it. */
export function paintWall(ctx: CanvasRenderingContext2D, w: number, h: number, id: RoomId) {
  const picture = ready.get(id);
  if (!picture) {
    ctx.fillStyle = "#b1bcc9";
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const part = crop(picture.width, picture.height, w / h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(picture, part.x, part.y, part.w, part.h, 0, 0, w, h);
}

export interface Room {
  picture: ImageBitmap;
  depth: ImageBitmap;
  light: RoomLight;
  inverse: { near: number; far: number; still: number };
}

let last: { id: RoomId; room: Promise<Room> } | null = null;

/** The chosen booth's background and how far away everything in it is. Only the last one is kept. */
export function loadRoom(id: RoomId): Promise<Room> {
  if (last?.id === id) return last.room;
  const measured = MEASURED[id];
  const room = Promise.all([loadPicture(roomFile(id, "backdrop")), loadPicture(roomFile(id, "depth"))]).then(([picture, depth]) => ({
    picture, depth, inverse: measured.inverseDepth,
    light: measuredLight(measured as MeasuredRoom),
  }));
  last = { id, room };
  room.catch(() => {
    if (last?.room === room) last = null;
  });
  return room;
}

/** Vertical field of view of the booth's camera, as a focal length in picture heights. */
const FOCAL = 1 / (2 * Math.tan((26 * Math.PI) / 180));
/** Metres the booth's camera moves along with a visitor who goes from the middle to the picture's edge. */
const REACH = [0.12, 0.08];
/** Pixels between two places where the depth is looked up. */
const STEP = 4;

/** The room as the background of a photo of this size, ready to shift with the visitor. */
export function sceneOf({ picture, depth, light, inverse }: Room, width: number, height: number): Scene & { deep: Deep } {
  const part = crop(picture.width, picture.height, width / height);
  const scale = width / part.w;
  const most = Math.max(inverse.near - inverse.still, inverse.still - inverse.far);
  const unitX = REACH[0] * FOCAL * picture.height * scale;
  const unitY = REACH[1] * FOCAL * picture.height * scale;
  const padX = Math.ceil(unitX * most) + 2;
  const padY = Math.ceil(unitY * most) + 2;
  const pw = width + padX * 2;
  const ph = height + padY * 2;
  const read = (from: ImageBitmap, w: number, h: number) => {
    const k = from.width / picture.width;
    const canvas = makeCanvas(w, h);
    const ctx = context(canvas, { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(from, (part.x - padX / scale) * k, (part.y - padY / scale) * k, (pw / scale) * k, (ph / scale) * k, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    canvas.width = canvas.height = 0;
    return data;
  };
  const dw = Math.ceil(pw / STEP);
  const dh = Math.ceil(ph / STEP);
  const grey = read(depth, dw, dh);
  const pixels = read(picture, pw, ph);
  const near = new Float32Array(dw * dh).map((_, i) => inverse.far + (grey[i * 4] / 255) * (inverse.near - inverse.far) - inverse.still);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) data.set(pixels.subarray(((y + padY) * pw + padX) * 4, ((y + padY) * pw + padX + width) * 4), y * width * 4);
  return { data, width, height, light, deep: { pixels, pw, padX, padY, near, dw, dh, unitX, unitY, step: STEP, at: [0, 0] } };
}
