import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import { followEdges, liftOut, resize } from "./cutout";
import { boxMean } from "./filters";

/** One photo to finish: the plain camera picture and the live view's rough mask of it. */
export interface MatteJob {
  id: number;
  picture: ArrayBuffer;
  width: number;
  height: number;
  rough: Float32Array;
  roughSize: number;
}

export type MatteReply = { id: number; picture: ArrayBuffer; alpha: Float32Array } | { error: string };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<MatteJob>) => void;
  postMessage: (message: MatteReply, transfer?: Transferable[]) => void;
};

// More threads need cross-origin isolation, which this site does not ask for.
env.wasm.numThreads = 1;
const session = InferenceSession.create(new URL("/matte/modnet.onnx", self.location.origin).href, { executionProviders: ["wasm"] });

const fail = (error: unknown) => scope.postMessage({ error: String(error) });
session.catch(fail);

/** The model takes any size in steps of 32. This keeps its work the same for every print shape. */
function inputSize(w: number, h: number) {
  const k = Math.sqrt((384 * 512) / (w * h));
  return { mw: Math.round((w * k) / 32) * 32, mh: Math.round((h * k) / 32) * 32 };
}

async function matte(data: Uint8ClampedArray, w: number, h: number) {
  const { mw, mh } = inputSize(w, h);
  const input = new Float32Array(3 * mw * mh);
  const plane = new Float32Array(w * h);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < plane.length; i++) plane[i] = data[i * 4 + c] / 127.5 - 1;
    input.set(resize(plane, w, h, mw, mh), c * mw * mh);
  }
  const model = await session;
  const result = await model.run({ [model.inputNames[0]]: new Tensor("float32", input, [1, 3, mh, mw]) });
  return resize(result[model.outputNames[0]].data as Float32Array, mw, mh, w, h);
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

async function finish({ id, picture, width: w, height: h, rough, roughSize }: MatteJob) {
  const data = new Uint8ClampedArray(picture);
  const found = await matte(data, w, h);
  const full = { data, width: w, height: h };
  const alpha = followEdges(found, full, full, { radius: 2, epsilon: 0.0004, low: 0.12, high: 0.92 });

  // The matte is drawn finely but can leave a hole in dark clothes. A hole has
  // person all around it, and the live mask is sure of a person there too.
  const sure = rough.map((v) => (v > 0.9 ? 1 : 0));
  const core = resize(boxMean(sure, roughSize, roughSize, 9), roughSize, roughSize, w, h);
  const open = roomFromBorder(alpha, w, h);
  for (let i = 0; i < alpha.length; i++) if (!open[i]) alpha[i] = Math.max(alpha[i], Math.min(1, (core[i] - 0.95) * 20));

  liftOut(full, alpha);
  scope.postMessage({ id, picture, alpha }, [picture, alpha.buffer as ArrayBuffer]);
}

// The runtime takes one picture at a time.
let queue = Promise.resolve();
scope.onmessage = ({ data }) => {
  queue = queue.then(() => finish(data)).catch(fail);
};
