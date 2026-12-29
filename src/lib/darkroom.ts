import type { BoothId } from "./booths";
import { liftOut, mirrored, quickEdge } from "./cutout";
import { standBoth, type Deep, type Pair } from "./depth";
import type { DevelopJob, DevelopOrder, DevelopReply, Take } from "./develop.worker";
import type { Reading, Scene } from "./light";
import { loadRoom, sceneOf } from "./rooms";
import { usableMatte } from "./matte";
import { loadModnet } from "./modnet";

interface Frame extends Take {
  flipped?: ImageData;
  done: boolean;
}

/** The moments before one cut, oldest first, without the cut itself. */
interface Roll {
  frames: Frame[];
  reading: Reading | null;
}

/** How long the whole moving print may take to develop before it gets fewer frames, or the live edge. */
const PATIENCE = 45_000;

/** How the frames of this visit are developed. Decided once, so every cut of a print moves alike. */
interface Plan {
  every: 1 | 2;
  quick: boolean;
}

/**
 * Develops what the booth took, in the background and on this device. Photos
 * come first, during the shoot. The frames of the moving print follow once cuts
 * are picked, only for those cuts, and each takes the place of its raw frame, so
 * the memory never grows past what the shoot left behind.
 *
 * MODNet draws the edges. Where it does not load, everything keeps the live edge.
 */
export class Darkroom {
  private worker: Worker | null = null;
  private model: Promise<ArrayBuffer | null> | null = null;
  private broken = false;
  private quick = false;
  private scenes: (Scene & { deep: Deep })[] = [];
  private readonly rolls = new Map<number, Roll>();
  private readonly waiting = new Map<number, (pair: { picture: ArrayBuffer; flipped: ArrayBuffer } | null) => void>();
  private readonly watching = new Set<() => void>();
  private wanted: number[] = [];
  private plan: Plan | null = null;
  private count = 0;
  /** Milliseconds one picture takes on this device. */
  private pace = 0;
  private busy = false;
  private visits = 0;
  private shooting = false;
  private ownRoom = false;

  /** Fetches the booth and cuts its background to size, for photos and for moving frames. Null for the visitor's own room. */
  async open(booth: BoothId, w: number, h: number, moving: number) {
    this.shooting = true;
    this.plan = null;
    const visit = ++this.visits;
    this.ownRoom = booth === "own";
    if (booth === "own") return null;
    const room = await loadRoom(booth);
    if (visit !== this.visits) return null;
    const full = sceneOf(room, Math.round(w), Math.round(h));
    // Rounded from the rounded photo, as the studio does. One pixel off, and the frames find no room.
    this.scenes = moving === 1 ? [full] : [full, sceneOf(room, Math.round(full.width * moving), Math.round(full.height * moving))];
    for (const scene of this.scenes) this.send({ scene });
    return { full, half: sceneOf(room, Math.floor(full.width / 2), Math.floor(full.height / 2)) };
  }

  /** Loads the model, so the first photo does not have to wait for it. */
  warm() {
    this.send("warm");
  }

  /** The shoot is over. */
  shut() {
    this.shooting = false;
    this.tidy();
  }

  /** The model only takes up memory while there is something to develop. */
  private tidy() {
    if (this.shooting || this.busy || this.waiting.size) return;
    this.worker?.terminate();
    this.worker = null;
  }

  private send(order: DevelopOrder) {
    if (this.broken) return;
    if (!this.worker) {
      const job = order !== "warm" && "id" in order;
      if (!job && !this.shooting) return;
      try {
        this.worker = new Worker(new URL("./develop.worker.ts", import.meta.url));
      } catch {
        this.broken = true;
        if (job) this.settle(order.id, null);
        return;
      }
      const worker = this.worker;
      worker.onmessage = async ({ data }: MessageEvent<DevelopReply>) => {
        if (data === "model") {
          // Workers can restart between stills and GIFs. Keep one copy for this visit even without storage.
          this.model ??= loadModnet().catch(() => null);
          const model = await this.model;
          if (this.worker === worker) worker.postMessage({ model } satisfies DevelopOrder);
          return;
        }
        if ("problem" in data) {
          if (data.problem === "model") this.quick = true;
          else this.settle(data.id, null);
          return;
        }
        this.pace = this.pace ? this.pace * 0.6 + data.time * 0.4 : data.time;
        this.settle(data.id, data);
      };
      this.worker.onerror = () => {
        this.broken = true;
        this.worker?.terminate();
        this.worker = null;
        for (const id of [...this.waiting.keys()]) this.settle(id, null);
      };
      if (job) for (const scene of this.scenes) this.worker.postMessage({ scene } satisfies DevelopOrder);
    }
    this.worker.postMessage(order);
  }

  private settle(id: number, pair: { picture: ArrayBuffer; flipped: ArrayBuffer } | null) {
    const done = this.waiting.get(id);
    this.waiting.delete(id);
    done?.(pair);
  }

