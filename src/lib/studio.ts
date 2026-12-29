import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { liftOut, quickEdge } from "./cutout";
import type { Take } from "./develop.worker";
import { readLight, stand, steady, type Reading, type Scene } from "./light";
import { context, makeCanvas } from "./random";
import { PLACES } from "./shots";

/** The person model looks at a square of this size and answers with one. */
const LOOK = 256;

/** Live frames between two readings of the room's light. */
const READ_EVERY = 5;

/**
 * Turns camera frames into what the booth sees: cropped to one print cell,
 * mirrored if the camera faces the visitor, and with the visitor standing in the
 * chosen booth's light. The canvas on screen is the photo; a shot copies it as
 * is, and the darkroom later redraws the same frame with a finer edge.
 */
export class Studio {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w: number;
  private readonly h: number;
  private readonly scene: Scene | null;
  private readonly shown: ImageData;
  private readonly frame: HTMLCanvasElement;
  /** The same frame at half size, where the live edge is worked out. */
  private readonly edge: HTMLCanvasElement;
  private readonly person: HTMLCanvasElement;
  private readonly inside: HTMLCanvasElement;
  private readonly cut: HTMLCanvasElement;
  private readonly small: HTMLCanvasElement;
  private readonly clip: HTMLCanvasElement;
  private previous: Float32Array | null = null;
  private reading: Reading | null = null;
  private frames = 0;
  private timings: number[] = [];
  private stamp = 0;
  /** Share of the picture filled by a person, or null while no cut-out runs. */
  coverage: number | null = null;
  mirrored = true;

  /** `moving` is the size of a frame of the moving print, as a share of the cell. */
  constructor(canvas: HTMLCanvasElement, cell: { w: number; h: number }, scene: Scene | null, moving: number) {
    this.scene = scene;
    this.w = canvas.width = Math.round(cell.w);
    this.h = canvas.height = Math.round(cell.h);
    this.ctx = context(canvas);
    this.shown = new ImageData(this.w, this.h);
    this.frame = makeCanvas(this.w, this.h);
    this.edge = makeCanvas(this.w / 2, this.h / 2);
    this.person = makeCanvas(this.w / 2, this.h / 2);
    this.inside = makeCanvas(this.w / 2, this.h / 2);
    this.cut = makeCanvas(this.w, this.h);
    this.small = makeCanvas(LOOK, LOOK);
    this.clip = makeCanvas(this.w * moving, this.h * moving);
  }

