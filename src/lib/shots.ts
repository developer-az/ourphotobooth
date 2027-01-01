import { mirrored } from "./cutout";
import { applyFilter, type FilterId } from "./filters";
import type { Paper } from "./layouts";
import type { Area, Design, Photo } from "./print";
import { context, makeCanvas } from "./random";

/** Squares along each side of `Shot.person`. */
export const PLACES = 16;

/** Frames of the moving print, as a share of a photo. A strip is half as wide as a card, so its frames stay whole and both GIFs are 600 pixels wide. */
export const movingScale = (paper: Paper) => 600 / paper.width;

export interface Shot {
  id: number;
  still: ImageData;
  /** The cut with the visitor turned around in the same room. Missing without a cut-out. */
  flipped?: ImageData;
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

/** The cut as the print shows it. In the visitor's own room a flip can only turn the whole picture. */
export const facing = ({ still, flipped }: Shot, flip: boolean) => (flip ? (flipped ?? mirrored(still)) : still);

export const developed = (image: ImageData, filter: FilterId) => toCanvas(applyFilter(image, filter));

/** Where the visitors are, turned around with them. */
export const facingPerson = ({ person }: Shot, flip: boolean) => (flip ? person?.map((_, i) => person[i - (i % PLACES) + PLACES - 1 - (i % PLACES)]) : person);

/** The area around everybody's head: from the highest hair down a third of the picture. */
export function headsOf(shot: Shot, flip: boolean): Area | undefined {
  const person = facingPerson(shot, flip);
  if (!person) return undefined;
  const there = (row: number, col: number) => person[row * PLACES + col] > 0.3;
  const all = [...Array(PLACES).keys()];
  const top = all.find((row) => all.some((col) => there(row, col)));
  if (top === undefined) return undefined;
  const bottom = Math.min(PLACES, top + Math.round(PLACES * 0.36));
  const cols = all.filter((col) => all.slice(top, bottom).some((row) => there(row, col)));
  return { left: cols[0] / PLACES, right: (cols[cols.length - 1] + 1) / PLACES, top: top / PLACES, bottom: bottom / PLACES };
}

/** A cut as it goes on the print, with its tone and turned the way the visitor chose. */
export const photoOf = (shot: Shot, { filter, flip }: Pick<Design, "filter" | "flip">, image = facing(shot, flip)): Photo => ({ image: developed(image, filter), heads: headsOf(shot, flip) });
