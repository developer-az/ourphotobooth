import { mirrored, type Picture } from "./cutout";
import { stand, type Reading, type Scene } from "./light";

/** Where the visitor's head is: -1 to 1 across the picture and down it. The middle is 0. */
export type Head = [x: number, y: number];

/** What a background needs to shift. Everything is in pixels of the photo. */
export interface Deep {
  /** The background with a spare edge around it. */
  pixels: Uint8ClampedArray;
  pw: number;
  padX: number;
  padY: number;
  /** How much nearer than the wall behind the visitor each place is, `step` pixels apart. */
  near: Float32Array;
  dw: number;
  dh: number;
  unitX: number;
  unitY: number;
  step: number;
  /** The head position `data` was last drawn for. */
  at: Head;
}

/**
 * Draws the room as seen from where the visitor stands, into the picture itself.
 * Near things move more than far ones. The live view, the photos and the frames
 * of the moving print all use this with the same head, so they show the same room.
 */
export function shiftRoom({ data, width: w, height: h, deep }: Picture & { deep: Deep }, head: Head) {
  if (deep.at[0] === head[0] && deep.at[1] === head[1]) return;
  deep.at = [head[0], head[1]];
  const { pixels, pw, padX, padY, near, dw, dh, step } = deep;
  const ux = head[0] * deep.unitX;
  const uy = head[1] * deep.unitY;
  const gw = Math.ceil(w / step) + 1;
  const gh = Math.ceil(h / step) + 1;
  // How much nearer the thing is that ends up at each place. Found by walking towards it.
  const found = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let v = 0;
      for (let i = 0; i < 5; i++) {
        const x = Math.min(dw - 1.001, Math.max(0, (gx * step + padX + v * ux) / step - 0.5));
        const y = Math.min(dh - 1.001, Math.max(0, (gy * step + padY + v * uy) / step - 0.5));
        const k = (y | 0) * dw + (x | 0);
        const tx = x - (x | 0);
        const ty = y - (y | 0);
        v = (near[k] * (1 - tx) + near[k + 1] * tx) * (1 - ty) + (near[k + dw] * (1 - tx) + near[k + dw + 1] * tx) * ty;
      }
      found[gy * gw + gx] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    const top = (y / step) | 0;
    const ty = y / step - top;
    for (let x = 0; x < w; x++) {
      const left = (x / step) | 0;
      const tx = x / step - left;
      const g = top * gw + left;
      const v = (found[g] * (1 - tx) + found[g + 1] * tx) * (1 - ty) + (found[g + gw] * (1 - tx) + found[g + gw + 1] * tx) * ty;
      const px = x + padX + v * ux;
      const py = y + padY + v * uy;
      const ix = px | 0;
      const iy = py | 0;
      const fx = px - ix;
      const fy = py - iy;
      const a = (1 - fx) * (1 - fy);
      const b = fx * (1 - fy);
      const c = (1 - fx) * fy;
      const d = fx * fy;
      const k = (iy * pw + ix) * 4;
      const n = k + pw * 4;
      const o = (y * w + x) * 4;
      data[o] = pixels[k] * a + pixels[k + 4] * b + pixels[n] * c + pixels[n + 4] * d;
      data[o + 1] = pixels[k + 1] * a + pixels[k + 5] * b + pixels[n + 1] * c + pixels[n + 5] * d;
      data[o + 2] = pixels[k + 2] * a + pixels[k + 6] * b + pixels[n + 2] * c + pixels[n + 6] * d;
    }
  }
}

/** Where the head is in a live mask of `size` × `size`, or the middle when nobody is there. With several people it is between them. */
export function findHead(mask: Float32Array, size: number): Head {
  let top = -1;
  let sum = 0;
  let across = 0;
  for (let y = 0; y < size && (top < 0 || y < top + size * 0.28); y++) {
    let row = 0;
    let at = 0;
    for (let x = 0; x < size; x++) {
      row += mask[y * size + x];
      at += mask[y * size + x] * x;
    }
    if (top < 0 && row > size * 0.04) top = y;
    if (top < 0) continue;
    sum += row;
    across += at;
  }
  if (top < 0) return [0, 0];
  const limit = (v: number) => Math.max(-1, Math.min(1, v));
  return [limit((across / sum / size) * 2 - 1), limit((top / size - 0.2) * 2)];
}

/** A finished photo, and the one for a visitor who flips it. */
export interface Pair {
  picture: ImageData;
  /** Only the visitor is turned around. The room, its lettering and its lamps stay, so shadow and light are worked out again. */
  flipped?: ImageData;
}

/** Stands a cut-out visitor in the room, both ways round. The cut is used up. */
export function standBoth(cut: ImageData, scene: Scene & { deep: Deep }, reading: Reading, head: Head): Required<Pair> {
  shiftRoom(scene, head);
  const flipped = mirrored(cut);
  stand(flipped, scene, reading, flipped.data);
  stand(cut, scene, reading, cut.data);
  return { picture: cut, flipped };
}
