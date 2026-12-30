import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { enlarge, liftOut, quickEdge } from "./cutout";
import { findHead, shiftRoom, standBoth, type Deep, type Head, type Pair } from "./depth";
import type { Take } from "./develop.worker";
import { readLight, stand, steady, type Reading, type Scene } from "./light";
import { context, makeCanvas } from "./random";
import { usableMatte } from "./matte";
import { PLACES } from "./shots";

/** The person model looks at a square of this size and answers with one. */
const LOOK = 256;

/** Live frames between two readings of the room's light. */
const READ_EVERY = 5;

/** A live frame that takes longer than this, in milliseconds, is lit at half size from then on. Photos never are. */
const STRAINED = 45;

type Backdrop = Scene & { deep: Deep };

/** Milliseconds the room takes to follow the visitor, and the smallest move it answers to. */
const FOLLOW = 260;
const NOTICE = 0.035;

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
  private scene: Backdrop | null = null;
  private readonly shown: ImageData;
  private readonly frame: HTMLCanvasElement;
  /** The same frame at half size, where the live edge is worked out. */
  private readonly edge: HTMLCanvasElement;
  private readonly small: HTMLCanvasElement;
  private readonly clip: HTMLCanvasElement;
  private previous: Float32Array | null = null;
  private reading: Reading | null = null;
  /** The visitor cut out of the last frame, at half size. */
  private lifted: ImageData | null = null;
  /** The room at half size, and whether this device turned out to need that easier live view. */
  private half: Backdrop | null = null;
  private easy = false;
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  private head: Head = [0, 0];
  private goal: Head = [0, 0];
  private seen = 0;
  private frames = 0;
  private timings: number[] = [];
  private stamp = 0;
  /** Share of the picture filled by a person, or null while no cut-out runs. */
  coverage: number | null = null;
  mirrored = true;

  /** `moving` is the size of a frame of the moving print, as a share of the cell. */
  constructor(canvas: HTMLCanvasElement, cell: { w: number; h: number }, moving: number, private readonly ownRoom: boolean) {
    this.w = canvas.width = Math.round(cell.w);
    this.h = canvas.height = Math.round(cell.h);
    this.ctx = context(canvas);
    this.shown = new ImageData(this.w, this.h);
    this.frame = makeCanvas(this.w, this.h);
    this.edge = makeCanvas(this.w / 2, this.h / 2);
    this.small = makeCanvas(LOOK, LOOK);
    this.clip = makeCanvas(this.w * moving, this.h * moving);
  }

  /** Puts the room behind the visitor. */
  hang(scene: Backdrop, half: Backdrop) {
    this.scene = scene;
    this.half = half;
  }

  /** Lets the room follow the visitor's head, calmly. A visitor who stands still gets a room that stands still. */
  private follow(mask: Float32Array) {
    const now = performance.now();
    const pull = 1 - Math.exp(-Math.min(200, now - this.seen) / FOLLOW);
    this.seen = now;
    const head: Head = this.calm.matches ? [0, 0] : findHead(mask, LOOK);
    if (Math.hypot(head[0] - this.goal[0], head[1] - this.goal[1]) > NOTICE) this.goal = head;
    this.head = this.head.map((v, i) => (Math.abs(this.goal[i] - v) < 0.003 ? this.goal[i] : v + (this.goal[i] - v) * pull)) as Head;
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
    this.coverage = null;
    if (!this.ownRoom && (!segmenter || !this.scene || !this.half)) throw new Error("Backdrop not ready");
    const { ctx, w, h } = this;
    const started = performance.now();
    const fctx = context(this.frame, { willReadFrequently: true });
    this.drawVideo(fctx, video, w, h);
    if (!segmenter || !this.scene || !this.half) {
      this.coverage = null;
      this.previous = null;
      ctx.drawImage(this.frame, 0, 0);
      return true;
    }
    const { width: ew, height: eh } = this.edge;
    const ectx = context(this.edge, { willReadFrequently: true });
    ectx.drawImage(this.frame, 0, 0, ew, eh);
    const picture = ectx.getImageData(0, 0, ew, eh);
    const mask = this.look(segmenter);
    if (!mask) return false;
    const alpha = quickEdge(mask, LOOK, picture);
    if (!usableMatte(alpha, ew, eh)) return false;
    this.previous = mask;
    this.follow(mask);
    if (!this.reading || this.frames++ % READ_EVERY === 0) this.reading = steady(this.reading, readLight(picture, alpha));
    liftOut(picture, alpha);
    this.lifted = picture;
    if (this.easy) {
      const quick = new ImageData(ew, eh);
      shiftRoom(this.half, this.head);
      this.coverage = stand(picture, this.half, this.reading, quick.data);
      ectx.putImageData(quick, 0, 0);
      ctx.drawImage(this.edge, 0, 0, w, h);
    } else this.finishView();
    this.timings.push(performance.now() - started);
    if (this.timings.length > 16) this.timings.shift();
    if (!this.easy && this.pace > STRAINED) this.easy = true;
    return true;
  }

  /** The picture on screen at full size: smooth along the edge, and the camera's own sharp pixels inside it. */
  private finishView() {
    if (!this.lifted || !this.scene || !this.reading) return;
    const full = context(this.frame).getImageData(0, 0, this.w, this.h);
    enlarge(this.lifted, full);
    shiftRoom(this.scene, this.head);
    this.coverage = stand(full, this.scene, this.reading, this.shown.data);
    this.ctx.putImageData(this.shown, 0, 0);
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
    if (!found) return null;
    const mask: Float32Array = found;
    if (!usableMatte(mask, LOOK, LOOK, this.previous)) return null;

    // Steady the edge between frames, but follow real movement at once.
    const prev = this.previous;
    if (prev) for (let i = 0; i < mask.length; i++) {
      const delta = prev[i] - mask[i];
      mask[i] += delta * Math.min(0.65, Math.max(0, (0.4 - Math.abs(delta)) * 2.5));
    }
    return mask;
  }

  /** Milliseconds a live frame takes, or 0 before that is known. */
  private get pace() {
    if (this.timings.length < 12) return 0;
    return this.timings.slice(-9).sort((a, b) => a - b)[4];
  }

  /** Leave time for input between expensive frames, even after switching to half resolution. */
  get interval() {
    return this.easy ? Math.max(80, this.pace * 1.35) : 0;
  }

  /** Where the visitor's head is, as the room follows it. */
  get place() {
    return this.head;
  }

  private checkFrame() {
    if (!this.ownRoom && (this.coverage === null || !this.previous || !this.lifted || !this.scene || !this.reading)) {
      throw new Error("No masked frame");
    }
  }

  /** The picture on screen right now, at full print resolution, and the same moment with the visitor turned around. */
  still(): Pair {
    this.checkFrame();
    const { lifted, scene, reading, w, h } = this;
    if (!this.previous || !lifted || !scene || !reading) return { picture: this.ctx.getImageData(0, 0, w, h) };
    const cut = context(this.frame).getImageData(0, 0, w, h);
    enlarge(lifted, cut);
    const pair = standBoth(cut, scene, reading, this.head);
    this.ctx.putImageData(pair.picture, 0, 0);
    return pair;
  }

  /** The room's light at this moment. One cut keeps one reading, so its frames never flicker. Null without a cut-out. */
  light() {
    return this.previous && this.reading;
  }

  /** The plain camera frame behind the picture on screen, and the live mask of it. */
  take(moving: boolean): Take {
    this.checkFrame();
    let from = this.frame;
    if (moving) {
      const ctx = context(this.clip, { willReadFrequently: true });
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(this.frame, 0, 0, this.clip.width, this.clip.height);
      from = this.clip;
    }
    return {
      picture: context(from).getImageData(0, 0, from.width, from.height),
      head: this.head,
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
    for (const canvas of [this.frame, this.edge, this.small, this.clip]) canvas.width = canvas.height = 0;
    this.previous = null;
  }
}
