import { applyFilter, type FilterId } from "./filters";
import type { Layout } from "./layouts";
import { context, makeCanvas } from "./random";

/** Squares along each side of `Shot.person`. */
export const PLACES = 16;

/** Frames of the moving print, as a share of a photo. A strip is half as wide as a card, so its frames stay whole and both GIFs are 600 pixels wide. */
export const movingScale = (layout: Layout) => 600 / layout.width;

export interface Shot {
  id: number;
  still: ImageData;
  /** The same picture, small, for trays and lists. */
  thumb: ImageData;
  /** Where the visitor is: PLACES × PLACES shares of person, row by row. Missing without a cut-out. */
  person?: number[];
}

export function toCanvas(image: ImageData) {
  const canvas = makeCanvas(image.width, image.height);
  context(canvas).putImageData(image, 0, 0);
  return canvas;
}

/** Scales a picture down smoothly. */
export function shrink(image: ImageData, width: number) {
  const source = toCanvas(image);
  const small = makeCanvas(width, (width * image.height) / image.width);
  const ctx = context(small);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, small.width, small.height);
  const result = ctx.getImageData(0, 0, small.width, small.height);
  source.width = small.width = 0;
  return result;
}

export const developed = (image: ImageData, filter: FilterId) => toCanvas(applyFilter(image, filter));
