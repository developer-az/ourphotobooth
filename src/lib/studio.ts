import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { paintBackdrop, type BoothId } from "./booths";
import { followEdges, halve, liftOut } from "./cutout";
import { boxMean } from "./filters";
import { context, makeCanvas } from "./random";
import { PLACES } from "./shots";

/** The person model looks at a square of this size and answers with one. */
const LOOK = 256;

/** What the finishing pass needs from the moment of the shot. */
export interface Negative {
  picture: ImageData;
  rough: Float32Array;
  roughSize: number;
}

/**
 * Turns camera frames into what the booth sees: cropped to one print cell,
 * mirrored if the camera faces the visitor, and with the visitor standing in front of the chosen backdrop. The
 * canvas on screen is the photo; a shot copies it as is, and the finishing pass
 * later redraws the same frame with a finer edge.
 */
export class Studio {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w: number;
  private readonly h: number;
  private readonly backdrop: HTMLCanvasElement | null = null;
  private readonly frame: HTMLCanvasElement;
  /** The same frame at half size, where the live edge is worked out. */
  private readonly edge: HTMLCanvasElement;
  private readonly inside: HTMLCanvasElement;
  private readonly sharp: HTMLCanvasElement;
  private readonly person: HTMLCanvasElement;
  private readonly small: HTMLCanvasElement;
  private readonly shadow: HTMLCanvasElement;
  private readonly clip: HTMLCanvasElement;
  private previous: Float32Array | null = null;
  private timings: number[] = [];
  private stamp = 0;
  /** Share of the picture filled by a person, or null while no cut-out runs. */
  coverage: number | null = null;
  mirrored = true;

  constructor(canvas: HTMLCanvasElement, cell: { w: number; h: number }, booth: BoothId) {
    this.w = canvas.width = Math.round(cell.w);
    this.h = canvas.height = Math.round(cell.h);
    this.ctx = context(canvas);
    this.frame = makeCanvas(this.w, this.h);
    this.edge = makeCanvas(this.w / 2, this.h / 2);
    this.inside = makeCanvas(this.w / 2, this.h / 2);
    this.sharp = makeCanvas(this.w, this.h);
    this.person = makeCanvas(this.w / 2, this.h / 2);
    this.small = makeCanvas(LOOK, LOOK);
    this.shadow = makeCanvas(this.w / 15, this.h / 15);
    this.clip = makeCanvas(this.w / 2, this.h / 2);
    if (booth !== "own") {
      this.backdrop = makeCanvas(this.w, this.h);
      paintBackdrop(context(this.backdrop), this.w, this.h, booth);
    }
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
    if (!segmenter || !this.backdrop) {
      this.coverage = null;
      this.previous = null;
      this.drawVideo(ctx, video, w, h);
      return;
    }
    this.drawVideo(context(this.frame), video, w, h);
    const { width: ew, height: eh } = this.edge;
    const ectx = context(this.edge, { willReadFrequently: true });
    this.drawVideo(ectx, video, ew, eh);
    const picture = ectx.getImageData(0, 0, ew, eh);
    const alpha = this.cutOut(segmenter, picture);
    liftOut(picture, alpha);
    this.compose(ctx, picture, alpha, this.sharpInside(alpha));
  }

