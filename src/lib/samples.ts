import type { BoothId } from "./booths";
import { samplePhoto } from "./characters";
import { frameById, layoutFor, type FrameId } from "./frames";
import type { LayoutId } from "./layouts";
import { renderPrint, type Design } from "./print";
import { context, makeCanvas } from "./random";
import { gradeFor } from "./sheets";

/** A print as it is before anybody decorates it. */
export const plainDesign = (frame: FrameId): Design => ({
  filter: "none", flip: false, frame, stickers: [], caption: "", showDate: true, showQr: false,
});

/** Below this size, in output pixels per print pixel, nobody can read a caption. */
const LEGIBLE = 0.18;

/** A finished print with drawn visitors in it. `variant` changes who came and how they posed. Needs the sheet for this scale. */
export function samplePrint(id: LayoutId, booth: BoothId, frame: FrameId, scale: number, variant: number) {
  const layout = layoutFor(id, frame);
  const photos = layout.cells.map((cell, i) => ({ image: samplePhoto(cell, scale, booth, variant, i) }));
  const canvas = makeCanvas(layout.width * scale, layout.height * scale);
  const design = { ...plainDesign(frame), caption: scale < LEGIBLE ? "" : frameById(frame).sample };
  renderPrint(context(canvas), layout, design, photos, new Date(), scale, gradeFor(scale));
  for (const { image } of photos) image.width = image.height = 0;
  return canvas;
}
