"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { boothById, type BoothId } from "@/lib/booths";
import { Darkroom } from "@/lib/darkroom";
import { framesOn, layoutFor } from "@/lib/frames";
import type { LayoutId } from "@/lib/layouts";
import type { Design } from "@/lib/print";
import { releaseSegmenter } from "@/lib/segmenter";
import { clearSheets } from "@/lib/sheets";
import type { Shot } from "@/lib/shots";
import { closeSound, isMuted, setMuted, unlockSound } from "@/lib/sound";
import { refit } from "@/lib/stickers";
import Logo from "@/components/Logo";
import Ask, { type Question } from "./Ask";
import BoothStep from "./BoothStep";
import FrameStep from "./FrameStep";
import ShootStep from "./Station";
import PickStep from "./PickStep";
import DecorateStep from "./DecorateStep";
import PrintStep from "./PrintStep";
import { useVisitHistory } from "./useVisitHistory";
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
const indexOf = (id: StepId) => STEPS.findIndex((item) => item.id === id);

const freshDesign = (): Design => ({ filter: "soft", flip: false, frame: "studio", stickers: [], caption: "", showDate: true, showQr: false });

export default function Visit() {
  const [step, setStep] = useState<StepId>("booth");
  const [boothId, setBoothId] = useState<BoothId>("sky");
  const [layoutId, setLayoutId] = useState<LayoutId>("card4");
  const [shots, setShots] = useState<Shot[]>([]);
  /** The booth and frame the cuts were taken for. */
  const [takenIn, setTakenIn] = useState<{ booth: BoothId; layout: LayoutId } | null>(null);
  const [darkroom] = useState(() => new Darkroom());
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [design, setDesign] = useState<Design>(freshDesign);
  /** Settled when the visit starts, so a frame of the season never disappears halfway. */
  const [frames, setFrames] = useState(() => framesOn(new Date()));
  const [date, setDate] = useState(() => new Date());
  const [quiet, setQuiet] = useState(isMuted);
  const [question, setQuestion] = useState<Question | null>(null);
  const router = useRouter();
  const stage = useRef<HTMLElement>(null);
  const layout = layoutFor(layoutId, design.frame);

  useEffect(() => () => {
    darkroom.close();
    releaseSegmenter();
    closeSound();
    clearSheets();
  }, [darkroom]);

  // The moments before every cut on the table. Whatever was thrown away goes, and what was picked is developed.
  useEffect(() => darkroom.only(shots.map((shot) => shot.id)), [darkroom, shots]);
  useEffect(() => {
    if (step !== "shoot") darkroom.want(picks.filter((id) => id !== null));
  }, [darkroom, picks, step]);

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

  // Photos only live in this tab, so nothing throws them away without asking.
  const atRisk = shots.length > 0;
  const cuts = shots.length === 1 ? "1 cut" : `${shots.length} cuts`;
  const askToLeave = (onYes: () => void) => setQuestion({
    title: "Leave the booth?",
    body: `Your ${cuts} only exist on this page. If you leave, they are gone.`,
    yes: "Leave", no: "Stay", onYes,
  });
  const chosen = picks.map((id) => shots.find((shot) => shot.id === id)).filter((shot): shot is Shot => !!shot);
  const sameSetup = !atRisk || (takenIn?.booth === boothId && takenIn.layout === layoutId);
  const { go, leave } = useVisitHistory({
    canShow: (index) => {
      if (index >= indexOf("shoot") && !sameSetup) return false;
      if (index >= indexOf("decorate")) return chosen.length === layout.cells.length;
      return index < indexOf("pick") || shots.length >= layout.cells.length;
    },
    onShow: (index) => {
      setQuestion(null);
      setStep(STEPS[index].id);
    },
    mayLeave: () => !atRisk,
    onLeaveAsked: () => askToLeave(leave),
  });
  const show = useCallback((id: StepId, then?: () => void) => go(indexOf(id), then), [go]);

  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  const finishShooting = useCallback((taken: Shot[]) => {
    setPicks((old) => layout.cells.map((_, i) => (taken.some((shot) => shot.id === old[i]) ? old[i] : null)));
    setDate(new Date());
    show("pick");
  }, [layout, show]);

  const enterBooth = () => {
    unlockSound();
    const enter = (fresh: boolean) => show("shoot", () => {
      if (fresh) {
        setShots([]);
        setPicks([]);
      }
      setTakenIn({ booth: boothId, layout: layoutId });
    });
    if (sameSetup) return enter(!atRisk);
    setQuestion({
      title: "Start over in this booth?",
      body: `Your ${cuts} were made for another booth or frame, so they do not fit here. Going in deletes them.`,
      yes: "Delete and go in", no: "Keep my cuts", onYes: () => enter(true),
    });
  };

  const toggleSound = () => {
    unlockSound();
    setMuted(!quiet);
    setQuiet(!quiet);
  };

  const at = indexOf(step);
  /** Standing at a rendered station, where everything belongs to the machine. */
  const inside = step === "shoot";

  return (
    <div className={styles.visit} data-step={step} data-booth={boothId} data-inside={inside || undefined}>
      <header className={styles.bar}>
        <Link href="/" className={styles.name} onClick={(event) => {
          if (!atRisk || event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          askToLeave(() => router.push("/"));
        }}><Logo width={168} /></Link>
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
          <BoothStep value={boothId} onChange={(id) => {
            setBoothId(id);
            setDesign((old) => ({ ...old, frame: boothById(id).frame }));
          }} onNext={() => show("frame")} />
        )}
        {step === "frame" && (
          <FrameStep booth={boothId} value={layoutId} frame={design.frame} frames={frames} onFrame={(frame) => setDesign((old) => ({ ...old, frame }))} waiting={sameSetup ? shots.length : 0} onBack={() => show("booth")} onChange={(id) => {
            setLayoutId(id);
            setDesign((old) => ({ ...old, stickers: refit(old.stickers, layout, layoutFor(id, old.frame)) }));
          }} onNext={enterBooth} />
        )}
        {step === "shoot" && (
          <ShootStep key={boothId} darkroom={darkroom} booth={boothId} layout={layout} shots={shots} onShots={setShots} onDone={finishShooting} onBack={() => show("frame")} quiet={quiet} onSound={toggleSound}
            onOwn={() => setQuestion({
              title: "Show your own room?",
              body: `Your photos and GIF will show the room behind you.${atRisk ? ` Switching deletes your ${cuts} from this booth.` : ""}`,
              yes: atRisk ? "Delete cuts and switch" : "Show my room", no: "Stay here",
              onYes: () => {
                setShots([]);
                setPicks([]);
                setBoothId("own");
                setTakenIn({ booth: "own", layout: layoutId });
                setDesign((old) => ({ ...old, frame: boothById("own").frame }));
              },
            })} />
        )}
        {step === "pick" && (
          <PickStep layout={layout} frame={design.frame} shots={shots} picks={picks} onPicks={setPicks} date={date}
            onRetakeAll={() => setQuestion({
              title: "Retake everything?",
              body: `This deletes all ${cuts}, and they cannot be brought back.`,
              yes: `Delete ${cuts}`, no: "Keep them",
              onYes: () => show("shoot", () => {
                setShots([]);
                setPicks([]);
              }),
            })}
            onReshoot={(keep) => {
              const lost = shots.length - keep.length;
              const retake = () => show("shoot", () => setShots(keep));
              if (!lost) return retake();
              const discarded = lost === 1 ? "1 cut" : `${lost} cuts`;
              setQuestion({
                title: "Retake the other cuts?",
                body: `You’ll keep ${keep.length} of your ${cuts}. This permanently deletes the other ${discarded}.`,
                yes: `Delete ${discarded}`, no: "Keep all cuts", onYes: retake,
              });
            }}
            onNext={() => show("decorate")} />
        )}
        {step === "decorate" && (
          <DecorateStep layout={layout} frames={frames} shots={chosen} design={design} onDesign={setDesign} date={date}
            onBack={() => show("pick")}
            onNext={() => {
              unlockSound();
              show("print");
            }} />
        )}
        {step === "print" && (
          <PrintStep layout={layout} shots={chosen} darkroom={darkroom} design={design} date={date} onBack={() => show("decorate")}
            onAgain={() => setQuestion({
              title: "Start a new visit?",
              body: `This permanently deletes your ${cuts} and design from this page. Save your print first.`,
              yes: `Delete ${cuts}`, no: "Stay here",
              onYes: () => show("booth", () => {
                setShots([]);
                setPicks([]);
                setFrames(framesOn(new Date()));
                setDesign({ ...freshDesign(), frame: boothById(boothId).frame });
              }),
            })} />
        )}
      </main>
      {question && <Ask question={question} inside={inside} onClose={() => setQuestion(null)} />}
    </div>
  );
}
