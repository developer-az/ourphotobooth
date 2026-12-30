"use client";

import SamplePrint from "@/components/SamplePrint";
import type { BoothId } from "@/lib/booths";
import type { Frame, FrameId } from "@/lib/frames";
import { LAYOUT_LIST, LAYOUTS, isStrip, type LayoutId } from "@/lib/layouts";
import Stars from "./Stars";
import styles from "./FrameStep.module.css";

export default function FrameStep({ booth, value, frame, frames, waiting, onChange, onFrame, onBack, onNext }: {
  booth: BoothId;
  value: LayoutId;
  frame: FrameId;
  /** The frames on offer today. */
  frames: Frame[];
  /** Cuts already taken for this booth and paper. */
  waiting: number;
  onChange: (id: LayoutId) => void;
  onFrame: (id: FrameId) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { shots, cols, rows } = LAYOUTS[value];
  return (
    <div className={styles.page}>
      <Stars colour="#fff" at={[[3, 8, 60, -10], [18, 3, 34, 8], [92, 6, 70, 12], [80, 14, 30, -8], [96, 60, 44, 4], [1, 62, 38, 10]]} />
      <h1 tabIndex={-1} className={styles.title}>Choose your frame</h1>
      <p className={styles.hint}><span lang="ko">프레임을 골라 주세요.</span> You shoot more than you need, then keep the best.</p>
      <div className={styles.table}>
        <fieldset className={styles.shelf}>
          <legend className="visuallyHidden">Paper and number of cuts</legend>
          {LAYOUT_LIST.map((item, i) => (
            <label key={item.id} className={styles.option} data-strip={isStrip(item) || undefined}>
              <input type="radio" name="layout" value={item.id} checked={item.id === value} onChange={() => onChange(item.id)} />
              <SamplePrint layout={item.id} booth={booth} frame={frame} variant={i + 3} className={styles.print} />
              <span className={styles.label}>
                <b>{item.name}</b>
                <span lang="ko" className={styles.korean}>{item.korean}</span>
                <span className={styles.size}><span>{item.cols * item.rows} cuts</span> <span>{item.size}</span></span>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className={styles.frames}>
          <legend className="visuallyHidden">Frame</legend>
          {frames.map((item, i) => (
            <label key={item.id} className={styles.option}>
              <input type="radio" name="frame" value={item.id} checked={item.id === frame} onChange={() => onFrame(item.id)} />
              <SamplePrint layout="card4" booth={booth} frame={item.id} variant={i + 5} className={styles.print} />
              <span className={styles.label}>
                <b lang="ko">{item.korean}</b>
                <span>{item.name}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className={styles.foot}>
        <button type="button" className="ruled" onClick={onBack}>Back</button>
        <p aria-live="polite">
          {waiting > 0 ? <>Your <b>{waiting}</b> {waiting === 1 ? "cut is" : "cuts are"} still in the booth</> : <>Shoot <b>{shots}</b>, keep <b>{cols * rows}</b></>}
        </p>
        <button type="button" className="slab" onClick={onNext}>Go in and shoot</button>
      </div>
    </div>
  );
}
