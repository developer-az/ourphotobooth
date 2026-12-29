"use client";

import SamplePrint from "@/components/SamplePrint";
import { boothById, type BoothId } from "@/lib/booths";
import { LAYOUT_LIST, LAYOUTS, type LayoutId } from "@/lib/layouts";
import Stars from "./Stars";
import styles from "./FrameStep.module.css";

export default function FrameStep({ booth, value, waiting, onChange, onBack, onNext }: {
  booth: BoothId;
  value: LayoutId;
  /** Cuts already taken for this booth and frame. */
  waiting: number;
  onChange: (id: LayoutId) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const layout = LAYOUTS[value];
  return (
    <div className={styles.page}>
      <Stars colour="#fff" at={[[3, 8, 60, -10], [18, 3, 34, 8], [92, 6, 70, 12], [80, 14, 30, -8], [96, 60, 44, 4], [1, 62, 38, 10]]} />
      <h1 tabIndex={-1} className={styles.title}>Choose your frame</h1>
      <p className={styles.hint}><span lang="ko">프레임을 골라 주세요.</span> You shoot more than you need, then keep the best.</p>
      <fieldset className={styles.shelf}>
        <legend className="visuallyHidden">Frames</legend>
        {LAYOUT_LIST.map((item, i) => (
          <label key={item.id} className={styles.option} data-strip={item.width === 600 || undefined}>
            <input type="radio" name="frame" value={item.id} checked={item.id === value} onChange={() => onChange(item.id)} />
            <SamplePrint layout={item.id} booth={booth} finish={boothById(booth).finish} variant={i + 3} className={styles.print} />
            <span className={styles.label}>
              <b>{item.name}</b>
              <span lang="ko" className={styles.korean}>{item.korean}</span>
              <span>{item.cells.length} cuts, {item.size}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className={styles.foot}>
        <button type="button" className="ruled" onClick={onBack}>Back</button>
        <p aria-live="polite">
          {waiting > 0 ? <>Your <b>{waiting}</b> {waiting === 1 ? "cut is" : "cuts are"} still in the booth</> : <>Shoot <b>{layout.shots}</b>, keep <b>{layout.cells.length}</b></>}
        </p>
        <button type="button" className="slab" onClick={onNext}>Go in and shoot</button>
      </div>
    </div>
  );
}
