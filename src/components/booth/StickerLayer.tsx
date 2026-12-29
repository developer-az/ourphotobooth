"use client";

import { useEffect, useRef, useState } from "react";
import type { Layout } from "@/lib/layouts";
import { stickerBox, stickerById, type PlacedSticker } from "@/lib/stickers";
import styles from "./StickerLayer.module.css";

const LIMITS = [60, 900];
/** Touch area of a handle, in screen pixels. */
const HANDLE = 44;
const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

type Point = { x: number; y: number };
/** Corners of the selection, clockwise from the top left. */
const CORNERS = ["nw", "ne", "se", "sw"] as const;

/** What can be seen of the table, in print pixels, and how many of those go into one screen pixel. */
interface Room {
  left: number;
  right: number;
  top: number;
  bottom: number;
  scale: number;
}

/**
 * The two corners that carry the handles: the side of the sticker where both are
 * in view. If several qualify, the one that faces the middle of the print.
 */
function handleCorners(sticker: PlacedSticker, height: number, room: Room) {
  const { x, y, turn } = sticker;
  const box = stickerBox(sticker);
  const reach = (length: number) => Math.max(length / 2, 22 * room.scale) + HANDLE * room.scale;
  const spots = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const dx = sx * reach(box.w);
    const dy = sy * reach(box.h);
    const cx = x + dx * Math.cos(turn) - dy * Math.sin(turn);
    const cy = y + dx * Math.sin(turn) + dy * Math.cos(turn);
    return Math.max(0, room.left - cx, cx - room.right) + Math.max(0, room.top - cy, cy - room.bottom);
  });
  const inward = y < height / 2 ? 1 : -1;
  // Sides start at the top and go clockwise. Each one turns with the sticker.
  const cost = [-Math.cos(turn), Math.sin(turn), Math.cos(turn), -Math.sin(turn)].map((down, i) => spots[i] + spots[(i + 1) % 4] - down * inward);
  const side = cost.indexOf(Math.min(...cost));
  return { remove: CORNERS[side], size: CORNERS[(side + 1) % 4] };
}

