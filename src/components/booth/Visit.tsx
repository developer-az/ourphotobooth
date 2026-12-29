"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { boothById, type BoothId } from "@/lib/booths";
import { clearFinishCache } from "@/lib/finishes";
import { LAYOUTS, type LayoutId } from "@/lib/layouts";
import type { Design } from "@/lib/print";
import { releaseSegmenter } from "@/lib/segmenter";
import type { Shot } from "@/lib/shots";
import { closeSound, setMuted, unlockSound } from "@/lib/sound";
import BoothStep from "./BoothStep";
import FrameStep from "./FrameStep";
import ShootStep from "./ShootStep";
import PickStep from "./PickStep";
import DecorateStep from "./DecorateStep";
import PrintStep from "./PrintStep";
import styles from "./Visit.module.css";

const STEPS = [
  { id: "booth", name: "Booth" },
  { id: "frame", name: "Frame" },
  { id: "shoot", name: "Shoot" },
  { id: "pick", name: "Pick" },
  { id: "decorate", name: "Decorate" },
  { id: "print", name: "Print" },
] as const;
type StepId = (typeof STEPS)[number]["id"];

const freshDesign = (): Design => ({ filter: "soft", finish: "white", stickers: [], caption: "", showDate: true, showQr: true });

export default function Visit() {
  const [step, setStep] = useState<StepId>("booth");
  const [boothId, setBoothId] = useState<BoothId>("sky");
  const [layoutId, setLayoutId] = useState<LayoutId>("card4");
  const [shots, setShots] = useState<Shot[]>([]);
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [design, setDesign] = useState<Design>(freshDesign);
  const [date, setDate] = useState(() => new Date());
  const [quiet, setQuiet] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const layout = LAYOUTS[layoutId];

  useEffect(() => () => {
    releaseSegmenter();
    closeSound();
    clearFinishCache();
  }, []);

  // Each step starts at its heading, for keyboards and screen readers.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    stage.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [step]);

  // Photos only live in this tab, so warn before a reload throws them away.
  const atRisk = shots.length > 0;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  const finishShooting = useCallback((taken: Shot[]) => {
    setShots(taken);
    setPicks((old) => LAYOUTS[layoutId].cells.map((_, i) => (taken.some((shot) => shot.id === old[i]) ? old[i] : null)));
    setDate(new Date());
    setStep("pick");
  }, [layoutId]);

  const toggleSound = () => {
    unlockSound();
    setMuted(!quiet);
    setQuiet(!quiet);
  };

  const chosen = picks.map((id) => shots.find((shot) => shot.id === id)).filter((shot): shot is Shot => !!shot);
  const at = STEPS.findIndex((item) => item.id === step);

  return (
    <div className={styles.visit} data-step={step} data-booth={boothId}>
      <header className={styles.bar}>
        <Link href="/" className={styles.name}>OurPhotobooth</Link>
        <ol className={styles.steps} aria-label="Your visit">
          {STEPS.map((item, i) => (
            <li key={item.id} aria-current={item.id === step ? "step" : undefined} data-done={i < at || undefined}>
              <span className={styles.stepNumber}>{i + 1}</span> {item.name}
            </li>
          ))}
        </ol>
        <button type="button" className={styles.sound} onClick={toggleSound} aria-pressed={!quiet}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" />
            {quiet ? <path d="m15.5 9.5 5 5m0-5-5 5" /> : <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />}
          </svg>
          {quiet ? "Sound off" : "Sound on"}
        </button>
      </header>
      <main ref={stage} className={styles.stage}>
        {step === "booth" && (
          <BoothStep value={boothId} onChange={setBoothId} onNext={() => {
            setDesign((old) => ({ ...old, finish: boothById(boothId).finish }));
            setStep("frame");
          }} />
        )}
        {step === "frame" && (
          <FrameStep booth={boothId} value={layoutId} onBack={() => setStep("booth")} onChange={(id) => {
            setLayoutId(id);
            setPicks([]);
          }} onNext={() => {
            setShots([]);
            unlockSound();
            setStep("shoot");
          }} />
        )}
        {step === "shoot" && (
          <ShootStep booth={boothId} layout={layout} kept={shots} onDone={finishShooting} onBack={() => {
            setShots([]);
            setPicks([]);
            setStep("frame");
          }} />
        )}
        {step === "pick" && (
          <PickStep layout={layout} finish={design.finish} shots={shots} picks={picks} onPicks={setPicks} date={date}
            onReshoot={(keep) => {
              setShots(keep);
              setStep("shoot");
            }}
            onNext={() => setStep("decorate")} />
        )}
        {step === "decorate" && (
          <DecorateStep layout={layout} shots={chosen} design={design} onDesign={setDesign} date={date}
            onBack={() => setStep("pick")}
            onNext={() => {
              unlockSound();
              setStep("print");
            }} />
        )}
        {step === "print" && (
          <PrintStep layout={layout} shots={chosen} design={design} date={date} onBack={() => setStep("decorate")}
            onAgain={() => {
              setShots([]);
              setPicks([]);
              setDesign(freshDesign());
              setStep("booth");
            }} />
        )}
      </main>
    </div>
  );
}
