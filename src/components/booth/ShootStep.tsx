"use client";

import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { boothById, type BoothId } from "@/lib/booths";
import { CAMERA_HELP, openCamera, problemFrom, stopCamera, type CameraProblem } from "@/lib/camera";
import type { Layout } from "@/lib/layouts";
import { Finisher } from "@/lib/matte";
import { loadSegmenter } from "@/lib/segmenter";
import type { Shot } from "@/lib/shots";
import { shutter, tick, unlockSound } from "@/lib/sound";
import { Studio, type Negative } from "@/lib/studio";
import ShotThumb from "./ShotThumb";
import styles from "./ShootStep.module.css";

type Cutout = "none" | "loading" | "on" | "failed" | "slow" | "skipped";

const LOAD_LIMIT = 25_000;
/** How long the fresh photo stays on the monitor. */
const REVIEW = 900;
/** How long the last cuts may take to develop before the visit goes on without them. */
const DEVELOP_LIMIT = 8_000;
const MOTION_EVERY = 110;
const MOTION_KEEP = 10;
const TIMERS = [3, 5, 8];

export default function ShootStep({ booth, layout, kept, onDone, onBack }: {
  booth: BoothId;
  layout: Layout;
  /** Cuts from an earlier round that stay. */
  kept: Shot[];
  onDone: (shots: Shot[]) => void;
  onBack: () => void;
}) {
  const [camera, setCamera] = useState<"opening" | "live" | CameraProblem>("opening");
  const [attempt, setAttempt] = useState(0);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cutout, setCutout] = useState<Cutout>(booth === "own" ? "none" : "loading");
  const [seconds, setSeconds] = useState(5);
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const [developing, setDeveloping] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [shots, setShots] = useState<Shot[]>(kept);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const segmenter = useRef<ImageSegmenter | null>(null);
  const finisher = useRef<Finisher | null>(null);
  const taken = useRef<Shot[]>(kept);
  const roll = useRef({ on: false, deadline: 0, holdUntil: 0, second: -1, nextMotion: 0, motion: [] as ImageData[], wait: 5000 });
  const remote = useRef<HTMLButtonElement>(null);

  // Camera.
  useEffect(() => {
    let live = true;
    let stream: MediaStream | null = null;
    const view = video.current!;
    const run = roll.current;
    const fail = (problem: CameraProblem) => {
      if (!live) return;
      run.on = false;
      setRunning(false);
      setCount(null);
      setCamera(problem);
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return fail("insecure");
      try {
        const opened = await openCamera(deviceId);
        if (!live) return stopCamera(opened);
        stream = opened;
        opened.getVideoTracks()[0]?.addEventListener("ended", () => fail("lost"));
        view.srcObject = opened;
        await view.play();
        if (!live) return;
        setCamera("live");
        const all = await navigator.mediaDevices.enumerateDevices();
        if (live) setDevices(all.filter((device) => device.kind === "videoinput" && device.deviceId));
      } catch (error) {
        stopCamera(stream);
        fail(problemFrom(error));
      }
    })();
    return () => {
      live = false;
      stopCamera(stream);
      view.srcObject = null;
    };
  }, [attempt, deviceId]);

  // Cut-out model.
  useEffect(() => {
    if (booth === "own") return;
    let live = true;
    const settle = (state: Cutout) => {
      if (live) setCutout((now) => (now === "loading" ? state : now));
    };
    const limit = setTimeout(() => settle("failed"), LOAD_LIMIT);
    loadSegmenter()
      .then((ready) => {
        if (!live) return;
        clearTimeout(limit);
        segmenter.current = ready;
        settle("on");
      })
      .catch(() => settle("failed"));
    return () => {
      live = false;
      clearTimeout(limit);
      segmenter.current = null;
    };
  }, [booth]);

  // The finer cut-out for the photos. It loads after the live one, and nothing waits for it to start.
  useEffect(() => {
    if (cutout !== "on") return;
    const loaded = new Finisher();
    finisher.current = loaded;
    return () => {
      finisher.current = null;
      loaded.close();
    };
  }, [cutout]);

  const needed = layout.shots;
  const { w: cellW, h: cellH } = layout.cells[0];

  // Live view and the automatic sequence share one clock.
  useEffect(() => {
    if (camera !== "live") return;
    const view = video.current!;
    const run = roll.current;
    const studio = new Studio(canvas.current!, { w: cellW, h: cellH }, booth);
    let frame = 0;
    let lastTime = -1;
    let done: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const pending: Promise<void>[] = [];

    /** Swaps a cut for the same frame with its finer edge, once that is ready. */
    const develop = async (id: number, negative: Negative) => {
      const lifted = await finisher.current?.finish(negative);
      if (!lifted || closed) return;
      const { still, motion } = studio.print(lifted.person, lifted.alpha);
      taken.current = taken.current.map((shot) => (shot.id === id ? { id, still, motion: [...shot.motion.slice(0, -1), motion] } : shot));
      setShots(taken.current);
    };

    const snap = (now: number) => {
      const motion = [...run.motion, studio.motionFrame()].slice(-MOTION_KEEP);
      const id = taken.current.reduce((max, shot) => Math.max(max, shot.id), 0) + 1;
      taken.current = [...taken.current, { id, still: studio.still(), motion }];
      const negative = studio.negative();
      if (negative) pending.push(develop(id, negative).catch(() => {}));
      shutter();
      setShots(taken.current);
      setFlash((n) => n + 1);
      setCount(null);
      run.motion = [];
      run.second = -1;
      run.holdUntil = now + REVIEW;
      run.deadline = now + REVIEW + run.wait;
      if (taken.current.length >= needed) {
        run.on = false;
        done = setTimeout(() => {
          const leave = () => {
            if (!closed) onDone(taken.current);
          };
          setDeveloping(true);
          done = setTimeout(leave, DEVELOP_LIMIT);
          void Promise.allSettled(pending).then(leave);
        }, REVIEW + 300);
      }
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (done || now < run.holdUntil) return;
      if (view.readyState >= 2 && view.videoWidth && view.currentTime !== lastTime) {
        lastTime = view.currentTime;
        const cutting = cutout === "on" ? segmenter.current : null;
        try {
          studio.render(view, cutting);
          if (cutting && studio.tooSlow) setCutout("slow");
        } catch {
          setCutout("failed");
          return;
        }
        setEmpty(studio.coverage !== null && studio.coverage < 0.015);
      }
      if (!run.on || lastTime < 0) return;
      const left = run.deadline - now;
      if (left < MOTION_EVERY * (MOTION_KEEP + 2) && now >= run.nextMotion) {
        run.nextMotion = now + MOTION_EVERY;
        run.motion.push(studio.motionFrame());
        if (run.motion.length > MOTION_KEEP) run.motion.shift();
      }
      const second = Math.ceil(left / 1000);
      if (left <= 0) snap(now);
      else if (second !== run.second) {
        run.second = second;
        setCount(second);
        if (second <= 3) tick(second === 1);
      }
    };
    frame = requestAnimationFrame(loop);

    // A hidden tab stops drawing. Start the current countdown again on return.
    const back = () => {
      if (document.visibilityState === "visible" && run.on) {
        run.deadline = performance.now() + run.wait;
        run.motion = [];
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      clearTimeout(done);
      document.removeEventListener("visibilitychange", back);
      studio.dispose();
    };
  }, [camera, booth, cellW, cellH, cutout, needed, onDone]);

  const start = () => {
    unlockSound();
    const run = roll.current;
    run.wait = seconds * 1000;
    run.deadline = performance.now() + run.wait + 400;
    run.holdUntil = 0;
    run.motion = [];
    run.second = -1;
    run.on = true;
    setRunning(true);
  };

  useEffect(() => {
    if (running) remote.current?.focus({ preventScroll: true });
  }, [running]);

  const takeNow = useCallback(() => {
    const run = roll.current;
    const now = performance.now();
    if (run.on && now > run.holdUntil) run.deadline = now;
  }, []);

  const problem = camera !== "opening" && camera !== "live" ? CAMERA_HELP[camera] : null;
  const info = boothById(booth);
  const current = Math.min(shots.length + 1, needed);
  const notice =
    developing ? "Developing your cuts." :
    cutout === "loading" ? `Hanging the ${info.name.toLowerCase()} backdrop. This can take a few seconds the first time.`
    : cutout === "failed" ? "The backdrop could not load on this device, so your photos show your own room."
    : cutout === "slow" ? "The backdrop is too heavy for this device, so your photos show your own room."
    : cutout === "skipped" ? "Shooting without the backdrop. Your photos show your own room."
    : empty && camera === "live" ? "Nobody in the picture yet. Step in front of the camera."
    : "";

  return (
    <div className={styles.booth} data-booth={booth}>
      <h1 tabIndex={-1} className="visuallyHidden">Shoot in the {info.name} booth</h1>
      <div className={styles.set}>
        <div className={styles.lamp} aria-hidden="true" />
        <div className={styles.monitor} style={{ "--ratio": cellW / cellH } as React.CSSProperties}>
          <canvas ref={canvas} className={styles.view} role="img" aria-label="Mirrored live view. This is exactly what will be printed." />
          <video ref={video} className={styles.source} playsInline muted aria-hidden="true" tabIndex={-1} />
          {camera === "opening" && <p className={styles.cover}>Turning on the camera. Choose Allow if your browser asks.</p>}
          {problem && (
            <div className={styles.cover} role="alert">
              <h2>{problem.title}</h2>
              <p>{problem.body}</p>
              <button type="button" className={`slab ${styles.retry}`} onClick={() => {
                setCamera("opening");
                setAttempt((n) => n + 1);
              }}>Try again</button>
            </div>
          )}
          {running && camera === "live" && (
            <>
              <p className={styles.counter}><b>{current}</b>/{needed}</p>
              {count !== null && <p className={styles.count} key={count} aria-hidden="true">{count}</p>}
            </>
          )}
          {flash > 0 && <div key={flash} className={styles.flash} />}
        </div>
        <div className={styles.lamp} aria-hidden="true" />
      </div>

      <div className={styles.desk}>
        <p className={styles.notice} role="status">{notice}</p>
        <p className="visuallyHidden" aria-live="polite">{shots.length ? `${shots.length} of ${needed} taken` : ""}</p>
        {running && camera === "live" ? (
          <div className={styles.row}>
            <button type="button" ref={remote} className={styles.remote} onClick={takeNow} disabled={developing}>
              <span className={styles.remoteDot} aria-hidden="true" />
              Take it now
            </button>
          </div>
        ) : (
          <div className={styles.row}>
            <button type="button" className={`ruled ${styles.onDark}`} onClick={onBack}>Back</button>
            <div className={styles.timer} role="radiogroup" aria-labelledby="timer">
              <span id="timer" className={styles.timerName}>Timer</span>
              {TIMERS.map((value) => (
                <label key={value}>
                  <input type="radio" name="timer" checked={seconds === value} onChange={() => setSeconds(value)} />
                  <span>{value} s</span>
                </label>
              ))}
            </div>
            {devices.length > 1 && (
              <label className={styles.device}>
                Camera
                <select value={deviceId ?? ""} onChange={(event) => {
                  setCamera("opening");
                  setDeviceId(event.target.value || null);
                }}>
                  <option value="">Default</option>
                  {devices.map((device, i) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${i + 1}`}</option>)}
                </select>
              </label>
            )}
            {cutout === "loading" && camera === "live" && (
              <button type="button" className={`ruled ${styles.onDark}`} onClick={() => setCutout("skipped")}>Shoot without it</button>
            )}
            <button type="button" className={`slab ${styles.start}`} disabled={camera !== "live" || cutout === "loading"} onClick={start}>
              {shots.length ? `Take ${needed - shots.length} more` : `Start, ${needed} cuts`}
            </button>
          </div>
        )}
        <ol className={styles.tray} aria-label="Cuts taken" style={{ "--ratio": cellW / cellH, "--count": needed } as React.CSSProperties}>
          {Array.from({ length: needed }, (_, i) => (
            <li key={i} data-next={(running && i === shots.length) || undefined}>
              {shots[i] ? <ShotThumb image={shots[i].motion.at(-1)!} label={`Cut ${i + 1}`} /> : <span>{i + 1}</span>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
