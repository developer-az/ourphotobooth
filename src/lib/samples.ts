import type { BoothId } from "./booths";
import { samplePhoto, type Pose } from "./characters";
import type { FinishId } from "./finishes";
import type { Layout } from "./layouts";
import { renderPrint, type Design } from "./print";
import { context, makeCanvas } from "./random";

const POSES: Pose[] = ["chin", "heart", "peace", "cheeks", "tilt", "wave"];

export const plainDesign = (finish: FinishId): Design => ({
  filter: "none", finish, stickers: [], caption: "", showDate: false, showQr: false,
});

/** A finished print with drawn visitors in it. `variant` changes who came and how they posed. */
export function samplePrint(layout: Layout, booth: BoothId, finish: FinishId, scale: number, variant: number) {
  const pair = variant % 3 === 1;
  const who = pair ? [variant % 7, (variant * 3 + 2) % 7] : [variant % 7];
  if (pair && who[0] === who[1]) who[1] = (who[1] + 1) % 7;
  const photos = layout.cells.map((cell, i) => samplePhoto(cell, scale, booth, who, POSES[(i + variant) % POSES.length]));
  const canvas = makeCanvas(layout.width * scale, layout.height * scale);
  renderPrint(context(canvas), layout, plainDesign(finish), photos, new Date(), scale);
  for (const photo of photos) photo.width = photo.height = 0;
  return canvas;
}
