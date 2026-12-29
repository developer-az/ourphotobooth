import type { ImageSegmenter } from "@mediapipe/tasks-vision";

/**
 * Finds the person in a frame, on this device. The runtime and the model are
 * both served from /mediapipe on this site.
 */
let pending: Promise<ImageSegmenter> | null = null;

/** MediaPipe accepts a URL for its runtime. Count received bytes before handing it the local blob. */
async function runtime(url: string, progress: (kb: number) => void) {
  const stop = new AbortController();
  let timeout: ReturnType<typeof setTimeout>;
  const reset = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => stop.abort(), 30_000);
  };
  reset();
  try {
    const response = await fetch(url, { signal: stop.signal });
    if (!response.ok || !response.body) throw new Error("Could not load cut-out runtime");
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      reset();
      chunks.push(value);
      bytes += value.length;
      progress(Math.round(bytes / 1024));
    }
    return URL.createObjectURL(new Blob(chunks, { type: "application/wasm" }));
  } finally {
    clearTimeout(timeout!);
  }
}

export function loadSegmenter(progress: (kb: number) => void) {
  pending ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const wasmBinaryPath = await runtime(files.wasmBinaryPath, progress);
    try {
      return await ImageSegmenter.createFromOptions({ ...files, wasmBinaryPath }, {
        // The CPU path costs about the same as the GPU one for this small model
        // and behaves the same on every phone.
        baseOptions: { modelAssetPath: "/mediapipe/selfie_segmenter.tflite", delegate: "CPU" },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } finally {
      URL.revokeObjectURL(wasmBinaryPath);
    }
  })();
  const loading = pending;
  loading.catch(() => {
    if (pending === loading) pending = null;
  });
  return pending;
}

export function releaseSegmenter() {
  const closing = pending;
  pending = null;
  closing?.then((segmenter) => segmenter.close()).catch(() => {});
}