  /**
   * The live edge is worked out at half size, which a phone can keep up with.
   * This is the picture at full size, lit like liftOut lights it, for everything
   * inside that edge.
   */
  private sharpInside(alpha: Float32Array) {
    const { w, h } = this;
    const inside = new ImageData(this.inside.width, this.inside.height);
    for (let i = 0; i < alpha.length; i++) inside.data[i * 4 + 3] = (alpha[i] - 0.8) * 1275;
    context(this.inside).putImageData(inside, 0, 0);
    const ctx = context(this.sharp);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.frame, 0, 0);
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = "rgba(248,251,255,.46)";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "destination-in";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.inside, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    return this.sharp;
  }

  /** Backdrop, shadow, visitor. Live frames and finished photos both go through here. */
  private compose(ctx: CanvasRenderingContext2D, lifted: ImageData, alpha: Float32Array, sharp?: HTMLCanvasElement) {
    const { w, h, person } = this;
    if (person.width !== lifted.width) {
      person.width = lifted.width;
      person.height = lifted.height;
    }
    context(person).putImageData(lifted, 0, 0);
    this.castShadow(alpha, lifted.width, lifted.height);
    ctx.drawImage(this.backdrop!, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.imageSmoothingQuality = "high";
    // Starts at the edge and drifts right, so no border of the shadow ever shows.
    ctx.drawImage(this.shadow, 0, 0, w * 1.09, h * 1.03);
    ctx.restore();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(person, 0, 0, w, h);
    if (sharp) ctx.drawImage(sharp, 0, 0);
  }

  private cutOut(segmenter: ImageSegmenter, picture: ImageData) {
    const sctx = context(this.small, { willReadFrequently: true });
    sctx.imageSmoothingQuality = "medium";
    sctx.drawImage(this.edge, 0, 0, LOOK, LOOK);
    const look = sctx.getImageData(0, 0, LOOK, LOOK);
    const started = performance.now();
    // Timestamps must always increase, even across booths.
    this.stamp = Math.max(this.stamp + 1, Math.round(started));
    let found: Float32Array | null = null;
    segmenter.segmentForVideo(look, this.stamp, (result) => {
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

    const half = halve(mask, look);
    const alpha = followEdges(half.mask, half.picture, picture, { radius: 2, epsilon: 0.001, low: 0.35, high: 0.9 });
    this.timings.push(performance.now() - started);
    if (this.timings.length > 16) this.timings.shift();
    return alpha;
  }

  /** A wide, soft shadow for the paper behind the visitor. Also measures how much of the picture they fill. */
  private castShadow(alpha: Float32Array, aw: number, ah: number) {
    const { width: w, height: h } = this.shadow;
    let soft: Float32Array = new Float32Array(w * h);
    const count = new Float32Array(w * h);
    let sum = 0;
    let seen = 0;
    for (let y = 1; y < ah; y += 3) {
      const row = Math.floor((y * h) / ah) * w;
      for (let x = 1; x < aw; x += 3) {
        const at = row + Math.floor((x * w) / aw);
        const a = alpha[y * aw + x];
        soft[at] += a;
        count[at]++;
        sum += a;
        seen++;
      }
    }
    for (let i = 0; i < soft.length; i++) soft[i] /= count[i];
    for (let pass = 0; pass < 2; pass++) soft = boxMean(soft, w, h, 1);
    this.coverage = sum / seen;
    const image = new ImageData(w, h);
    for (let i = 0; i < soft.length; i++) image.data[i * 4 + 3] = soft[i] * 255;
    context(this.shadow).putImageData(image, 0, 0);
  }

  /** True once the cut-out has proved too slow for a live view on this device. */
  get tooSlow() {
    if (this.timings.length < 12) return false;
    const recent = this.timings.slice(-9).sort((a, b) => a - b);
    return recent[4] > 220;
  }

  /** The picture on screen right now, at full print resolution. */
  still() {
    return this.ctx.getImageData(0, 0, this.w, this.h);
  }

  /** The camera frame behind the picture on screen, for the finishing pass. Null without a cut-out. */
  negative(): Negative | null {
    if (!this.previous) return null;
    const picture = context(this.frame).getImageData(0, 0, this.w, this.h);
    return { picture, rough: this.previous.slice(), roughSize: LOOK };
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

  /** Puts a finely cut-out visitor in front of this booth's backdrop. */
  print(person: ImageData, alpha: Float32Array) {
    const sheet = makeCanvas(this.w, this.h);
    const ctx = context(sheet, { willReadFrequently: true });
    this.compose(ctx, person, alpha);
    const finished = { still: ctx.getImageData(0, 0, this.w, this.h), motion: this.motionFrame(sheet) };
    sheet.width = sheet.height = 0;
    return finished;
  }

  /** A half-size frame for the moving print. */
  motionFrame(from = this.ctx.canvas) {
    const ctx = context(this.clip, { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(from, 0, 0, this.clip.width, this.clip.height);
    return ctx.getImageData(0, 0, this.clip.width, this.clip.height);
  }

  dispose() {
    for (const canvas of [this.backdrop, this.frame, this.edge, this.inside, this.sharp, this.person, this.small, this.shadow, this.clip]) {
      if (canvas) canvas.width = canvas.height = 0;
    }
    this.previous = null;
  }
}
