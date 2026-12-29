import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { followEdges, liftOut, quickEdge, resize, type Picture } from "./cutout";
import { boxMean } from "./filters";
import { stand, type Reading, type Scene } from "./light";

/** One plain camera frame. `rough` is the live view's mask of it, or null where no cut-out ran. */
export interface Take {
  picture: ImageData;
  rough: Uint8ClampedArray<ArrayBuffer> | null;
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
  /** Use the live edge: the fine one does not run on this device. */
  quick: boolean;
}

export type DevelopOrder = { scene: Scene } | DevelopJob;
export type DevelopReply = { id: number; picture: ArrayBuffer; time: number } | { problem: "model" } | { problem: "job"; id: number };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<DevelopOrder>) => void;
  postMessage: (message: DevelopReply, transfer?: Transferable[]) => void;
};

const ROUGH = 256;

// Several threads need cross-origin isolation, which this site asks for. Browsers without it get one.
env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)) : 1;
let session: Promise<InferenceSession> | null = null;
const model = () => {
  session ??= InferenceSession.create(new URL("/matte/modnet.onnx", self.location.origin).href, { executionProviders: ["wasm"] });
  return session;
};

/** The model takes any size in steps of 32. This keeps its work the same for every print shape. */
function inputSize(w: number, h: number) {
  const k = Math.sqrt((384 * 512) / (w * h));
  return { mw: Math.round((w * k) / 32) * 32, mh: Math.round((h * k) / 32) * 32 };
}

async function matte({ data, width: w, height: h }: Picture, black: number, gain: number) {
  const { mw, mh } = inputSize(w, h);
  const input = new Float32Array(3 * mw * mh);
  const plane = new Float32Array(w * h);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < plane.length; i++) plane[i] = Math.min(1, ((data[i * 4 + c] - black) * gain) / 127.5 - 1);
    input.set(resize(plane, w, h, mw, mh), c * mw * mh);
  }
  const net = await model();
  const result = await net.run({ [net.inputNames[0]]: new Tensor("float32", input, [1, 3, mh, mw]) });
  return resize(result[net.outputNames[0]].data as Float32Array, mw, mh, w, h);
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

async function fineEdge(full: Picture, rough: Uint8ClampedArray, { black, gain }: Reading) {
  const { width: w, height: h } = full;
  // Where the live mask is sure of a person, and so is everything around it.
  const sure = Float32Array.from(rough, (v) => (v > 230 ? 1 : 0));
  const core = resize(boxMean(sure, ROUGH, ROUGH, 9), ROUGH, ROUGH, w, h);
  const misses = (found: Float32Array) => {
    let body = 0;
    let lost = 0;
    for (let i = 0; i < found.length; i += 7) {
      if (core[i] < 0.98) continue;
      body++;
      if (found[i] < 0.4) lost++;
    }
    return lost > body * 0.35;
  };
  let found = await matte(full, 0, 1);
  // In a dim room the model can miss half the visitor. A brighter copy of the picture helps. If not, the live edge has to do.
  if (misses(found)) found = await matte(full, black, Math.max(1.3, gain * 1.25));
  if (misses(found)) return null;
  const alpha = followEdges(found, full, full, { radius: 2, epsilon: 0.0004, low: 0.12, high: 0.92 });
  // The matte is drawn finely but can leave a hole in dark clothes. A hole has
  // person all around it, and the live mask is sure of a person there too.
  const open = roomFromBorder(alpha, w, h);
  for (let i = 0; i < alpha.length; i++) if (!open[i]) alpha[i] = Math.max(alpha[i], Math.min(1, (core[i] - 0.95) * 20));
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
      if (still > 0) alpha[i] += (before.alpha[i] - alpha[i]) * 0.6 * still;
    }
  }
  last = { roll, width: w, data: data.slice(), alpha: alpha.slice() };
}

const scenes: Scene[] = [];

async function develop({ id, roll, picture, width, height, rough, reading, quick }: DevelopJob) {
  const started = performance.now();
  const scene = scenes.find((item) => item.width === width && item.height === height);
  if (!scene) throw new Error("No backdrop for this size");
  const full = { data: new Uint8ClampedArray(picture), width, height };
  let alpha: Float32Array | null = null;
  if (!quick) {
    alpha = await fineEdge(full, rough, reading).catch(() => {
      scope.postMessage({ problem: "model" });
      return null;
    });
  }
  alpha ??= quickEdge(rough, ROUGH, full, 255);
  calm(alpha, full, roll);
  liftOut(full, alpha);
  stand(full, scene, reading, full.data);
  scope.postMessage({ id, picture, time: performance.now() - started }, [picture]);
}

// The runtime takes one picture at a time.
let queue: Promise<unknown> = Promise.resolve();
scope.onmessage = ({ data }) => {
  if ("scene" in data) {
    const { width, height } = data.scene;
    const at = scenes.findIndex((item) => item.width === width && item.height === height);
    if (at >= 0) scenes.splice(at, 1);
    scenes.push(data.scene);
    return;
  }
  queue = queue.then(() => develop(data)).catch(() => scope.postMessage({ problem: "job", id: data.id }));
};
