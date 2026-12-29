import type { ImageSegmenter } from "@mediapipe/tasks-vision";

/**
 * Finds the person in a frame, on this device. The runtime and the model are
 * both served from /mediapipe on this site.
 */
let pending: Promise<ImageSegmenter> | null = null;

export function loadSegmenter() {
  pending ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    return ImageSegmenter.createFromOptions(files, {
      // The CPU path costs about the same as the GPU one for this small model
      // and behaves the same on every phone.
      baseOptions: { modelAssetPath: "/mediapipe/selfie_segmenter.tflite", delegate: "CPU" },
      runningMode: "VIDEO",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  })();
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

export function releaseSegmenter() {
  const closing = pending;
  pending = null;
  closing?.then((segmenter) => segmenter.close()).catch(() => {});
}
