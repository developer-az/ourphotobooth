"use client";

import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { boothById, type BoothId } from "@/lib/booths";
import { CAMERA_HELP, facesVisitor, openCamera, problemFrom, stopCamera, type CameraProblem } from "@/lib/camera";
import type { Darkroom } from "@/lib/darkroom";
import type { Take } from "@/lib/develop.worker";
import type { Layout } from "@/lib/layouts";
import { roomFile } from "@/lib/rooms";
import { loadSegmenter, releaseSegmenter } from "@/lib/segmenter";
import type { Reading } from "@/lib/light";
import { movingScale, shrink, type Shot } from "@/lib/shots";
import { shutter, tick, unlockSound } from "@/lib/sound";
import { Studio } from "@/lib/studio";
import ShotThumb from "./ShotThumb";
import styles from "./ShootStep.module.css";

type Cutout = "none" | "loading" | "on" | "failed";

/** How long the fresh photo stays on the monitor. */
const REVIEW = 900;
/** How long the last cuts may take to develop before the visit goes on without them. */
const DEVELOP_LIMIT = 8_000;
/** How long the backdrop may fail, as when a face fills the lens, before the shoot pauses. Nothing is taken meanwhile. */
const MISS_LIMIT = 2_000;
const MOTION_EVERY = 110;
const MOTION_KEEP = 10;
const TIMERS = [3, 5, 8];

