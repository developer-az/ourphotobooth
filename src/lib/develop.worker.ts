import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { followEdges, liftOut, quickEdge, resize, shrinkPicture, type Picture } from "./cutout";
import { standBoth, type Deep, type Head } from "./depth";
import { download } from "./download";
import { boxMean } from "./filters";
import type { Reading, Scene } from "./light";
import { agreesWithLive, trimSpill, usableMatte } from "./matte";

/** One plain camera frame. `rough` is the live view's mask of it, or null where no cut-out ran. */
export interface Take {
  picture: ImageData;
  rough: Uint8ClampedArray<ArrayBuffer> | null;
  /** The room behind it was drawn for this place of the visitor's head. */
  head: Head;
}

export interface DevelopJob {
  id: number;
  /** Frames of the same roll were taken within a second or so of each other. */
  roll: string;
  picture: ArrayBuffer;
  width: number;
  height: number;
  rough: Uint8ClampedArray<ArrayBuffer>;
  reading: Reading;
  head: Head;
  /** Use the live edge: the fine one does not run on this device. */
  quick: boolean;
}

/** "warm" loads the model ahead of the first photo. */
export type DevelopOrder = "warm" | { model: ArrayBuffer | null } | { scene: Scene & { deep: Deep } } | DevelopJob;
export type DevelopReply = "model" | { id: number; picture: ArrayBuffer; flipped: ArrayBuffer; time: number } | { problem: "model" } | { problem: "job"; id: number };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<DevelopOrder>) => void;
  postMessage: (message: DevelopReply, transfer?: Transferable[]) => void;
};

const ROUGH = 256;

// Several threads need cross-origin isolation, which this site asks for. Browsers without it get one.
env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
// What is left after the downloads below is short. Without a limit, a stalled piece would hold up the GIF for good.
env.wasm.initTimeout = 30_000;
let session: Promise<InferenceSession> | null = null;
let supply: (bytes: ArrayBuffer | null) => void;
const model = () => {
  session ??= Promise.all([
    new Promise<ArrayBuffer | null>((resolve) => {
      supply = resolve;
      scope.postMessage("model");
    }),
    download(new URL("onnxruntime-web/ort-wasm-simd-threaded.wasm", import.meta.url).href).then((file) => file.arrayBuffer()),
  ]).then(([bytes, runtime]) => {
    if (!bytes) throw new Error("Fine matte unavailable");
    env.wasm.wasmBinary = runtime;
    return InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  });
  return session;
};

/** How the picture is shown to the model. */
interface Look {
  /** Rounds of light smoothing. Camera grain makes the model lose whole heads. */
  smooth: number;
  /** Size of the model's input, as a share of 384 × 512. */
  area: number;
  black: number;
  gain: number;
}

async function matte({ data, width: w, height: h }: Picture, { smooth, area, black, gain }: Look) {
  // The model takes any size in steps of 32. This keeps its work the same for every print shape.
  const k = Math.sqrt((384 * 512 * area) / (w * h));
  const mw = Math.round((w * k) / 32) * 32;
  const mh = Math.round((h * k) / 32) * 32;
  const input = new Float32Array(3 * mw * mh);
  for (let c = 0; c < 3; c++) {
    let plane: Float32Array = new Float32Array(w * h);
    for (let i = 0; i < plane.length; i++) plane[i] = Math.min(1, ((data[i * 4 + c] - black) * gain) / 127.5 - 1);
    for (let i = 0; i < smooth; i++) plane = boxMean(plane, w, h, 1);
    input.set(resize(plane, w, h, mw, mh), c * mw * mh);
  }
  const net = await model();
  const result = await net.run({ [net.inputNames[0]]: new Tensor("float32", input, [1, 3, mh, mw]) });
  const mask = result[net.outputNames[0]].data as Float32Array;
  // Finding nobody at all is left to the live mask.
  return usableMatte(mask, mw, mh) && mask.some((v) => v >= 0.05) ? resize(mask, mw, mh, w, h) : null;
}

