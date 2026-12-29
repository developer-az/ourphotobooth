import { frameById, type FrameId } from "./frames";
import type { LayoutId } from "./layouts";

export interface SheetJob {
  id: number;
  frame: FrameId;
  layout: LayoutId;
  grade: number;
}

/** Without `under`, the page has to paint this one itself. */
export interface SheetReply {
  id: number;
  under: ImageBitmap | null;
  over: ImageBitmap | null;
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<SheetJob>) => void;
  postMessage: (message: SheetReply, transfer?: Transferable[]) => void;
};

const bitmap = (canvas: HTMLCanvasElement) => (canvas as unknown as OffscreenCanvas).transferToImageBitmap();

scope.onmessage = ({ data: { id, frame, layout, grade } }) => {
  try {
    const art = frameById(frame);
    const plan = art.plan(layout);
    const under = bitmap(art.under(plan, grade));
    const top = art.over?.(plan, grade);
    const over = top ? bitmap(top) : null;
    scope.postMessage({ id, under, over }, over ? [under, over] : [under]);
  } catch {
    scope.postMessage({ id, under: null, over: null });
  }
};
