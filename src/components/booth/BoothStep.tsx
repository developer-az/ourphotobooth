"use client";

import { useCallback } from "react";
import Painted from "@/components/Painted";
import SamplePrint from "@/components/SamplePrint";
import { BOOTHS, boothById, paintBackdrop, paintRoom, type BoothId } from "@/lib/booths";
import Stars from "./Stars";
import styles from "./BoothStep.module.css";

function Swatch({ id }: { id: BoothId }) {
  const paint = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => paintBackdrop(ctx, w, h, id), [id]);
  return <Painted paint={paint} className={styles.swatch} />;
}

function Room({ id }: { id: BoothId }) {
  const paint = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => paintRoom(ctx, w, h, id), [id]);
  return <Painted paint={paint} className={styles.room} />;
}

export default function BoothStep({ value, onChange, onNext }: {
  value: BoothId;
  onChange: (id: BoothId) => void;
  onNext: () => void;
}) {
  const booth = boothById(value);
  return (
    <div className={styles.page}>
      <div className={styles.inside}>
        <Stars colour="#fff" at={[[4, 1.5, 66, -12], [47, 6.5, 40, 8], [78, 3, 82, 10], [22, 9.5, 46, -6], [60, 91, 58, 6], [8, 93, 50, 14], [88, 95, 34, -8]]} />
        <Room id={value} />
      </div>
      <div className={styles.card}>
        <Stars colour="#b1bcc9" at={[[9, 5, 72, -14], [76, 4, 46, 8], [94, 38, 48, 6], [5, 60, 32, -10], [84, 88, 30, 12]]} />
        <div className={styles.sample}>
          <SamplePrint layout="card4" booth={value} finish={booth.finish} variant={BOOTHS.indexOf(booth) * 2} className={styles.print} />
        </div>
        <div className={styles.words}>
          <h1 tabIndex={-1} className="visuallyHidden">Choose a booth</h1>
          <div aria-live="polite">
            <h2 className={styles.title}>
              <span>[{booth.number}]</span>
              <span>{booth.name}<br />{booth.id === "own" ? "No backdrop" : "Concept booth"}</span>
            </h2>
            <p className={styles.description}>{booth.description}</p>
          </div>
        </div>
        <div className={styles.choose}>
          <fieldset className={styles.doors}>
            <legend className="visuallyHidden">Booths</legend>
            {BOOTHS.map((item) => (
              <label key={item.id} className={styles.door}>
                <input type="radio" name="booth" value={item.id} checked={item.id === value} onChange={() => onChange(item.id)} />
                <Swatch id={item.id} />
                <span className={styles.doorName}>
                  <span>{item.id === "own" ? "My room" : item.name}</span>
                  <span lang="ko">{item.korean}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <button type="button" className={`slab ${styles.go}`} onClick={onNext}>Use this booth</button>
        </div>
      </div>
    </div>
  );
}