/** Marks the room that can be reached from the picture's border without crossing the visitor. */
function roomFromBorder(alpha: Float32Array, w: number, h: number) {
  const open = new Uint8Array(w * h);
  const stack: number[] = [];
  const visit = (i: number) => {
    if (open[i] || alpha[i] >= 0.5) return;
    open[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
  return open;
}

/**
 * Clears what the model takes for a visitor and is not: scraps that float on
 * their own, like leaves in front of the lens, and slivers of furniture that
 * stick to an arm. Both are places where the live mask never saw anyone. A hand
 * it missed stays, because it has the colour of skin, and so does a wide hat.
 */
function dropScraps(alpha: Float32Array, live: Float32Array, { data, width: w, height: h }: Picture) {
  const near = resize(boxMean(live, ROUGH, ROUGH, 3), ROUGH, ROUGH, w, h);
  const piece = new Int32Array(w * h);
  /** Goes through the connected pieces of `part` and clears those that `judge` turns down. */
  const sweep = (part: Uint8Array, judge: (size: number, known: number, skin: number) => boolean) => {
    for (let start = 0; start < part.length; start++) {
      if (!part[start]) continue;
      let count = 0;
      let known = 0;
      let skin = 0;
      piece[count++] = start;
      part[start] = 0;
      for (let at = 0; at < count; at++) {
        const i = piece[at];
        const x = i % w;
        for (const next of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (next < 0 || next >= part.length || !part[next]) continue;
          part[next] = 0;
          piece[count++] = next;
        }
        if (near[i] > 0.3) known++;
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        if (r > 45 && r - g > r * 0.13 && g > data[i * 4 + 2] * 0.9) skin++;
      }
      if (judge(count / part.length, known / count, skin / count)) for (let at = 0; at < count; at++) alpha[piece[at]] = 0;
    }
  };
  sweep(Uint8Array.from(alpha, (v, i) => (v >= 0.06 && near[i] < 0.12 ? 1 : 0)), (size, _, skin) => size < 0.015 && skin < 0.4);
  sweep(Uint8Array.from(alpha, (v) => (v >= 0.06 ? 1 : 0)), (size, known, skin) => size < 0.004 || (size < 0.12 && known < 0.05 && skin < 0.4));
}

/**
 * White clothes in front of a white wall: the model takes pieces of wall for
 * clothes. A piece the live mask never saw goes if it has the colour of the
 * room around it. A hand the live mask missed has not, and stays.
 */
function dropWall(found: Float32Array, live: Float32Array, full: Picture) {
  const { width: w, height: h } = full;
  const gw = 176;
  const gh = Math.max(8, Math.round((gw * h) / w));
  const { data } = shrinkPicture(full, gw, gh);
  const claimed = resize(found, w, h, gw, gh);
  const seen = resize(live, ROUGH, ROUGH, gw, gh);
  const around = boxMean(seen, gw, gh, 3);
  const room = claimed.map((v, i) => (v < 0.1 && around[i] < 0.1 ? 1 : 1e-5));
  const weight = boxMean(room, gw, gh, 30);
  const off = new Float32Array(gw * gh);
  for (let c = 0; c < 3; c++) {
    const near = boxMean(room.map((v, i) => v * data[i * 4 + c]), gw, gh, 30);
    for (let i = 0; i < off.length; i++) off[i] = Math.max(off[i], Math.abs(data[i * 4 + c] - near[i] / weight[i]));
  }
  const calmOff = boxMean(off, gw, gh, 1);
  const wall = calmOff.map((v, i) => Math.min(1, Math.max(0, (22 - v) / 8)) * Math.min(1, Math.max(0, (0.6 - seen[i]) / 0.3)));
  const drop = resize(wall, gw, gh, w, h);
  for (let i = 0; i < found.length; i++) found[i] *= 1 - drop[i];
}

/** Whether a gap in a row has the colour of what is on both sides of it. Between an arm and a waist the room shows through. */
function sameCloth(data: Uint8ClampedArray, from: number, to: number) {
  const mean = (a: number, b: number) => [0, 1, 2].map((c) => {
    let sum = 0;
    for (let i = a; i < b; i++) sum += data[i * 4 + c];
    return sum / (b - a);
  });
  const gap = mean(from, to);
  const far = (side: number[]) => side.reduce((sum, v, c) => sum + Math.abs(v - gap[c]), 0);
  return far(mean(Math.max(0, from - 4), from)) < 75 && far(mean(to, to + 4)) < 75;
}

async function fineEdge(full: Picture, rough: Uint8ClampedArray, { black, gain, noise }: Reading) {
  const { width: w, height: h } = full;
  // Where the live mask is sure of a person, and so is everything around it.
  const sure = Float32Array.from(rough, (v) => (v > 230 ? 1 : 0));
  const core = resize(boxMean(sure, ROUGH, ROUGH, 9), ROUGH, ROUGH, w, h);
  const lost = (found: Float32Array) => {
    let body = 1;
    let gone = 0;
    for (let i = 0; i < found.length; i += 7) {
      if (core[i] < 0.98) continue;
      body++;
      if (found[i] < 0.4) gone++;
    }
    return gone / body;
  };
  const grainy = noise > 0.9;
  let found = await matte(full, { smooth: grainy ? 1 : 0, area: grainy ? 0.6 : 1, black: 0, gain: 1 });
  if (!found) return null;
  // A piece of the visitor seems to be missing. A calmer, brighter picture shows whether it really is one.
  if (lost(found) > 0.01) {
    const second = await matte(full, { smooth: grainy ? 2 : 1, area: 0.6, black, gain: Math.max(1.1, gain) });
    if (second && lost(second) < lost(found) * 0.5) found = found.map((v, i) => Math.max(v, second[i]));
  }
  // Now and then the model finds hardly anything. Then the live edge has to do.
  if (lost(found) > 0.35) return null;
  const live = Float32Array.from(rough, (v) => v / 255);
  if (!agreesWithLive(found, resize(live, ROUGH, ROUGH, w, h))) return null;
  dropWall(found, live, full);
  const alpha = followEdges(found, full, full, { radius: 2, epsilon: 0.0004, low: 0.12, high: 0.92 });
  // The matte is drawn finely but can leave a hole in dark clothes. A hole has
  // person all around it, and the live mask is sure of a person there too.
  const open = roomFromBorder(alpha, w, h);
  for (let i = 0; i < alpha.length; i++) if (!open[i]) alpha[i] = Math.max(alpha[i], Math.min(1, (core[i] - 0.95) * 20));
  // Clothes go on below the picture, so towards its lower edge the live mask may close a gap that is open there.
  const likely = resize(boxMean(live, ROUGH, ROUGH, 1), ROUGH, ROUGH, w, h);
  for (let y = Math.floor(h * 0.6); y < h; y++) {
    const low = Math.min(1, (y / h - 0.6) / 0.15);
    for (let i = y * w; i < (y + 1) * w; i++) alpha[i] = Math.max(alpha[i], Math.min(1, Math.max(0, (likely[i] - 0.6) * 4)) * low);
    // A narrow gap between two pieces of the same clothes, where the live mask at least suspects a person.
    if (y < h * 0.75) continue;
    for (let x = 1, from = -1, guess = 0; x < w; x++) {
      const i = y * w + x;
      if (alpha[i] < 0.9) {
        if (alpha[i - 1] >= 0.9) {
          from = i;
          guess = 0;
        }
        guess += likely[i];
      } else if (from >= 0) {
        if (i - from < w * 0.2 && guess > (i - from) * 0.25 && sameCloth(full.data, from, i)) alpha.fill(1, from, i);
        from = -1;
      }
    }
  }
  dropScraps(alpha, live, full);
  trimSpill(alpha, full.data, w);
  return alpha;
}

/** The last frame developed from the same roll, to keep the edge calm from one frame to the next. */
let last: { roll: string; width: number; data: Uint8ClampedArray; alpha: Float32Array } | null = null;

/** Where nothing moved, the edge must not move either. */
function calm(alpha: Float32Array, { data, width: w, height: h }: Picture, roll: string) {
  if (last?.roll === roll && last.width === w && last.data.length === data.length) {
    const before = last;
    const change = new Float32Array(w * h);
    for (let i = 0; i < change.length; i++) {
      const k = i * 4;
      change[i] = Math.abs(data[k] - before.data[k]) + Math.abs(data[k + 1] - before.data[k + 1]) + Math.abs(data[k + 2] - before.data[k + 2]);
    }
    const near = boxMean(change, w, h, 2);
    for (let i = 0; i < alpha.length; i++) {
      const still = 1 - near[i] / 36;
      const jump = before.alpha[i] - alpha[i];
      // A white sleeve passing a white door changes no colour, but the edge did move. Then the new one counts.
      if (still > 0) alpha[i] += jump * still * Math.min(0.7, Math.max(0, 1 - Math.abs(jump) * 2));
    }
  }
  last = { roll, width: w, data: data.slice(), alpha: alpha.slice() };
}

const scenes: (Scene & { deep: Deep })[] = [];

async function develop({ id, roll, picture, width, height, rough, reading, head, quick }: DevelopJob) {
  // Loading the model says nothing about how fast this device is.
  if (!quick) await model().catch(() => {});
  const started = performance.now();
  const scene = scenes.find((item) => item.width === width && item.height === height);
  if (!scene) throw new Error("No backdrop for this size");
  const full = new ImageData(new Uint8ClampedArray(picture), width, height);
  let alpha: Float32Array | null = null;
  if (!quick) {
    alpha = await fineEdge(full, rough, reading).catch(() => {
      scope.postMessage({ problem: "model" });
      return null;
    });
  }
  if (!alpha || !usableMatte(alpha, width, height)) alpha = quickEdge(rough, ROUGH, full, 255);
  calm(alpha, full, roll);
  if (!usableMatte(alpha, width, height)) throw new Error("Invalid matte");
  liftOut(full, alpha);
  const flipped = standBoth(full, scene, reading, head).flipped.data.buffer as ArrayBuffer;
  scope.postMessage({ id, picture, flipped, time: performance.now() - started }, [picture, flipped]);
}

// The runtime takes one picture at a time.
let queue: Promise<unknown> = Promise.resolve();
scope.onmessage = ({ data }) => {
  if (data === "warm") {
    model().catch(() => {});
    return;
  }
  if ("model" in data) {
    supply(data.model);
    return;
  }
  if ("scene" in data) {
    const { width, height } = data.scene;
    const at = scenes.findIndex((item) => item.width === width && item.height === height);
    if (at >= 0) scenes.splice(at, 1);
    scenes.push(data.scene);
    return;
  }
  queue = queue.then(() => develop(data)).catch(() => scope.postMessage({ problem: "job", id: data.id }));
};
