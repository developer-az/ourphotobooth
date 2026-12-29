import { frameById, type FrameId } from "./frames";
import type { LayoutId } from "./layouts";
import type { SheetJob, SheetReply } from "./sheet.worker";

/**
 * The material of a frame, ready to lay photos on. Working out a sheet of paper
 * takes a quarter of a second and four times that on a phone, so it happens once,
 * in a worker, and is kept.
 */
export interface Sheet {
  under: HTMLCanvasElement | ImageBitmap;
  over: HTMLCanvasElement | ImageBitmap | null;
}

/** Output pixels per print pixel. The visitor's own print always uses 1, so the preview and the file show the same paper. */
export type Grade = 1 | 0.5 | 0.25 | 0.125;
export const gradeFor = (scale: number): Grade => (scale <= 0.125 ? 0.125 : scale <= 0.25 ? 0.25 : scale <= 0.55 ? 0.5 : 1);

/** Full sheets take 9 to 17 MB each, so only the last few stay. */
const KEEP = 4;

const jobs = new Map<string, Promise<Sheet>>();
const ready = new Map<string, Sheet>();
const waiting = new Map<number, (sheet: Sheet | null) => void>();
let worker: Worker | null = null;
let broken = false;
let count = 0;

const keyOf = (frame: FrameId, layout: LayoutId, grade: Grade) => `${grade}/${frame}-${layout}`;

function giveUp() {
  broken = true;
  worker?.terminate();
  worker = null;
  for (const done of [...waiting.values()]) done(null);
  waiting.clear();
}

function inWorker(frame: FrameId, layout: LayoutId, grade: Grade) {
  return new Promise<Sheet | null>((resolve) => {
    if (broken || typeof OffscreenCanvas === "undefined") return resolve(null);
    try {
      if (!worker) {
        worker = new Worker(new URL("./sheet.worker.ts", import.meta.url));
        worker.onmessage = ({ data }: MessageEvent<SheetReply>) => {
          const done = waiting.get(data.id);
          waiting.delete(data.id);
          done?.(data.under ? { under: data.under, over: data.over } : null);
        };
        worker.onerror = giveUp;
      }
      const id = ++count;
      waiting.set(id, resolve);
      worker.postMessage({ id, frame, layout, grade } satisfies SheetJob);
    } catch {
      giveUp();
      resolve(null);
    }
  });
}

export function loadSheet(frame: FrameId, layout: LayoutId, grade: Grade) {
  const key = keyOf(frame, layout, grade);
  const known = jobs.get(key);
  if (known) return known;
  const job = inWorker(frame, layout, grade).then((made) => {
    // Without a worker the page does it itself.
    const art = frameById(frame);
    const plan = art.plan(layout);
    const sheet = made ?? { under: art.under(plan, grade), over: art.over?.(plan, grade) ?? null };
    if (jobs.get(key) === job) ready.set(key, sheet);
    for (const old of [...ready.keys()].filter((name) => name.startsWith("1/")).slice(0, -KEEP)) {
      ready.delete(old);
      jobs.delete(old);
    }
    return sheet;
  });
  jobs.set(key, job);
  return job;
}

/** The sheet if it is there already, or else a coarser or finer one to show meanwhile. */
export function sheetAtHand(frame: FrameId, layout: LayoutId, grade: Grade) {
  for (const g of [grade, 1, 0.5, 0.25, 0.125] as const) {
    const sheet = ready.get(keyOf(frame, layout, g));
    if (sheet) return sheet;
  }
}

export function clearSheets() {
  worker?.terminate();
  worker = null;
  for (const done of [...waiting.values()]) done(null);
  waiting.clear();
  jobs.clear();
  ready.clear();
}
