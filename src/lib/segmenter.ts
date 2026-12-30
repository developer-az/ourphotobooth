import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { download } from "./download";

/**
 * Finds the person in a frame, on this device. The runtime and the model are
 * both served from /mediapipe on this site.
 */
let pending: Promise<ImageSegmenter> | null = null;

export function loadSegmenter(progress: (kb: number) => void) {
  pending ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    const [loader, runtime, model] = await Promise.all([
      download(files.wasmLoaderPath),
      download(files.wasmBinaryPath, {}, progress),
      download("/mediapipe/selfie_segmenter.tflite"),
    ]);
    const wasmLoaderPath = URL.createObjectURL(loader);
    const wasmBinaryPath = URL.createObjectURL(runtime);
    try {
      return await ImageSegmenter.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
        // The CPU path costs about the same as the GPU one for this small model
        // and behaves the same on every phone.
        baseOptions: { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate: "CPU" },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } finally {
      URL.revokeObjectURL(wasmLoaderPath);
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
