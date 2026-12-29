import { applyFilter, type FilterId } from "./filters";
import { context, makeCanvas } from "./random";

export interface Shot {
  id: number;
  still: ImageData;
  /** The second or so before the shutter, for the moving print. */
  motion: ImageData[];
}

export function toCanvas(image: ImageData) {
  const canvas = makeCanvas(image.width, image.height);
  context(canvas).putImageData(image, 0, 0);
  return canvas;
}

export const developed = (image: ImageData, filter: FilterId) => toCanvas(applyFilter(image, filter));
