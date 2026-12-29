"use client";

import { useRef } from "react";
import type { Layout } from "@/lib/layouts";
import { stickerBox, stickerById, type PlacedSticker } from "@/lib/stickers";
import styles from "./StickerLayer.module.css";

const LIMITS = [60, 900];
const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

/**
 * Invisible handles over the print. The stickers themselves are painted by the
 * print renderer; this layer only knows where they are.
 */
export default function StickerLayer({ layout, stickers, selected, onSelect, onChange, onRemove }: {
  layout: Layout;
  stickers: PlacedSticker[];
  selected: number | null;
  onSelect: (key: number | null) => void;
  onChange: (sticker: PlacedSticker) => void;
  onRemove: (key: number) => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: "move" | "size"; x: number; y: number; from: PlacedSticker } | null>(null);

  const point = (event: React.PointerEvent) => {
    const box = area.current!.getBoundingClientRect();
    const scale = layout.width / box.width;
    return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
  };

  const grab = (mode: "move" | "size", sticker: PlacedSticker) => (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { mode, ...point(event), from: sticker };
    onSelect(sticker.key);
  };

  const pull = (event: React.PointerEvent) => {
    const held = drag.current;
    if (!held) return;
    const { x, y } = point(event);
    const { from } = held;
    if (held.mode === "move") {
      onChange({ ...from, x: clamp(from.x + x - held.x, 0, layout.width), y: clamp(from.y + y - held.y, 0, layout.height) });
      return;
    }
    const before = Math.hypot(held.x - from.x, held.y - from.y) || 1;
    const after = Math.hypot(x - from.x, y - from.y);
    let turn = from.turn + Math.atan2(y - from.y, x - from.x) - Math.atan2(held.y - from.y, held.x - from.x);
    if (Math.abs(turn) < 0.06) turn = 0;
    onChange({ ...from, size: clamp((from.size * after) / before, LIMITS[0], LIMITS[1]), turn });
  };

  const drop = () => {
    drag.current = null;
  };

  const keys = (sticker: PlacedSticker) => (event: React.KeyboardEvent) => {
    const step = event.shiftKey ? 40 : 10;
    const change: Partial<PlacedSticker> | undefined = {
      ArrowLeft: { x: clamp(sticker.x - step, 0, layout.width) },
      ArrowRight: { x: clamp(sticker.x + step, 0, layout.width) },
      ArrowUp: { y: clamp(sticker.y - step, 0, layout.height) },
      ArrowDown: { y: clamp(sticker.y + step, 0, layout.height) },
      "+": { size: clamp(sticker.size * 1.1, LIMITS[0], LIMITS[1]) },
      "=": { size: clamp(sticker.size * 1.1, LIMITS[0], LIMITS[1]) },
      "-": { size: clamp(sticker.size / 1.1, LIMITS[0], LIMITS[1]) },
      "[": { turn: sticker.turn - 0.1 },
      "]": { turn: sticker.turn + 0.1 },
    }[event.key];
    if (change) {
      event.preventDefault();
      onChange({ ...sticker, ...change });
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove(sticker.key);
    } else if (event.key === "Escape") onSelect(null);
  };

  return (
    <div ref={area} className={styles.layer} onPointerDown={() => onSelect(null)}>
      {stickers.map((sticker) => {
        const box = stickerBox(sticker);
        const name = stickerById(sticker.id).name;
        const on = sticker.key === selected;
        return (
          <div key={sticker.key} className={styles.sticker} data-on={on || undefined} style={{
            left: `${(sticker.x / layout.width) * 100}%`,
            top: `${(sticker.y / layout.height) * 100}%`,
            width: `${(box.w / layout.width) * 100}%`,
            aspectRatio: `${box.w} / ${box.h}`,
            transform: `translate(-50%, -50%) rotate(${sticker.turn}rad)`,
          }}>
            <button type="button" className={styles.body} onPointerDown={grab("move", sticker)} onPointerMove={pull} onPointerUp={drop}
              onPointerCancel={drop} onFocus={() => onSelect(sticker.key)} onKeyDown={keys(sticker)}
              aria-label={`${name}. Arrow keys move, plus and minus resize, square brackets turn, Delete removes.`} />
            {on && (
              <>
                <button type="button" className={`${styles.handle} ${styles.remove}`} onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => onRemove(sticker.key)} aria-label={`Remove ${name}`}>
                  <svg viewBox="0 0 16 16" width="12" height="12" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
                </button>
                <span className={`${styles.handle} ${styles.size}`} onPointerDown={grab("size", sticker)} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop} aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="13" height="13" stroke="currentColor" strokeWidth="1.8" fill="none"><path d="M3 8V3h5M13 8v5H8M3.5 3.5l9 9" /></svg>
                </span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