  private develop(roll: string, { picture, rough, head }: Take, reading: Reading, quick: boolean) {
    return new Promise<Pair | null>((resolve) => {
      if (this.broken || !rough) return resolve(null);
      const { width, height } = picture;
      const job: DevelopJob = { id: ++this.count, roll, picture: picture.data.buffer as ArrayBuffer, width, height, rough, reading, head, quick };
      this.waiting.set(job.id, (done) => {
        const image = (bytes: ArrayBuffer) => new ImageData(new Uint8ClampedArray(bytes), width, height);
        resolve(done && { picture: image(done.picture), flipped: image(done.flipped) });
      });
      this.send(job);
    });
  }

  /** The same photo with its fine edge, or null if it has to keep the one it had on screen. */
  still(id: number, take: Take, reading: Reading) {
    return this.quick ? Promise.resolve(null) : this.develop(`still ${id}`, take, reading, false);
  }

  /** Keeps the moments before a cut. Without a reading there was no cut-out, and they are done as they are. */
  keep(id: number, takes: Take[], reading: Reading | null) {
    if (!this.ownRoom && (!reading || takes.some((take) => !take.rough))) throw new Error("Missing live matte");
    this.rolls.set(id, { reading, frames: takes.map((take) => ({ ...take, done: this.ownRoom })) });
  }

  /** Lets go of every cut that is not in the list. */
  only(ids: number[]) {
    for (const id of this.rolls.keys()) if (!ids.includes(id)) this.rolls.delete(id);
    this.wanted = this.wanted.filter((id) => ids.includes(id));
  }

  /** The cuts that go on the print. Their frames are developed now, in this order. */
  want(ids: number[]) {
    this.wanted = ids;
    void this.run();
  }

  /** The frames that go in the moving print. The last one before the cut is always among them. */
  private chosen(roll: Roll) {
    return roll.frames.filter((_, i) => (roll.frames.length - 1 - i) % (this.plan?.every ?? 1) === 0);
  }

  private planFor(ids: number[]): Plan {
    const frames = ids.reduce((sum, id) => sum + (this.rolls.get(id)?.frames.length ?? 0), 0);
    if (this.quick) return { every: 1, quick: true };
    if (frames * this.pace < PATIENCE) return { every: 1, quick: false };
    return frames * this.pace < PATIENCE * 2 ? { every: 2, quick: false } : { every: 1, quick: true };
  }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    for (;;) {
      if (!this.wanted.length) break;
      this.plan ??= this.planFor(this.wanted);
      const id = this.wanted.find((item) => {
        const roll = this.rolls.get(item);
        return roll && this.chosen(roll).some((frame) => !frame.done);
      });
      if (id === undefined) break;
      const roll = this.rolls.get(id)!;
      // Backwards from the cut, so each frame can keep the edge of the one next to it.
      const frame = this.chosen(roll).findLast((item) => !item.done)!;
      const { reading } = roll;
      const pair = (await this.develop(`roll ${id}`, frame, reading!, this.plan.quick)) ?? this.byHand(frame, reading!);
      if (pair) Object.assign(frame, { ...pair, rough: null, done: true });
      else roll.frames.splice(roll.frames.indexOf(frame), 1);
      for (const look of this.watching) look();
    }
    this.busy = false;
    this.tidy();
  }

  /** Without a worker, the page itself develops a frame with the live edge. */
  private byHand({ picture, rough, head }: Take, reading: Reading): Pair | null {
    const scene = this.scenes.find((item) => item.width === picture.width && item.height === picture.height);
    if (!scene || !rough) return null;
    const alpha = quickEdge(rough, Math.sqrt(rough.length), picture, 255);
    if (!usableMatte(alpha, picture.width, picture.height)) return null;
    liftOut(picture, alpha);
    return standBoth(picture, scene, reading, head);
  }

  /** The finished moments before each of these cuts. Waits for the ones still in the bath. */
  async moving(ids: number[], flip: boolean, onProgress: (share: number) => void): Promise<ImageData[][]> {
    this.want(ids);
    const count = () => {
      const all = ids.flatMap((id) => (this.rolls.has(id) ? this.chosen(this.rolls.get(id)!) : []));
      const done = all.filter((frame) => frame.done).length;
      onProgress(all.length ? done / all.length : 1);
      return done === all.length;
    };
    await new Promise<void>((resolve) => {
      const look = () => {
        if (!count()) return;
        this.watching.delete(look);
        resolve();
      };
      this.watching.add(look);
      look();
    });
    return ids.map((id) => (this.rolls.has(id) ? this.chosen(this.rolls.get(id)!).map(({ picture, flipped }) => (flip ? (flipped ?? mirrored(picture)) : picture)) : []));
  }

  close() {
    this.model = null;
    this.shooting = false;
    this.worker?.terminate();
    this.worker = null;
    for (const id of [...this.waiting.keys()]) this.settle(id, null);
    this.rolls.clear();
    this.wanted = [];
    this.watching.clear();
  }
}
