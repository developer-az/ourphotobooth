import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { paintBackdrop, type BoothId } from "./booths";
import { boxMean } from "./filters";
import { context, makeCanvas } from "./random";

/**
 * Turns camera frames into what the booth sees: mirrored, cropped to one print
 * cell, and with the visitor standing in front of the chosen backdrop. The
 * canvas on screen is the photo; a shot copies it as is.
 */
export class Studio {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly w: number;
  private readonly h: number;
  private readonly backdrop: HTMLCanvasElement | null = null;
  private readonly person: HTMLCanvasElement;
  private readonly small: HTMLCanvasElement;
  private readonly mask: HTMLCanvasElement;
  private readonly shadow: HTMLCanvasElement;
  private readonly clip: HTMLCanvasElement;
  private readonly maskPixels: ImageData;
  private previous: Float32Array | null = null;
  private timings: number[] = [];
  private stamp = 0;
  /** Share of the picture filled by a person, or null while no cut-out runs. */
  coverage: number | null = null;

  constructor(canvas: HTMLCanvasElement, cell: { w: number; h: number }, booth: BoothId) {
    this.w = canvas.width = Math.round(cell.w);
    this.h = canvas.height = Math.round(cell.h);
    this.ctx = context(canvas);
    this.person = makeCanvas(this.w, this.h);
    const k = 288 / Math.max(this.w, this.h);
    this.small = makeCanvas(this.w * k, this.h * k);
    this.mask = makeCanvas(this.small.width, this.small.height);
    this.shadow = makeCanvas(this.small.width / 6, this.small.height / 6);
    this.clip = makeCanvas(this.w / 2, this.h / 2);
    this.maskPixels = new ImageData(this.small.width, this.small.height);
    if (booth !== "own") {
      this.backdrop = makeCanvas(this.w, this.h);
      paintBackdrop(context(this.backdrop), this.w, this.h, booth);
    }
  }

  /** Mirrored crop, never stretched. Keeps more of the top than the bottom, where faces are. */
  private drawVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number) {
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const sw = w / scale;
    const sh = h / scale;
    ctx.save();
    ctx.setTransform(-1, 0, 0, 1, w, 0);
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
    const pctx = context(this.person);
    pctx.globalCompositeOperation = "copy";
    this.drawVideo(pctx, video, w, h);
    this.cutOut(segmenter);

    // Studio light on the visitor: brighter, softer and a touch cooler.
    pctx.globalCompositeOperation = "soft-light";
    pctx.fillStyle = "rgba(248,251,255,.46)";
    pctx.fillRect(0, 0, w, h);
    pctx.globalCompositeOperation = "destination-in";
    pctx.imageSmoothingQuality = "high";
    pctx.drawImage(this.mask, 0, 0, w, h);
    pctx.globalCompositeOperation = "source-over";

    ctx.drawImage(this.backdrop, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.imageSmoothingQuality = "high";
    // Starts at the edge and drifts right, so no border of the shadow ever shows.
    ctx.drawImage(this.shadow, 0, 0, w * 1.09, h * 1.03);
    ctx.restore();
    ctx.drawImage(this.person, 0, 0);
  }

  private cutOut(segmenter: ImageSegmenter) {
    const { width: sw, height: sh } = this.small;
    const sctx = context(this.small, { willReadFrequently: true });
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(this.person, 0, 0, sw, sh);
    const frame = sctx.getImageData(0, 0, sw, sh);
    const started = performance.now();
    // Timestamps must always increase, even across booths.
    this.stamp = Math.max(this.stamp + 1, Math.round(started));
    let found: Float32Array | null = null;
    segmenter.segmentForVideo(frame, this.stamp, (result) => {
      const masks = result.confidenceMasks;
      const person = masks?.[masks.length - 1];
      if (person) found = new Float32Array(person.getAsFloat32Array());
    });
    this.timings.push(performance.now() - started);
    if (this.timings.length > 16) this.timings.shift();
    if (!found) throw new Error("No mask was returned");
    const raw = this.refine(found, frame.data, sw, sh);

    // Steady the edge between frames, but follow real movement at once.
    const prev = this.previous;
    let sum = 0;
    const out = this.maskPixels.data;
    for (let i = 0; i < raw.length; i++) {
      let v = raw[i];
      if (prev) v = Math.abs(v - prev[i]) > 0.35 ? v : prev[i] * 0.45 + v * 0.55;
      raw[i] = v;
      let a = (v - 0.48) / 0.42;
      a = a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a);
      sum += a;
      out[i * 4 + 3] = a * 255;
    }
    this.previous = raw;
    this.coverage = sum / raw.length;
    context(this.mask).putImageData(this.maskPixels, 0, 0);
    this.castShadow();
  }

  /** A wide, soft shadow for the paper behind the visitor. */
  private castShadow() {
    const { width: w, height: h } = this.shadow;
    const ctx = context(this.shadow, { willReadFrequently: true });
    ctx.globalCompositeOperation = "copy";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.mask, 0, 0, w, h);
    const image = ctx.getImageData(0, 0, w, h);
    let alpha: Float32Array = new Float32Array(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = image.data[i * 4 + 3];
    for (let pass = 0; pass < 2; pass++) alpha = boxMean(alpha, w, h, 1);
    for (let i = 0; i < alpha.length; i++) image.data[i * 4 + 3] = alpha[i];
    ctx.putImageData(image, 0, 0);
  }

  /** Guided filter: snaps the coarse mask to the edges in the actual picture, mostly hair. */
  private refine(mask: Float32Array, rgba: Uint8ClampedArray, w: number, h: number) {
    const n = w * h;
    const guide = new Float32Array(n);
    const product = new Float32Array(n);
    const square = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const g = (rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114) / 255;
      guide[i] = g;
      product[i] = g * mask[i];
      square[i] = g * g;
    }
    const r = 4;
    const mg = boxMean(guide, w, h, r);
    const mm = boxMean(mask, w, h, r);
    const mp = boxMean(product, w, h, r);
    const ms = boxMean(square, w, h, r);
    for (let i = 0; i < n; i++) {
      const a = (mp[i] - mg[i] * mm[i]) / (ms[i] - mg[i] * mg[i] + 0.0012);
      product[i] = a;
      square[i] = mm[i] - a * mg[i];
    }
    const ma = boxMean(product, w, h, r);
    const mb = boxMean(square, w, h, r);
    for (let i = 0; i < n; i++) guide[i] = ma[i] * guide[i] + mb[i];
    return guide;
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

  /** A half-size frame for the moving print. */
  motionFrame() {
    const ctx = context(this.clip, { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.ctx.canvas, 0, 0, this.clip.width, this.clip.height);
    return ctx.getImageData(0, 0, this.clip.width, this.clip.height);
  }

  dispose() {
    for (const canvas of [this.backdrop, this.person, this.small, this.mask, this.shadow, this.clip]) {
      if (canvas) canvas.width = canvas.height = 0;
    }
    this.previous = null;
  }
}