/**
 * Invisible handles over the print. The stickers themselves are painted by the
 * print renderer; this layer only knows where they are. One finger moves a
 * sticker, two resize and turn it. Fingers are told apart by their pointer id.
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
  /** What the fingers are doing. `from` is the sticker as it was when the set of fingers last changed. */
  const hold = useRef<{ mode: "move" | "size" | "paper"; from: PlacedSticker; now: PlacedSticker; fingers: Map<number, { start: Point; at: Point }> } | null>(null);
  /** The sticker at the start of the gesture, so its handles stay on the same corners until the end. */
  const [resting, setResting] = useState<PlacedSticker | null>(null);

  const [room, setRoom] = useState<Room>({ left: 0, right: layout.width, top: 0, bottom: layout.height, scale: 1 });

  useEffect(() => {
    const paper = area.current!;
    const table = paper.closest("section")!;
    const measure = () => {
      const on = paper.getBoundingClientRect();
      const around = table.getBoundingClientRect();
      if (!on.width) return;
      const scale = layout.width / on.width;
      setRoom({ left: (around.left - on.left) * scale, right: (around.right - on.left) * scale, top: (around.top - on.top) * scale, bottom: (Math.max(around.bottom, on.bottom) - on.top) * scale, scale });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(paper);
    observer.observe(table);
    return () => observer.disconnect();
  }, [layout]);

  const point = (event: React.PointerEvent): Point => {
    const box = area.current!.getBoundingClientRect();
    const scale = layout.width / box.width;
    return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
  };

  const press = (event: React.PointerEvent<HTMLElement>, mode: "move" | "size" | "paper", sticker: PlacedSticker | undefined) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const held = hold.current;
    if (!sticker) return onSelect(null);
    const at = point(event);
    if (held) {
      // A second finger joins on the same sticker or on bare paper. On another sticker it does nothing.
      if (held.fingers.size > 1 || held.mode === "size" || mode === "size" || held.from.key !== sticker.key) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      held.mode = "move";
      held.from = held.now;
      held.fingers.forEach((finger) => {
        finger.start = finger.at;
      });
      held.fingers.set(event.pointerId, { start: at, at });
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    hold.current = { mode, from: sticker, now: sticker, fingers: new Map([[event.pointerId, { start: at, at }]]) };
    if (mode === "paper") return;
    setResting(sticker);
    onSelect(sticker.key);
  };

  const pull = (event: React.PointerEvent) => {
    const held = hold.current;
    const finger = held?.fingers.get(event.pointerId);
    if (!held || !finger) return;
    finger.at = point(event);
    if (held.mode === "paper") return;
    const { from } = held;
    const [one, two] = [...held.fingers.values()];
    // Two fingers work against each other, a handle works against the middle of the sticker.
    const pair = two ? [one, two] : held.mode === "size" ? [{ start: from, at: from }, one] : null;
    let next: PlacedSticker;
    if (pair) {
      const [a, b] = pair;
      const before = Math.hypot(b.start.x - a.start.x, b.start.y - a.start.y) || 1;
      const after = Math.hypot(b.at.x - a.at.x, b.at.y - a.at.y);
      let turn = from.turn + Math.atan2(b.at.y - a.at.y, b.at.x - a.at.x) - Math.atan2(b.start.y - a.start.y, b.start.x - a.start.x);
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (Math.abs(turn) < 0.06) turn = 0;
      const size = clamp((from.size * after) / before, Math.min(LIMITS[0], from.size), LIMITS[1]);
      const shift = { x: (a.at.x + b.at.x - a.start.x - b.start.x) / 2, y: (a.at.y + b.at.y - a.start.y - b.start.y) / 2 };
      next = two ? { ...from, size, turn, x: from.x + shift.x, y: from.y + shift.y } : { ...from, size, turn };
    } else next = { ...from, x: from.x + one.at.x - one.start.x, y: from.y + one.at.y - one.start.y };
    next.x = clamp(next.x, 0, layout.width);
    next.y = clamp(next.y, 0, layout.height);
    held.now = next;
    onChange(next);
  };

  const drop = (event: React.PointerEvent) => {
    const held = hold.current;
    if (!held?.fingers.delete(event.pointerId)) return;
    if (held.fingers.size) {
      // The finger that stays goes on moving from here.
      held.from = held.now;
      held.fingers.forEach((finger) => {
        finger.start = finger.at;
      });
      return;
    }
    hold.current = null;
    setResting(null);
    // A tap lets go of the sticker. A swipe that turned into scrolling does not.
    if (held.mode === "paper" && event.type !== "pointercancel") onSelect(null);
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
      remove(sticker.key);
    } else if (event.key === "Escape") onSelect(null);
  };

  const remove = (key: number) => {
    onRemove(key);
    hold.current = null;
    setResting(null);
    // The focused button is about to go. Stay on the print instead of falling back to the page.
    area.current?.focus({ preventScroll: true });
  };

  const active = stickers.find((sticker) => sticker.key === selected);
  const follow = { onPointerMove: pull, onPointerUp: drop, onPointerCancel: drop };
  const share = (length: number) => `${(length / layout.width) * 100}cqw`;

  return (
    <div ref={area} className={styles.layer} role="group" aria-label="Stickers on your print" tabIndex={-1}>
      <div className={`${styles.paper} ${styles.beside}`} data-on={active ? true : undefined} onPointerDown={(event) => press(event, "paper", active)} {...follow} />
      <div className={styles.paper} data-on={active ? true : undefined} onPointerDown={(event) => press(event, "paper", active)} {...follow} />
      {stickers.map((sticker) => {
        const box = stickerBox(sticker);
        const name = stickerById(sticker.id).name;
        const on = sticker.key === selected;
        const corners = handleCorners(resting?.key === sticker.key ? resting : sticker, layout.height, room);
        return (
          <div key={sticker.key} className={styles.sticker} data-on={on || undefined} style={{
            left: `${(sticker.x / layout.width) * 100}%`,
            top: `${(sticker.y / layout.height) * 100}%`,
            width: `max(44px, ${share(box.w)})`,
            height: `max(44px, ${share(box.h)})`,
            transform: `translate(-50%, -50%) rotate(${sticker.turn}rad)`,
          }}>
            <button type="button" className={styles.body} onPointerDown={(event) => press(event, "move", sticker)} {...follow}
              onFocus={() => onSelect(sticker.key)} onKeyDown={keys(sticker)}
              aria-label={`${name}. Arrow keys move, plus and minus resize, square brackets turn, Delete removes.`} />
            {on && (
              <>
                <button type="button" className={styles.handle} data-corner={corners.remove} onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => remove(sticker.key)} aria-label={`Remove ${name}`}>
                  <span><svg viewBox="0 0 16 16" width="12" height="12" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg></span>
                </button>
                <span className={`${styles.handle} ${styles.size}`} data-corner={corners.size} onPointerDown={(event) => press(event, "size", sticker)} {...follow} aria-hidden="true">
                  <span><svg viewBox="0 0 16 16" width="13" height="13" stroke="currentColor" strokeWidth="1.8" fill="none"><path d="M3 8V3h5M13 8v5H8M3.5 3.5l9 9" /></svg></span>
                </span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