  /** Crop that is never stretched, mirrored for cameras that face the visitor. Keeps more of the top than the bottom, where faces are. */
  private drawVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number) {
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const sw = w / scale;
    const sh = h / scale;
    ctx.save();
    if (this.mirrored) ctx.setTransform(-1, 0, 0, 1, w, 0);
    else ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) * 0.36, sw, sh, 0, 0, w, h);
    ctx.restore();
  }

  render(video: HTMLVideoElement, segmenter: ImageSegmenter | null) {
    const { ctx, w, h } = this;
    const started = performance.now();
    this.drawVideo(context(this.frame, { willReadFrequently: true }), video, w, h);
    if (!segmenter || !this.scene) {
      this.coverage = null;
      this.previous = null;
      ctx.drawImage(this.frame, 0, 0);
      return;
    }
    const { width: ew, height: eh } = this.edge;
    const ectx = context(this.edge, { willReadFrequently: true });
    ectx.drawImage(this.frame, 0, 0, ew, eh);
    const picture = ectx.getImageData(0, 0, ew, eh);
    const mask = this.look(segmenter);
    const alpha = quickEdge(mask, LOOK, picture);
    if (!this.reading || this.frames++ % READ_EVERY === 0) this.reading = steady(this.reading, readLight(picture, alpha));
    liftOut(picture, alpha);
    this.coverage = stand(this.sharpen(picture, alpha), this.scene, this.reading, this.shown.data);
    ctx.putImageData(this.shown, 0, 0);
    this.timings.push(performance.now() - started);
    if (this.timings.length > 16) this.timings.shift();
  }

  /**
   * The live edge is worked out at half size, which a phone can keep up with.
   * This is that cut-out at full size, with the full camera picture in
   * everything inside the edge.
   */
  private sharpen(lifted: ImageData, alpha: Float32Array) {
    const { w, h } = this;
    context(this.person).putImageData(lifted, 0, 0);
    const inside = context(this.inside);
    const core = new ImageData(lifted.width, lifted.height);
    for (let i = 0; i < alpha.length; i++) core.data[i * 4 + 3] = (alpha[i] - 0.8) * 1275;
    inside.putImageData(core, 0, 0);
    const ctx = context(this.cut, { willReadFrequently: true });
    // Smooth scaling of the edge, sharp picture inside it.
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.inside, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(this.frame, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    ctx.drawImage(this.person, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    return ctx.getImageData(0, 0, w, h);
  }

  /** Where the live model sees the visitor. */
  private look(segmenter: ImageSegmenter) {
    const sctx = context(this.small, { willReadFrequently: true });
    sctx.imageSmoothingQuality = "medium";
    sctx.drawImage(this.edge, 0, 0, LOOK, LOOK);
    // Timestamps must always increase, even across booths.
    this.stamp = Math.max(this.stamp + 1, Math.round(performance.now()));
    let found: Float32Array | null = null;
    segmenter.segmentForVideo(sctx.getImageData(0, 0, LOOK, LOOK), this.stamp, (result) => {
      const masks = result.confidenceMasks;
      const person = masks?.[masks.length - 1];
      if (person) found = new Float32Array(person.getAsFloat32Array());
    });
    if (!found) throw new Error("No mask was returned");
    const mask: Float32Array = found;

    // Steady the edge between frames, but follow real movement at once.
    const prev = this.previous;
    if (prev) for (let i = 0; i < mask.length; i++) if (Math.abs(mask[i] - prev[i]) <= 0.35) mask[i] = prev[i] * 0.45 + mask[i] * 0.55;
    this.previous = mask;
    return mask;
  }

  /** True once the cut-out has proved too slow for a live view on this device. */
  get tooSlow() {
    if (this.timings.length < 12) return false;
    const recent = this.timings.slice(-9).sort((a, b) => a - b);
    return recent[4] > 240;
  }

  /** The picture on screen right now, at full print resolution. */
  still() {
    return this.ctx.getImageData(0, 0, this.w, this.h);
  }

  /** The room's light at this moment. One cut keeps one reading, so its frames never flicker. Null without a cut-out. */
  light() {
    return this.previous && this.reading;
  }

  /** The plain camera frame behind the picture on screen, and the live mask of it. */
  take(moving: boolean): Take {
    let from = this.frame;
    if (moving) {
      const ctx = context(this.clip, { willReadFrequently: true });
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(this.frame, 0, 0, this.clip.width, this.clip.height);
      from = this.clip;
    }
    return {
      picture: context(from).getImageData(0, 0, from.width, from.height),
      rough: this.previous && new Uint8ClampedArray(this.previous.map((v) => v * 255)),
    };
  }

  /** Where in the picture the visitor is, coarsely. Undefined without a cut-out. */
  whereabouts() {
    const mask = this.previous;
    if (!mask) return undefined;
    const step = LOOK / PLACES;
    const share = new Array<number>(PLACES * PLACES).fill(0);
    for (let i = 0; i < mask.length; i++) share[Math.floor(Math.floor(i / LOOK) / step) * PLACES + Math.floor((i % LOOK) / step)] += mask[i];
    return share.map((sum) => sum / (step * step));
  }

  dispose() {
    for (const canvas of [this.frame, this.edge, this.person, this.inside, this.cut, this.small, this.clip]) canvas.width = canvas.height = 0;
    this.previous = null;
  }
}
