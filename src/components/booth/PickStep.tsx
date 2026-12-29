"use client";

import { useMemo, useState } from "react";
import type { FrameId } from "@/lib/frames";
import type { Layout } from "@/lib/layouts";
import { plainDesign } from "@/lib/samples";
import { headsOf, toCanvas, type Shot } from "@/lib/shots";
import PrintCanvas from "./PrintCanvas";
import ShotThumb from "./ShotThumb";
import styles from "./PickStep.module.css";

export default function PickStep({ layout, frame, shots, picks, onPicks, date, onRetakeAll, onReshoot, onNext }: {
  layout: Layout;
  frame: FrameId;
  shots: Shot[];
  picks: (number | null)[];
  onPicks: (picks: (number | null)[]) => void;
  date: Date;
  onRetakeAll: () => void;
  onReshoot: (keep: Shot[]) => void;
  onNext: () => void;
}) {
  const [held, setHeld] = useState<number | null>(null);
  const design = useMemo(() => plainDesign(frame), [frame]);
  const pictures = useMemo(() => new Map(shots.map((shot) => [shot.id, { image: toCanvas(shot.still), heads: headsOf(shot, false) }])), [shots]);
  const photos = useMemo(() => layout.cells.map((_, i) => (picks[i] == null ? null : pictures.get(picks[i]!) ?? null)), [layout, picks, pictures]);
  const total = layout.cells.length;
  const filled = picks.filter((id) => id !== null).length;

  const tapShot = (id: number) => {
    const next = [...picks];
    const at = next.indexOf(id);
    if (at >= 0) next[at] = null;
    else {
      const slot = held ?? next.indexOf(null);
      if (slot < 0) return;
      next[slot] = id;
    }
    setHeld(null);
    onPicks(next);
  };

  const tapSlot = (slot: number) => {
    if (held === null) return setHeld(slot);
    if (held !== slot) {
      const next = [...picks];
      [next[held], next[slot]] = [next[slot], next[held]];
      onPicks(next);
    }
    setHeld(null);
  };

  const keep = shots.filter((shot) => picks.includes(shot.id));

  return (
    <div className={styles.page}>
      <section className={styles.frame} style={{ "--ratio": layout.width / layout.height } as React.CSSProperties}>
        <div className={styles.print}>
          <PrintCanvas layout={layout} design={design} photos={photos} date={date} label={`Your print, ${filled} of ${total} cuts chosen`} />
          {layout.cells.map((cell, i) => (
            <button key={i} type="button" className={styles.slot} aria-pressed={held === i} onClick={() => tapSlot(i)}
              aria-label={`Place ${i + 1}, ${picks[i] == null ? "empty" : `cut ${shots.findIndex((shot) => shot.id === picks[i]) + 1}`}`}
              style={{
                left: `${(cell.x / layout.width) * 100}%`, top: `${(cell.y / layout.height) * 100}%`,
                width: `${(cell.w / layout.width) * 100}%`, height: `${(cell.h / layout.height) * 100}%`,
              }}>
              {picks[i] == null && <span>{i + 1}</span>}
            </button>
          ))}
        </div>
      </section>
      <section className={styles.sheet}>
        <h1 tabIndex={-1} className={styles.title}>Pick your {total} cuts</h1>
        <p className={styles.hint} aria-live="polite">
          {held !== null ? `Now tap a cut for place ${held + 1}, or another place to swap.`
            : filled < total ? "Tap them in the order you want them printed."
            : "To change the order, tap two places on the print."}
        </p>
        <ul className={styles.contact} style={{ "--ratio": layout.cells[0].w / layout.cells[0].h, "--columns": Math.ceil(shots.length / 2) } as React.CSSProperties}>
          {shots.map((shot, i) => {
            const at = picks.indexOf(shot.id);
            return (
              <li key={shot.id}>
                <button type="button" aria-pressed={at >= 0} onClick={() => tapShot(shot.id)} disabled={at < 0 && filled === total && held === null}
                  aria-label={`Cut ${i + 1}${at >= 0 ? `, in place ${at + 1}` : ""}`}>
                  <ShotThumb image={shot.thumb} />
                  {at >= 0 && <span className={styles.mark}>{at + 1}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <div className={styles.foot}>
          <button type="button" className="ruled" onClick={onRetakeAll}>Retake all</button>
          {filled > 0 && (
            <button type="button" className="ruled" onClick={() => onReshoot(keep)}>Keep {filled}, retake {layout.shots - filled}</button>
          )}
          <button type="button" className="slab" disabled={filled < total} onClick={onNext}>
            {filled < total ? `${total - filled} more to pick` : "Decorate"}
          </button>
        </div>
      </section>
    </div>
  );
}
