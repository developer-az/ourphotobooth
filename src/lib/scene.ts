import { paintBackdrop, type BoothId } from "./booths";
import { boxMean } from "./filters";
import { ROOM_LIGHTS, type Scene } from "./light";
import { context, makeCanvas } from "./random";

/**
 * The wall as the camera behind a visitor sees it: a step out of focus, because
 * the face is in focus.
 */
export function paintScene(w: number, h: number, booth: Exclude<BoothId, "own">): Scene {
  const canvas = makeCanvas(w, h);
  const ctx = context(canvas, { willReadFrequently: true });
  paintBackdrop(ctx, canvas.width, canvas.height, booth);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  const radius = Math.max(1, Math.round(w * 0.004));
  for (let c = 0; c < 3; c++) {
    let plane: Float32Array = new Float32Array(width * height);
    for (let i = 0; i < plane.length; i++) plane[i] = data[i * 4 + c];
    for (let pass = 0; pass < 2; pass++) plane = boxMean(plane, width, height, radius);
    for (let i = 0; i < plane.length; i++) data[i * 4 + c] = plane[i];
  }
  return { data, width, height, light: ROOM_LIGHTS[booth] };
}
