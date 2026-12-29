import { applyPalette, GIFEncoder, quantize } from "gifenc";

export interface GifJob {
  frames: ArrayBuffer[];
  /** Order to play the frames in. */
  order: number[];
  width: number;
  height: number;
  delay: number;
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<GifJob>) => void;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

scope.onmessage = ({ data }) => {
  const gif = GIFEncoder();
  const encoded = data.frames.map((buffer, i) => {
    const pixels = new Uint8ClampedArray(buffer);
    const palette = quantize(pixels, 256, { format: "rgb565" });
    const indexed = applyPalette(pixels, palette, "rgb565");
    scope.postMessage({ progress: (i + 1) / data.frames.length });
    return { palette, indexed };
  });
  for (const i of data.order) {
    gif.writeFrame(encoded[i].indexed, data.width, data.height, { palette: encoded[i].palette, delay: data.delay, repeat: 0 });
  }
  gif.finish();
  const bytes = gif.bytes();
  scope.postMessage({ bytes }, [bytes.buffer]);
};
