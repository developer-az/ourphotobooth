import { applyFilter, type FilterId } from "./filters";
import { context, makeCanvas } from "./random";

/** Squares along each side of `Shot.person`. */
export const PLACES = 16;

export interface Shot {
  id: number;
  still: ImageData;
  /** The second or so before the shutter, for the moving print. */
  motion: ImageData[];
  /** Where the visitor is: PLACES × PLACES shares of person, row by row. Missing without a cut-out. */
  person?: number[];
}

export function toCanvas(image: ImageData) {
  const canvas = makeCanvas(image.width, image.height);
  context(canvas).putImageData(image, 0, 0);
  return canvas;
}

export const developed = (image: ImageData, filter: FilterId) => toCanvas(applyFilter(image, filter));
