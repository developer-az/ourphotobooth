"use client";

import type { ImageSegmenter } from "@mediapipe/tasks-vision";
import { useCallback, useEffect, useRef, useState } from "react";
import { boothById, type BoothId } from "@/lib/booths";
import { CAMERA_HELP, facesVisitor, openCamera, problemFrom, stopCamera, type CameraProblem } from "@/lib/camera";
import type { Darkroom } from "@/lib/darkroom";
import type { Head } from "@/lib/depth";
import type { Take } from "@/lib/develop.worker";
import type { Layout } from "@/lib/layouts";
import { loadSegmenter, releaseSegmenter } from "@/lib/segmenter";
import type { Reading } from "@/lib/light";
import { movingScale, shrink, type Shot } from "@/lib/shots";
import { focus, shutter, strobe, tick, unlockSound } from "@/lib/sound";
import { Studio } from "@/lib/studio";

export interface ShootProps {
  darkroom: Darkroom;
  booth: BoothId;
  layout: Layout;
  /** Every cut so far, also those from an earlier round. */
  shots: Shot[];
  onShots: (shots: Shot[]) => void;
  onDone: (shots: Shot[]) => void;
  onBack: () => void;
  onOwn: () => void;
}

type Cutout = "none" | "loading" | "on" | "failed";

/** How long the fresh photo stays on the monitor. */
const REVIEW = 900;
/** How long a station shows all the cuts together before the visitor steps out. They develop meanwhile. */
const HANDOVER = 1500;
/** How long the last cuts may take to develop before the visit goes on without them. */
const DEVELOP_LIMIT = 8_000;
/** How long the backdrop may fail, as when a face fills the lens, before the shoot pauses. Nothing is taken meanwhile. */
const MISS_LIMIT = 2_000;
const MOTION_EVERY = 110;
const MOTION_KEEP = 10;
export const TIMERS = [3, 5, 8];

/** What the clock knows between two renders. A station reads it every frame. */
export interface Beat {
  /** Milliseconds until the next cut, or null while nothing counts down. */
  left: number | null;
  wait: number;
  /** Where the visitor's head is. */
  head: Head;
  /** When the last cut was taken. */
  cut: number;
}

/** The camera, the live picture and the automatic sequence. `machine` adds the sounds of a real station. */
export function useShoot({ darkroom, booth, layout, shots, onShots, onDone }: ShootProps, machine: boolean) {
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
  const beat = useRef<Beat>({ left: null, wait: 5000, head: [0, 0], cut: 0 });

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
      if (machine) strobe();
      shutter();
      beat.current.cut = now;
      onShots(taken.current);
      setReview(shot.still);
      setFlash((n) => n + 1);
      setCount(null);
      reviewing = true;
      motion = [];
      run.second = -1;
      run.holdUntil = now + REVIEW;
      run.deadline = now + REVIEW + run.wait;
      if (taken.current.length >= needed) finish(REVIEW + (machine ? HANDOVER : 300));
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      beat.current.left = run.on && !ending && live.current && !missed && now >= run.holdUntil ? Math.max(0, run.deadline - now) : null;
      beat.current.wait = run.wait;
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
          beat.current.head = studio.place;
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
        if (second <= 3) (machine && second === 1 ? focus : tick)(second === 1);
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
  }, [darkroom, booth, cellW, cellH, moving, needed, onShots, onDone, retry, machine]);

  const start = useCallback(() => {
    unlockSound();
    const run = roll.current;
    if (taken.current.length >= needed || (booth !== "own" && cutout !== "on")) return;
    run.wait = seconds * 1000;
    run.deadline = performance.now() + run.wait + 400;
    run.holdUntil = 0;
    run.second = -1;
    run.on = true;
    setRunning(true);
  }, [booth, cutout, needed, seconds]);

  const stop = useCallback(() => {
    roll.current.on = false;
    setRunning(false);
    setCount(null);
  }, []);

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

  const reopen = useCallback(() => {
    setCamera("opening");
    setAttempt((n) => n + 1);
  }, []);
  const choose = useCallback((id: string | null) => {
    setCamera("opening");
    setDeviceId(id);
  }, []);
  const reload = useCallback(() => {
    releaseSegmenter();
    setDownloaded(0);
    setCutout(booth === "own" ? "none" : "loading");
    setRetry((n) => n + 1);
  }, [booth]);
  const pick = useCallback(() => wrapUp.current(0), []);

  return {
    video, canvas, beat, camera, cutout, downloaded, seconds, setSeconds, running, count, flash, developing, empty, review, mirror,
    devices, deviceId, shooting, enough, full, cuts, problem, info, needed, cellW, cellH, start, stop, takeNow, reopen, choose, reload, pick,
  };
}