export default function ShootStep({ darkroom, booth, layout, shots, onShots, onDone, onBack, onOwn }: {
  darkroom: Darkroom;
  booth: BoothId;
  layout: Layout;
  /** Every cut so far, also those from an earlier round. */
  shots: Shot[];
  onShots: (shots: Shot[]) => void;
  onDone: (shots: Shot[]) => void;
  onBack: () => void;
  onOwn: () => void;
}) {
  const [camera, setCamera] = useState<"opening" | "live" | CameraProblem>("opening");
  const [attempt, setAttempt] = useState(0);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [cutout, setCutout] = useState<Cutout>(booth === "own" ? "none" : "loading");
  const [downloaded, setDownloaded] = useState(0);
  const [retry, setRetry] = useState(0);
  const [seconds, setSeconds] = useState(5);
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(0);
  const [developing, setDeveloping] = useState(false);
  const [empty, setEmpty] = useState(false);
  /** The cut just taken, shown over the live view for a moment. */
  const [review, setReview] = useState<ImageData | null>(null);
  const [mirror, setMirror] = useState(true);

  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const taken = useRef<Shot[]>(shots);
  const roll = useRef({ on: false, deadline: 0, holdUntil: 0, second: -1, wait: 5000 });
  const live = useRef(false);
  const mirrored = useRef(true);
  const wrapUp = useRef<(pause: number) => void>(() => {});
  const desk = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  // Camera.
  useEffect(() => {
    let wanted = true;
    let stream: MediaStream | null = null;
    const view = video.current!;
    const run = roll.current;
    const fail = (problem: CameraProblem) => {
      if (!wanted) return;
      live.current = false;
      run.on = false;
      setRunning(false);
      setCount(null);
      setCamera(problem);
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return fail("insecure");
      try {
        const opened = await openCamera(deviceId);
        if (!wanted) return stopCamera(opened);
        stream = opened;
        opened.getVideoTracks()[0]?.addEventListener("ended", () => fail("lost"));
        view.srcObject = opened;
        await view.play();
        if (!wanted) return;
        // Lost while it was starting: the "ended" event has already said so.
        if (opened.getVideoTracks()[0]?.readyState === "ended") return fail("lost");
        mirrored.current = facesVisitor(opened);
        setMirror(mirrored.current);
        live.current = true;
        setCamera("live");
        const all = await navigator.mediaDevices.enumerateDevices();
        if (wanted) setDevices(all.filter((device) => device.kind === "videoinput" && device.deviceId));
      } catch (error) {
        stopCamera(stream);
        fail(problemFrom(error));
      }
    })();
    return () => {
      wanted = false;
      live.current = false;
      stopCamera(stream);
      view.srcObject = null;
    };
  }, [attempt, deviceId]);

  const needed = layout.shots;
  const { w: cellW, h: cellH } = layout.cells[0];
  const moving = movingScale(layout);

  // Live view and the automatic sequence share one clock. It outlives a lost camera, so the cuts do too.
  useEffect(() => {
    const view = video.current!;
    const run = roll.current;
    const studio = new Studio(canvas.current!, { w: cellW, h: cellH }, moving, booth === "own");
    let cutting: ImageSegmenter | null = null;
    let ready = booth === "own";
    let nextRender = 0;
    /** When the backdrop started to fail, or 0 while it works. */
    let missed = 0;
    let frame = 0;
    let lastTime = -1;
    let nextMotion = 0;
    /** The moments before now, for the moving print. Never more than MOTION_KEEP frames. */
    let motion: Take[] = [];
    let reviewing = false;
    let ending: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const fail = () => {
      if (closed) return;
      cancelAnimationFrame(frame);
      run.on = false;
      cutting = null;
      motion = [];
      setCount(null);
      setRunning(false);
      setReview(null);
      setCutout("failed");
    };
    const room = darkroom.open(booth, cellW, cellH, moving);
    if (booth !== "own") {
      Promise.all([room, loadSegmenter((kb) => {
        if (!closed) setDownloaded(kb);
      })]).then(([scene, model]) => {
        if (closed || !scene) return;
        studio.hang(scene.full, scene.half);
        cutting = model;
      }).catch(fail);
    }
    const pending: Promise<void>[] = [];

    /** Swaps a cut for the same frame with its finer edge, once that is ready. */
    const develop = async (id: number, take: Take, reading: Reading) => {
      const pair = await darkroom.still(id, take, reading);
      if (!pair || closed) return;
      const { picture: still, flipped } = pair;
      const thumb = shrink(still, Math.round(cellW / 2));
      taken.current = taken.current.map((shot) => (shot.id === id ? { ...shot, still, flipped, thumb } : shot));
      onShots(taken.current);
    };

    /** On to the pick table, once the last cuts have developed. */
    const finish = (pause: number) => {
      if (ending) return;
      run.on = false;
      setDeveloping(true);
      ending = setTimeout(() => {
        const leave = () => {
          if (!closed) onDone(taken.current);
        };
        ending = setTimeout(leave, DEVELOP_LIMIT);
        void Promise.allSettled(pending).then(leave);
      }, pause);
    };
    wrapUp.current = finish;

    const snap = (now: number) => {
      const id = taken.current.reduce((max, shot) => Math.max(max, shot.id), 0) + 1;
      const { picture: still, flipped } = studio.still();
      const shot: Shot = { id, still, flipped, thumb: shrink(still, Math.round(cellW / 2)), person: studio.whereabouts() };
      const reading = studio.light();
      const take = reading && studio.take(false);
      darkroom.keep(id, motion.slice(1 - MOTION_KEEP), reading);
      taken.current = [...taken.current, shot];
      if (reading && take) pending.push(develop(id, take, reading).catch(() => {}));
      shutter();
      onShots(taken.current);
      setReview(shot.still);
      setFlash((n) => n + 1);
      setCount(null);
      reviewing = true;
      motion = [];
      run.second = -1;
      run.holdUntil = now + REVIEW;
      run.deadline = now + REVIEW + run.wait;
      if (taken.current.length >= needed) finish(REVIEW + 300);
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (ending) return;
      if (reviewing && now >= run.holdUntil) {
        reviewing = false;
        setReview(null);
      }
      if (!live.current) {
        lastTime = -1;
        missed = 0;
        motion = [];
        return;
      }
      if (booth !== "own" && !cutting) return;
      if (now >= nextRender && view.readyState >= 2 && view.videoWidth && view.currentTime !== lastTime) {
        lastTime = view.currentTime;
        try {
          studio.mirrored = mirrored.current;
          if (!studio.render(view, cutting)) {
            missed ||= now;
            if (now - missed > MISS_LIMIT) fail();
            return;
          }
          missed = 0;
          nextRender = now + studio.interval;
          if (now >= nextMotion) {
            nextMotion = now + MOTION_EVERY;
            motion.push(studio.take(true));
            if (motion.length > MOTION_KEEP) motion.shift();
          }
          if (!ready) {
            ready = true;
            setCutout("on");
            darkroom.warm();
          }
        } catch {
          return fail();
        }
        setEmpty(studio.coverage !== null && studio.coverage < 0.015);
      }
      if (missed || !run.on || lastTime < 0 || now < run.holdUntil) return;
      const left = run.deadline - now;
      const second = Math.ceil(left / 1000);
      if (left <= 0) {
        try { snap(now); } catch { fail(); }
      }
      else if (second !== run.second) {
        run.second = second;
        setCount(second);
        if (second <= 3) tick(second === 1);
      }
    };
    frame = requestAnimationFrame(loop);

    // A hidden tab stops drawing. Start the current countdown again on return.
    const back = () => {
      if (missed) missed = performance.now();
      if (document.visibilityState === "visible" && run.on) {
        run.deadline = performance.now() + run.wait;
        motion = [];
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      clearTimeout(ending);
      document.removeEventListener("visibilitychange", back);
      studio.dispose();
      darkroom.shut();
    };
  }, [darkroom, booth, cellW, cellH, moving, needed, onShots, onDone, retry]);

  const start = () => {
    unlockSound();
    const run = roll.current;
    if (taken.current.length >= needed || (booth !== "own" && cutout !== "on")) return;
    run.wait = seconds * 1000;
    run.deadline = performance.now() + run.wait + 400;
    run.holdUntil = 0;
    run.second = -1;
    run.on = true;
    setRunning(true);
  };

  const stop = () => {
    roll.current.on = false;
    setRunning(false);
    setCount(null);
  };

  // The buttons change when the shoot starts and stops. Keep the keyboard on the one that matters.
  const ran = useRef(false);
  useEffect(() => {
    if (running || ran.current) desk.current?.querySelector<HTMLElement>("[data-main]:enabled")?.focus({ preventScroll: true });
    ran.current = running;
  }, [running]);

  const takeNow = useCallback(() => {
    const run = roll.current;
    const now = performance.now();
    if (run.on && now > run.holdUntil) run.deadline = now;
  }, []);

  const shooting = (running && camera === "live") || developing;
  const enough = shots.length >= layout.cells.length;
  const full = shots.length >= needed;
  const cuts = shots.length === 1 ? "1 cut" : `${shots.length} cuts`;
  const problem = !developing && camera !== "opening" && camera !== "live" ? CAMERA_HELP[camera] : null;
  const info = boothById(booth);
  const notice =
    developing ? "Developing your cuts." :
    cutout === "loading" ? `Preparing ${info.name}${downloaded ? ` · ${(downloaded / 1024).toFixed(1)} MB loaded` : "…"}`
    : cutout === "failed" ? `Backdrop unavailable. Shooting paused.${shots.length ? ` Saved ${cuts}.` : ""}`
    : full ? "All your cuts are taken."
    : empty && camera === "live" ? "Nobody in the picture yet. Step in front of the camera."
    : "";

  return (
    <div className={styles.booth} data-booth={booth}>
      <h1 ref={title} tabIndex={-1} className="visuallyHidden">{booth === "own" ? "Shoot in your own room" : `Shoot in the ${info.name} booth`}</h1>
      <div className={styles.set}>
        <div className={styles.lamp} aria-hidden="true" />
        <div className={styles.monitor} style={{ "--ratio": cellW / cellH } as React.CSSProperties}>
          {/* The booth's own display. It sits beside the picture, so it never covers a face. */}
          <div className={styles.display} aria-hidden="true">
            <span className={styles.counter}><b>{shooting ? Math.min(shots.length + (review ? 0 : 1), needed) : shots.length}</b>/{needed}</span>
            <span className={styles.count}>{running && count !== null && <span key={count}>{count}</span>}</span>
            <span className={styles.rolling} data-on={shooting || undefined} />
          </div>
          <div className={styles.screen}>
            <canvas ref={canvas} className={styles.view} role="img"
              aria-label={`${mirror ? "Mirrored live view" : "Live view"} of your picture. Tone and frame come later.`} />
            <video ref={video} className={styles.source} playsInline muted aria-hidden="true" tabIndex={-1} />
            {booth !== "own" && cutout !== "on" && (
              <div className={styles.review} style={{ background: `center / cover url(${roomFile(booth, "wall")})` }} />
            )}
            {review && <div className={styles.review}><ShotThumb image={review} /></div>}
            {camera === "opening" && !developing && <p className={styles.cover}>Turning on the camera. Choose Allow if your browser asks.</p>}
            {problem && (
              <div className={styles.cover} role="alert">
                <h2>{problem.title}</h2>
                <p>{problem.body}{shots.length > 0 && ` Your ${cuts} ${shots.length === 1 ? "is" : "are"} safe.`}</p>
                <button type="button" className={`slab ${styles.retry}`} onClick={() => {
                  title.current?.focus({ preventScroll: true });
                  setCamera("opening");
                  setAttempt((n) => n + 1);
                }}>Try again</button>
              </div>
            )}
            {flash > 0 && <div key={flash} className={styles.flash} />}
          </div>
        </div>
        <div className={styles.lamp} aria-hidden="true" />
      </div>

      <div className={styles.desk} ref={desk}>
        <p className={styles.notice} role="status">{notice}</p>
        <p className="visuallyHidden" aria-live="polite">{shots.length ? `${shots.length} of ${needed} taken` : ""}</p>
        {shooting ? (
          <div className={styles.row}>
            <button type="button" data-main className={styles.remote} onClick={takeNow} disabled={developing}>
              <span className={styles.remoteDot} aria-hidden="true" />
              Take it now
            </button>
            <button type="button" className={`ruled ${styles.onDark}`} onClick={stop} disabled={developing}>Stop</button>
          </div>
        ) : cutout === "failed" && !problem ? (
          <div className={styles.row}>
            <button type="button" className={`ruled ${styles.onDark}`} onClick={onBack}>Back</button>
            <button type="button" className={`slab ${styles.start}`} onClick={() => {
              releaseSegmenter();
              setDownloaded(0);
              setCutout(booth === "own" ? "none" : "loading");
              setRetry((n) => n + 1);
            }}>Try again</button>
            {booth !== "own" && <button type="button" className={`ruled ${styles.onDark}`} onClick={onOwn}>Use my own room instead</button>}
            {enough && <button type="button" className={`ruled ${styles.onDark}`} onClick={() => wrapUp.current(0)}>Pick from these {shots.length}</button>}
          </div>
        ) : (
          <div className={styles.row}>
            <button type="button" className={`ruled ${styles.onDark}`} onClick={onBack}>Back</button>
            {!full && (
              <div className={styles.timer} role="radiogroup" aria-labelledby="timer">
                <span id="timer" className={styles.timerName}>Timer</span>
                {TIMERS.map((value) => (
                  <label key={value}>
                    <input type="radio" name="timer" checked={seconds === value} onChange={() => setSeconds(value)} />
                    <span>{value} s</span>
                  </label>
                ))}
              </div>
            )}
            {devices.length > 1 && !full && (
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
            {!full && (
              <button type="button" data-main className={`slab ${styles.start}`} disabled={camera !== "live" || cutout === "loading" || cutout === "failed"} onClick={start}>
                {shots.length ? `Take ${needed - shots.length} more` : `Start, ${needed} cuts`}
              </button>
            )}
            {enough && (
              <button type="button" data-main={full || undefined} className={full ? `slab ${styles.start}` : `ruled ${styles.onDark} ${styles.enough}`} onClick={() => wrapUp.current(0)}>
                {full ? "Pick your cuts" : `Pick from these ${shots.length}`}
              </button>
            )}
          </div>
        )}
        <ol className={styles.tray} aria-label="Cuts taken" style={{ "--ratio": cellW / cellH, "--count": needed } as React.CSSProperties}>
          {Array.from({ length: needed }, (_, i) => (
            <li key={i} data-next={(running && i === shots.length) || undefined}>
              {shots[i] ? <ShotThumb image={shots[i].thumb} label={`Cut ${i + 1}`} /> : <span>{i + 1}</span>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
