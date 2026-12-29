import { paintBackdrop, type BoothId } from "./booths";
import { boxMean } from "./filters";
import { ROOM_LIGHTS, type RoomLight, type Scene } from "./light";
import { context, makeCanvas } from "./random";

export function paintScene(w: number, h: number, booth: Exclude<BoothId, "own">): Scene {
  const canvas = makeCanvas(w, h);
  paintBackdrop(context(canvas, { willReadFrequently: true }), canvas.width, canvas.height, booth);
  return behindVisitor(canvas, ROOM_LIGHTS[booth], 0.004);
}

/**
 * Turns a picture of a room, drawn, rendered or photographed, into the wall as
 * the camera behind a visitor sees it: a step out of focus, because the face is
 * in focus. `blur` is a share of the width; drawn walls have hard lines and need
 * more. The canvas has the size of the photo and is emptied afterwards.
 */
export function behindVisitor(canvas: HTMLCanvasElement, light: RoomLight, blur = 0.002): Scene {
  const { data, width, height } = context(canvas, { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  const radius = Math.max(1, Math.round(width * blur));
  for (let c = 0; c < 3; c++) {
    let plane: Float32Array = new Float32Array(width * height);
    for (let i = 0; i < plane.length; i++) plane[i] = data[i * 4 + c];
    for (let pass = 0; pass < 2; pass++) plane = boxMean(plane, width, height, radius);
    for (let i = 0; i < plane.length; i++) data[i * 4 + c] = plane[i];
  }
  return { data, width, height, light };
}
