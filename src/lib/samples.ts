import type { BoothId } from "./booths";
import { samplePhoto } from "./characters";
import type { FinishId } from "./finishes";
import type { Layout } from "./layouts";
import { renderPrint, type Design } from "./print";
import { context, makeCanvas } from "./random";

export const plainDesign = (finish: FinishId): Design => ({
  filter: "none", flip: false, finish, stickers: [], caption: "", showDate: false, showQr: false,
});

/** A finished print with drawn visitors in it. `variant` changes who came and how they posed. */
export function samplePrint(layout: Layout, booth: BoothId, finish: FinishId, scale: number, variant: number) {
  const photos = layout.cells.map((cell, i) => samplePhoto(cell, scale, booth, variant, i));
  const canvas = makeCanvas(layout.width * scale, layout.height * scale);
  renderPrint(context(canvas), layout, plainDesign(finish), photos, new Date(), scale);
  for (const photo of photos) photo.width = photo.height = 0;
  return canvas;
}
