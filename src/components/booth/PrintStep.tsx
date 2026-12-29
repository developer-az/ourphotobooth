"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Darkroom } from "@/lib/darkroom";
import { exportGif, exportStill, saveFile, canShareFiles, type FileKind } from "@/lib/export";
import { isStrip, type Layout } from "@/lib/layouts";
import { formatDate, type Design } from "@/lib/print";
import { developed, facing, type Shot } from "@/lib/shots";
import { printer } from "@/lib/sound";
import PrintCanvas from "./PrintCanvas";
import styles from "./PrintStep.module.css";

const PRINT_SECONDS = 3.4;
const KINDS: { id: FileKind; name: string; about: string }[] = [
  { id: "png", name: "PNG", about: "Best quality, for printing" },
  { id: "jpg", name: "JPG", about: "Smaller, for sending" },
  { id: "gif", name: "GIF", about: "Moves, with the second before each cut" },
];

export default function PrintStep({ layout, shots, darkroom, design, date, onBack, onAgain }: {
  layout: Layout;
  shots: Shot[];
  darkroom: Darkroom;
  design: Design;
  date: Date;
  onBack: () => void;
  onAgain: () => void;
}) {
  const [out, setOut] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState<FileKind | null>(null);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const files = useRef(new Map<string, Promise<Blob>>());
  const [work] = useState({ shots, design });
  const photos = useMemo(() => work.shots.map((shot) => developed(facing(shot, work.design.flip), work.design.filter)), [work]);
  const [phone] = useState(canShareFiles);
  const strip = isStrip(layout);

  const make = useCallback((kind: FileKind, pair: boolean) => {
    const key = kind === "gif" ? kind : `${kind}-${pair}`;
    let file = files.current.get(key);
    if (!file) {
      file = kind === "gif"
        ? darkroom.moving(work.shots.map((shot) => shot.id), work.design.flip, (share) => setProgress(share * 0.6))
          .then((before) => exportGif(layout, work.design, work.shots, before, date, (share) => setProgress(0.6 + share * 0.4)))
        : exportStill(kind, layout, work.design, work.shots, date, pair);
      files.current.set(key, file);
      file.catch(() => files.current.delete(key));
    }
    return file;
  }, [layout, darkroom, work, date]);

  useEffect(() => {
    const kept = files.current;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hush = still ? () => {} : printer(PRINT_SECONDS);
    const timer = setTimeout(() => {
      setOut(true);
      // Have the picture ready, so a phone can open its share sheet straight from the tap.
      make("png", false).catch(() => {});
    }, still ? 50 : PRINT_SECONDS * 1000 + 150);
    return () => {
      clearTimeout(timer);
      hush();
      kept.clear();
    };
  }, [make]);

  const save = async (kind: FileKind) => {
    setBusy(kind);
    setProgress(0);
    setMessage("");
    try {
      const pair = strip && sheet && kind !== "gif";
      const blob = await make(kind, pair);
      const result = await saveFile(blob, `ourphotobooth-${formatDate(date).replaceAll(".", "-")}${pair ? "-sheet" : ""}.${kind}`);
      setMessage({
        shared: "Done.",
        cancelled: "Nothing was saved.",
        downloaded: `Your ${kind.toUpperCase()} is in your downloads.`,
        "tap-again": `Your ${kind.toUpperCase()} is ready. Tap ${kind.toUpperCase()} once more to save it.`,
      }[result]);
    } catch {
      setMessage("That file could not be made. Try again, or choose another format.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.page} data-out={out || undefined}>
      <section className={styles.machine} data-strip={strip || undefined} style={{ "--ratio": layout.width / layout.height, "--time": `${PRINT_SECONDS}s` } as React.CSSProperties}>
        <div className={styles.front} aria-hidden="true">
          <span className={styles.lamp} />
          <span className={styles.panelText}>{out ? "PLEASE TAKE YOUR PHOTO" : "PRINTING"}</span>
          <span lang="ko" className={styles.panelText}>{out ? "사진을 가져가세요" : "인쇄 중"}</span>
        </div>
        <div className={styles.slot} aria-hidden="true" />
        <div className={styles.chute}>
          <div className={styles.print} data-sheet={(strip && sheet) || undefined}>
            <div className={styles.one}>
              <PrintCanvas layout={layout} design={work.design} photos={photos} date={date} label="Your finished print" />
            </div>
            {strip && (
              <div className={styles.pair}>
                <PrintCanvas sheet layout={layout} design={work.design} photos={photos} date={date}
                  label="Your finished print, two strips side by side on one sheet with a dashed line to cut along" />
              </div>
            )}
          </div>
        </div>
      </section>
      <section className={styles.take}>
        <h1 tabIndex={-1} className={styles.title}>{out ? "Take your print" : "Printing"}</h1>
        <p className={styles.hint} role="status">{out ? "Save it now. It is gone when you close this page." : "Hold on, it is on its way out."}</p>
        <div className={styles.saving} inert={!out}>
          {strip && (
            <fieldset className={styles.paper}>
              <legend>Paper for PNG and JPG</legend>
              <label><input type="radio" name="paper" checked={!sheet} onChange={() => setSheet(false)} /> One strip, 2 × 6 in</label>
              <label><input type="radio" name="paper" checked={sheet} onChange={() => setSheet(true)} /> Two strips on a 4 × 6 in sheet, to cut and share</label>
            </fieldset>
          )}
          <ul className={styles.kinds}>
            {KINDS.map((kind) => (
              <li key={kind.id}>
                <button type="button" onClick={() => busy === null && save(kind.id)} aria-disabled={busy !== null}>
                  <b>{phone ? "Save" : "Download"} {kind.name}</b>
                  <span>{busy === kind.id ? (kind.id === "gif" ? `Making it, ${Math.round(progress * 100)}%` : "Making it") : kind.id === "gif" && strip && sheet ? "Moves, and is always one strip, not the sheet" : kind.about}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.message} role="status">{message}</p>
          <div className={styles.foot}>
            <button type="button" className="ruled" onClick={onBack}>Decorate again</button>
            <button type="button" className="ruled" onClick={onAgain}>New visit</button>
          </div>
        </div>
      </section>
    </div>
  );
}
