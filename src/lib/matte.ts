import type { MatteJob, MatteReply } from "./matte.worker";
import type { Negative } from "./studio";

export interface Lifted {
  person: ImageData;
  alpha: Float32Array;
}

/**
 * Redraws the edge of each photo with a heavier model than a live view can
 * afford. It works in the background, on this device, while the next countdown
 * runs. If it cannot load or fails, every answer is null and the photo keeps the
 * edge it had on screen.
 */
export class Finisher {
  private readonly worker: Worker;
  private readonly waiting = new Map<number, { width: number; height: number; settle: (lifted: Lifted | null) => void }>();
  private count = 0;
  private broken = false;

  constructor() {
    this.worker = new Worker(new URL("./matte.worker.ts", import.meta.url));
    this.worker.onmessage = ({ data }: MessageEvent<MatteReply>) => {
      if ("error" in data) return this.close();
      const job = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      job?.settle({ person: new ImageData(new Uint8ClampedArray(data.picture), job.width, job.height), alpha: data.alpha });
    };
    this.worker.onerror = () => this.close();
  }

  finish({ picture, rough, roughSize }: Negative) {
    return new Promise<Lifted | null>((settle) => {
      if (this.broken) return settle(null);
      const { width, height } = picture;
      const job: MatteJob = { id: ++this.count, picture: picture.data.buffer, width, height, rough, roughSize };
      this.waiting.set(job.id, { width, height, settle });
      this.worker.postMessage(job, [job.picture, rough.buffer as ArrayBuffer]);
    });
  }

  close() {
    this.broken = true;
    this.worker.terminate();
    for (const { settle } of this.waiting.values()) settle(null);
    this.waiting.clear();
  }
}
