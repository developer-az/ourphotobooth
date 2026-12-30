"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Press } from "react";
import { roomFile } from "@/lib/rooms";
import { curtain, hum, key, relay, unlockSound } from "@/lib/sound";
import { BUTTONS, contentOf, onto, openStage, shapeFor, stationFile, stationShapes, type ButtonId, type Mood, type Shape, type Stage } from "@/lib/station";
import ShotThumb from "./ShotThumb";
import { TIMERS, useShoot, type ShootProps } from "./useShoot";
import styles from "./Station.module.css";

type Part = ButtonId | "remote";

/** Where the visitor holds the remote: middle, top and width in shares of the picture. */
const HAND: Record<Shape, { x: number; y: number; w: number }> = {
  desktop: { x: 0.707, y: 0.762, w: 0.118 },
  portrait: { x: 0.655, y: 0.712, w: 0.158 },
  landscape: { x: 0.873, y: 0.575, w: 0.105 },
};
/** Milliseconds from the first look into the booth until everything is on. Anything the visitor does ends it at once. */
const ARRIVAL = { parted: 420, shut: 300, left: 620, right: 740, screen: 860, end: 1250 };
/** A connection that delivers nothing for this long gets a word about it. */
const SLOW = 7_000;

/** Booths this page has already been into. Going back in skips the arrival. */
const entered = new Set<string>();

const none = () => Object.fromEntries(BUTTONS.map((id) => [id, 0])) as Record<ButtonId, number>;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The booth's own camera station: everything the visitor touches in the Shoot step is a part of it. */
export default function Station(props: ShootProps & { quiet: boolean; onSound: () => void }) {
  const { booth, shots, onBack, onOwn, quiet, onSound } = props;
  const shoot = useShoot(props);
  const {
    video, canvas, beat, camera, cutout, downloaded, seconds, setSeconds, running, count, flash, developing, empty, review, mirror,
    devices, deviceId, shooting, enough, full, cuts, problem, info, needed, cellW, cellH, start, stop, takeNow, reopen, choose, reload, pick,
  } = shoot;

  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLCanvasElement>(null);
  const remote = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [arrival, setArrival] = useState<"wait" | "in" | "done">(() => (entered.has(booth) || calm() ? "done" : "wait"));
  const [lost, setLost] = useState(false);
  const [down, setDown] = useState<Part | null>(null);
  const [said, setSaid] = useState<{ text: string; n: number } | null>(null);
  const [slow, setSlow] = useState(false);

  useLayoutEffect(() => {
    const box = stage.current!;
    const look = () => setSize({ w: box.clientWidth, h: box.clientHeight });
    const watch = new ResizeObserver(look);
    watch.observe(box);
    look();
    return () => watch.disconnect();
  }, []);

  const shape = size && shapeFor(size.w, size.h);
  const plan = shape && stationShapes(booth)[shape];

  // How large the station is on this screen, and where.
  const rest = useMemo(() => {
    if (!size || !plan) return null;
    const { left, right: edge, top, bottom } = contentOf(plan);
    // Beside a sideways monitor the remote reaches past the console.
    const right = shape === "landscape" ? Math.max(edge, HAND.landscape.x + HAND.landscape.w * 0.42) : edge;
    const wanted = Math.min((size.w * 0.965) / (right - left), (size.h * 0.985 * plan.ratio) / (bottom - top));
    const cover = Math.max(size.w, size.h * plan.ratio);
    const wide = Math.max(wanted, Math.min(cover, wanted * 1.04));
    const tall = wide / plan.ratio;
    const slide = (from: number, to: number, length: number, room: number) => {
      const at = room / 2 - ((from + to) / 2) * length;
      return length < room ? (room - length) / 2 : Math.min(0, Math.max(room - length, at));
    };
    return { wide, x: slide(left, right, wide, size.w), y: slide(top, bottom, tall, size.h) };
  }, [size, plan, shape]);

  // ---- what the monitor and the lamps should show
  const loading = cutout === "loading";
  const failed = cutout === "failed";
  const ready = camera === "live" && !loading && !failed && !full;
  const counting = running && count !== null && !review;
  const look = counting && count <= 2;
  const act = problem ? "again" : failed ? "reload" : full && !developing ? "pick" : running ? "now" : "start";
  const armed = !developing && (act !== "start" || ready);
  const label = act === "again" || act === "reload" ? "Try again" : act === "pick" ? "Pick your cuts" : act === "now" ? "Take it now"
    : shots.length ? `Take ${needed - shots.length} more` : `Start, ${needed} cuts`;

  const say = useCallback((text: string) => setSaid((old) => ({ text, n: (old?.n ?? 0) + 1 })), []);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 2600);
    return () => clearTimeout(timer);
  }, [said]);

  // A download that stands still says so before it gives up.
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), SLOW);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading, downloaded]);

  const target = useRef<{ lit: Record<ButtonId, number>; down: Part | null; tally: number; screen: number; lamps: number; blink: boolean; rest: typeof rest }>(null);
  useEffect(() => {
    target.current = {
      lit: { ...none(), sound: quiet ? 0 : 1, cam: said ? 1 : 0, stop: shooting && !developing ? 1 : 0, [`t${seconds}`]: 1 },
      down, tally: shooting ? 1 : 0, blink: camera === "opening", screen: 1, lamps: developing ? 0.62 : problem || failed ? 0.8 : 1,
      rest,
    };
  });

  // ---- pictures, lamps, flash
  useEffect(() => {
    if (!shape || !plan) return;
    let open = true;
    let stageGl: Stage | null = null;
    let frame = 0;
    const box = stage.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const lights = new Image();
    const parts = new Image();
    const mood: Mood = { lamps: [0, 0], door: 0, screen: 0, tint: [0.2, 0.2, 0.2], flash: 0, ring: 0, ringLevel: 0, tally: 0, lit: none(), down: none(), head: [0, 0] };
    const sample = document.createElement("canvas");
    sample.width = sample.height = 4;
    const tiny = sample.getContext("2d", { willReadFrequently: true })!;
    let sampled = 0;
    let began = entered.has(booth) || motion.matches ? -Infinity : 0;
    let clicked = began ? 3 : 0;
    let before = performance.now();
    let drawn = "";
    let pointer = [0, 0];
    let centerAt = Infinity;
    let shown = "";

    const come = (now: number) => {
      if (began) return;
      began = now;
      curtain();
      setArrival("in");
    };
    const settle = () => {
      if (began === -Infinity) return;
      began = -Infinity;
      clicked = 3;
      entered.add(booth);
      setArrival("done");
    };

    const paint = (now: number) => {
      frame = requestAnimationFrame(paint);
      const to = target.current;
      if (!to?.rest || !world.current) return;
      const step = Math.min(100, now - before);
      const still = motion.matches;
      if (still) settle();
      before = now;
      const ease = (from: number, goal: number, ms: number) => (still || Math.abs(goal - from) < 0.004 ? goal : from + (goal - from) * (1 - Math.exp(-step / ms)));

      const { wide, x, y } = to.rest;
      const place = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      if (place !== shown) world.current.style.transform = shown = place;

      // The arrival: the curtain falls shut behind the visitor, relays switch the lamps, the monitor wakes.
      const t = now - began;
      const since = began ? t : 0;
      if (began && since >= ARRIVAL.end) settle();
      for (const [n, at] of [ARRIVAL.left, ARRIVAL.right].entries()) if (began && clicked === n && since >= at) {
        clicked++;
        relay();
      }
      const rise = (at: number) => (began ? Math.min(1, Math.max(0, (since - at) / 160)) : 0);
      const blinkOn = (v: number) => (v > 0.25 && v < 0.45 ? 0.35 : v);
      mood.door = began ? Math.max(0, 1 - Math.max(0, since - 120) / ARRIVAL.shut) : 1;
      if (since < ARRIVAL.end) mood.lamps = [blinkOn(rise(ARRIVAL.left)) * to.lamps, blinkOn(rise(ARRIVAL.right)) * to.lamps];
      else mood.lamps = [ease(mood.lamps[0] || 1, to.lamps, 220), ease(mood.lamps[1] || 1, to.lamps, 220)];
      mood.screen = rise(ARRIVAL.screen) * to.screen;

      // One soft flash per cut.
      const after = now - beat.current.cut;
      const peak = still ? 0.3 : 1;
      mood.flash = !beat.current.cut || after > 1600 ? 0 : peak * (after < 34 ? after / 34 : Math.exp(-(after - 34) / (still ? 380 : 190)));
      if (mood.flash < 0.004) mood.flash = 0;

      // The ring around the lens fills as the cut comes closer.
      const { left, wait } = beat.current;
      mood.ring = left === null ? 0 : Math.min(1, 1 - (left - 260) / wait);
      mood.ringLevel = left === null ? 0 : left < 1500 ? 1 : 0.62;
      mood.tally = to.blink ? (still ? 0.5 : 0.35 + 0.35 * Math.sin(now / 420)) : ease(mood.tally, to.tally, 60);
      for (const id of BUTTONS) {
        mood.lit[id] = ease(mood.lit[id], to.lit[id], 55);
        mood.down[id] = to.down === id ? 1 : ease(mood.down[id], 0, 35);
      }

      // The monitor and its hit targets share one perspective. Depth behind it is in the shader.
      if (now >= centerAt || still) {
        pointer = [0, 0];
        centerAt = Infinity;
      }
      const [hx, hy] = still ? [0, 0] : beat.current.head;
      const lean = (axis: number, head: number) => still ? 0 : ease(mood.head[axis], Math.max(-1, Math.min(1, head + pointer[axis] * 0.82)), 180);
      mood.head = [lean(0, hx * 0.8), lean(1, hy * 0.6)];

      // The live picture tints what is around the monitor.
      if (now - sampled > 450 && canvas.current?.width) {
        sampled = now;
        tiny.drawImage(canvas.current, 0, 0, 4, 4);
        const { data } = tiny.getImageData(0, 0, 4, 4);
        const sum = [0, 0, 0];
        for (let i = 0; i < 64; i++) if (i % 4 < 3) sum[i % 4] += (data[i] / 255) ** 2.2 / 16;
        mood.tint = sum.map((v) => 0.08 + v * 0.9);
      }

      const glow = 0.12 + 0.88 * Math.max(mood.lamps[1], mood.door * 0.45) + mood.flash * 0.75;
      const hand = `${glow.toFixed(2)} ${mood.head[0].toFixed(2)} ${mood.head[1].toFixed(2)}`;
      if (hand !== box.dataset.hand) {
        box.dataset.hand = hand;
        box.style.setProperty("--glow", glow.toFixed(2));
        box.style.setProperty("--hx", mood.head[0].toFixed(2));
        box.style.setProperty("--hy", mood.head[1].toFixed(2));
        if (!stageGl) box.style.setProperty("--dark", (1 - Math.min(1, glow)).toFixed(2));
      }
      const view = glass.current;
      if (!stageGl || !view) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(box.clientWidth * dpr), Math.round(box.clientHeight * dpr)];
      const seen = [-x / wide, (-y / wide) * plan.ratio, box.clientWidth / wide, (box.clientHeight / wide) * plan.ratio];
      const state = JSON.stringify([w, h, seen, mood], (_, v) => (typeof v === "number" ? Math.round(v * 2000) : v));
      if (state === drawn) return;
      drawn = state;
      if (view.width !== w || view.height !== h) Object.assign(view, { width: w, height: h });
      stageGl.draw(mood, seen);
    };
    frame = requestAnimationFrame(paint);

    const room = box.querySelector<HTMLImageElement>("img[data-room]")!;
    const load = async () => {
      // The station itself comes first. Its lamps follow.
      await room.decode();
      if (!open) return;
      lights.src = stationFile(booth, `${shape}-light`);
      parts.src = stationFile(booth, `${shape}-parts`);
      await Promise.all([lights.decode(), parts.decode()]);
      if (!open || !glass.current) return;
      stageGl = openStage(glass.current, plan, [room, lights, parts], () => setLost(true));
      setLost(!stageGl);
    };
    load().catch(() => {
      if (open) setLost(true);
    }).finally(() => {
      if (open) come(performance.now());
    });
    // Nobody waits behind a curtain for a slow connection.
    const patience = setTimeout(() => come(performance.now()), 1500);
    const point = (event: PointerEvent) => {
      if (!event.isPrimary || motion.matches) return;
      centerAt = Infinity;
      pointer = [(event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1];
    };
    const release = (event: PointerEvent) => {
      // Even a tap shorter than one animation frame gets a small response.
      if (event.isPrimary && event.pointerType !== "mouse") centerAt = performance.now() + 110;
    };
    addEventListener("pointerdown", point, { passive: true });
    addEventListener("pointerup", release);
    addEventListener("pointercancel", release);
    addEventListener("pointermove", point, { passive: true });
    addEventListener("pointerdown", settle);
    addEventListener("keydown", settle);
    return () => {
      open = false;
      cancelAnimationFrame(frame);
      clearTimeout(patience);
      removeEventListener("pointermove", point);
      removeEventListener("pointerdown", point);
      removeEventListener("pointerup", release);
      removeEventListener("pointercancel", release);
      removeEventListener("pointerdown", settle);
      removeEventListener("keydown", settle);
      stageGl?.close();
    };
  }, [shape, plan, booth, beat, canvas]);

  // The fan runs while the visitor is in the booth and looking.
  useEffect(() => {
    let off: (() => void) | null = null;
    const turn = () => {
      if (document.visibilityState === "visible") off ??= hum();
      else {
        off?.();
        off = null;
      }
    };
    turn();
    addEventListener("pointerup", turn);
    document.addEventListener("visibilitychange", turn);
    return () => {
      removeEventListener("pointerup", turn);
      document.removeEventListener("visibilitychange", turn);
      off?.();
    };
  }, []);

  // ---- hands
  const release = useRef<ReturnType<typeof setTimeout>>(undefined);
  const push = useCallback((part: Part) => {
    unlockSound();
    clearTimeout(release.current);
    key(true, part === "remote");
    setDown(part);
  }, []);
  const lift = useCallback(() => setDown((old) => {
    if (old) key(false, old === "remote");
    return null;
  }), []);
  const tap = useCallback((part: Part) => {
    push(part);
    release.current = setTimeout(lift, 130);
  }, [push, lift]);
  useEffect(() => () => clearTimeout(release.current), []);

  const fire = useCallback(() => {
    if (!armed) return;
    if (act === "again") reopen();
    else if (act === "reload") reload();
    else if (act === "pick") pick();
    else if (act === "now") takeNow();
    else start();
  }, [armed, act, reopen, reload, pick, takeNow, start]);

  /** Fingers and mice press on the way down. Keys and screen readers get the same travel, only shorter. */
  const hands = (part: Part, on: boolean, action: () => void) => ({
    "aria-disabled": !on || undefined,
    onPointerDown: (event: Press) => {
      if (!event.button) push(part);
    },
    onPointerUp: lift,
    onPointerCancel: lift,
    onPointerLeave: lift,
    onClick: (event: { detail: number }) => {
      if (!event.detail) tap(part);
      if (on) action();
    },
  });

  // Starting and stopping put the keyboard on the remote, the one control that matters next.
  const ran = useRef(false);
  useEffect(() => {
    if (running !== ran.current) remote.current?.focus({ preventScroll: true });
    ran.current = running;
  }, [running]);

  // Space and Enter work the remote from anywhere in the booth, except on another control.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.key !== " " && event.key !== "Enter") || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (document.querySelector("dialog[open]")) return;
      const at = event.target as HTMLElement;
      if (event.defaultPrevented || at.isContentEditable || at.closest("button, a, input, select, textarea, form")) return;
      event.preventDefault();
      tap("remote");
      fire();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [tap, fire]);

  const swap = () => {
    if (devices.length < 2) return say(devices.length ? "This is the only camera" : "No other camera yet");
    const at = devices.findIndex((device) => device.deviceId === deviceId);
    const next = (Math.max(0, at) + 1) % devices.length;
    choose(devices[next].deviceId);
    say(`Camera ${next + 1} of ${devices.length}${devices[next].label ? `: ${devices[next].label.replace(/\s*\([^)]*\)$/, "")}` : ""}`);
  };

  // ---- the monitor
  let monitor = null;
  if (plan && rest && shape) {
    const tall = rest.wide / plan.ratio;
    const corners = plan.quad.map(([x, y]) => [x * rest.wide, y * tall]);
    const sw = Math.round(corners[1][0] - corners[0][0]);
    const sh = Math.round((sw * plan.screen[1]) / plan.screen[0]);
    const ratio = cellW / cellH;
    const column = shape === "landscape";
    const bar = column ? 88 : Math.round(Math.max(shape === "portrait" ? 56 : 42, Math.min(60, sh * 0.095)));
    const pw = column ? Math.min(sh * ratio, sw - bar) : Math.min((sh - bar) * ratio, sw);
    const ph = pw / ratio;
    const beside = (sw - pw) / 2;
    const below = sh - bar - ph;
    // The big number stands next to the picture where there is room, else in its corner, never over a face.
    const spot = column ? (sw - pw > 150 ? "column" : "corner") : below > 110 ? "below" : beside > 96 ? "beside" : "corner";
    monitor = { sw, sh, pw, ph, bar, beside, below, spot, column, lay: onto(sw, sh, corners), corners, wide: rest.wide, tall };
  }

  // All the cuts together, as large as the monitor allows under their line of text.
  const sheet = { across: 1, cut: 0 };
  if (monitor) for (let across = 1; across <= needed; across++) {
    const rows = Math.ceil(needed / across);
    const cut = Math.floor(Math.min((monitor.sw - 48 - 6 * across) / across, ((monitor.sh - 104 - 6 * rows) / rows) * (cellW / cellH)));
    if (cut > sheet.cut) Object.assign(sheet, { across, cut });
  }

  const message = developing ? { en: "Developing your cuts", ko: "사진을 현상하고 있어요" }
    : said ? { en: said.text, ko: "" }
    : camera === "opening" ? { en: "Turning on the camera", ko: "카메라를 켜고 있어요" }
    : loading ? { en: slow ? "Still loading. The connection is slow" : `Preparing ${info.name}${downloaded ? ` · ${(downloaded / 1024).toFixed(1)} MB` : ""}`, ko: "잠시만 기다려 주세요" }
    : look ? { en: "Look at the lens", ko: "렌즈를 보세요" }
    : full ? { en: "All your cuts are taken. Press to pick", ko: "버튼을 누르면 사진을 골라요" }
    : empty && camera === "live" ? { en: "Nobody in the picture yet", ko: "카메라 앞에 서 주세요" }
    : running ? null
    : shots.length ? { en: shape === "portrait" && enough ? `Press for ${needed - shots.length} more` : `Press the red button for ${needed - shots.length} more`, ko: "버튼을 누르면 이어서 찍어요" }
    : { en: "Press red to start", ko: "빨간 버튼으로 시작해요" };
  // Read out once each. The countdown itself only beeps.
  const spoken = problem || failed || look || camera === "opening" ? "" : developing ? "Developing your cuts." : said ? said.text
    : loading ? (slow ? "Still loading. The connection is slow." : `Preparing ${info.name}.`)
    : full ? "All your cuts are taken." : empty && camera === "live" ? "Nobody in the picture yet. Step in front of the camera." : "";

  const press = (id: ButtonId) => {
    const [x, y, a, b] = plan!.buttons[id];
    return { left: `${x * 100}%`, top: `${y * 100}%`, "--w": `${a * 2 * rest!.wide}px`, "--h": `${(b * 2 * rest!.wide) / plan!.ratio}px` } as CSSProperties;
  };
  const number = counting ? <span key={`${shots.length} ${count}`} className={styles.number} data-look={look || undefined}>{count}</span>
    : !shooting && ready && monitor?.spot !== "corner" ? <span className={styles.waiting}><b>{seconds}</b> sec</span> : null;
  const tray = (
    <ol className={styles.tray} aria-label="Cuts taken" style={{ "--ratio": cellW / cellH, "--count": needed } as CSSProperties}>
      {Array.from({ length: needed }, (_, i) => (
        <li key={i} data-next={(shooting && i === shots.length) || undefined}>
          {shots[i] ? <ShotThumb image={shots[i].thumb} label={`Cut ${i + 1}`} /> : <span>{i + 1}</span>}
        </li>
      ))}
    </ol>
  );
  const pose = Math.min(shots.length + (review ? 0 : 1), needed);
  const others = (failed || problem || (enough && !full && !shooting && !loading)) && !developing;
  const keys = others && (
    <div className={styles.keys}>
      {(problem || failed) && (
        <button type="button" className={styles.key} data-primary onClick={() => { tap("remote"); fire(); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.2-5.1M19 3.8v4.4h-4.4" /></svg>Try again
        </button>
      )}
      {failed && !problem && booth !== "own" && (
        <button type="button" className={styles.key} onClick={onOwn}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10.5 19v-5h3v5" /></svg>Use my own room instead
        </button>
      )}
      {enough && !full && (
        <button type="button" className={styles.key} onClick={pick}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13.5 16.5l2 2 4-4.5" /></svg>Pick from these {shots.length}
        </button>
      )}
    </div>
  );

  return (
    <div ref={stage} className={styles.stage} data-booth={booth} data-shape={shape ?? undefined} data-arrival={arrival} data-plain={lost || undefined} data-shooting={shooting || undefined}>
      <h1 tabIndex={-1} className="visuallyHidden">Shoot in the {info.name} booth</h1>
      <p className="visuallyHidden" role="status">{spoken}</p>
      <p className="visuallyHidden" aria-live="polite">{shots.length ? `${shots.length} of ${needed} taken` : ""}</p>
      <div className={styles.machine}>
      {plan && shape && monitor && (
        <div className={styles.back} style={{ transform: `translate(${rest!.x}px, ${rest!.y}px)`, width: monitor.wide, height: monitor.tall }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Made for this place, at this size. */}
          <img key={shape} data-room src={stationFile(booth, shape)} alt="" fetchPriority="high" />
        </div>
      )}
      <canvas ref={glass} key={shape ?? "none"} className={styles.gl} aria-hidden="true" />
      <div ref={world} className={styles.world} style={{ width: monitor?.wide, height: monitor?.tall }}>
        <div className={styles.screen} data-spot={monitor?.spot} data-column={monitor?.column || undefined}
          style={{ width: monitor?.sw, height: monitor?.sh, transform: monitor?.lay, "--bar": `${monitor?.bar}px`, "--pw": `${monitor?.pw}px`, "--ph": `${monitor?.ph}px`, "--beside": `${monitor?.beside}px` } as CSSProperties}>
          <div className={styles.picture}>
            <canvas ref={canvas} className={styles.view} role="img"
              aria-label={`${mirror ? "Mirrored live view" : "Live view"} of your picture. Tone and frame come later.`} />
            <video ref={video} className={styles.source} playsInline muted aria-hidden="true" tabIndex={-1} />
            {booth !== "own" && cutout !== "on" && <div className={styles.over} style={{ background: `center / cover url(${roomFile(booth, "wall")})` }} />}
            {review && <div className={styles.over}><ShotThumb image={review} /></div>}
            {running && review && shots.length < needed && <div key={`pose ${shots.length}`} className={styles.pose} aria-hidden="true"><i />{shots.length + 1}</div>}
            {monitor?.spot === "corner" && <div className={styles.corner} aria-hidden="true">{number}</div>}
            {flash > 0 && <div key={`flash ${flash}`} className={styles.flash} />}
          </div>
          {look && (monitor?.spot === "beside" ? ["left", "right"] : ["middle"]).map((side) => <div key={side} className={styles.look} data-side={side} aria-hidden="true"><i /><i /><i /></div>)}
          {monitor?.spot !== "corner" && <div className={styles.aside} aria-hidden="true">{number}</div>}
          {monitor?.spot === "beside" && <div className={styles.floor} aria-hidden="true"><i data-on={shooting || undefined} /><b>{shooting ? pose : shots.length}</b><span>/ {needed}</span></div>}
          <div className={styles.bar}>
            <span className={styles.counter} aria-hidden="true"><i data-on={shooting || undefined} /><b>{shooting ? pose : shots.length}</b>/{needed}</span>
            {message && <p className={styles.message} data-look={look || undefined} aria-hidden="true"><span>{message.en}</span>{message.ko && <span lang="ko">{message.ko}</span>}</p>}
            {!problem && !failed && keys}
            {tray}
          </div>
          {(problem || failed) && !developing && (
            <div className={styles.panel} role="alert">
              <svg className={styles.sign} viewBox="0 0 48 48" aria-hidden="true">
                <path d="M6 15h9l3-5h12l3 5h9v23H6z" /><circle cx="24" cy="26" r="7.5" />{problem && <path d="M7 43 41 5" />}
              </svg>
              <h2>{problem ? problem.title : "The backdrop did not load"}</h2>
              <p>{problem ? problem.body : "Shooting is paused, so your own room never ends up in a picture."}{shots.length > 0 && ` Your ${cuts} ${shots.length === 1 ? "is" : "are"} safe.`}</p>
              {keys}
            </div>
          )}
          {camera === "opening" && !developing && (
            <div className={styles.panel}>
              <svg className={styles.sign} data-wait viewBox="0 0 48 48" aria-hidden="true"><path d="M6 15h9l3-5h12l3 5h9v23H6z" /><circle cx="24" cy="26" r="7.5" /></svg>
              <h2>Turning on the camera</h2>
              <p>Choose Allow if your browser asks. Your pictures stay on this device.</p>
            </div>
          )}
          {developing && (
            <div className={styles.sheet} data-late={!!review || undefined} aria-hidden="true" style={{ "--across": sheet.across, "--cut": `${sheet.cut}px` } as CSSProperties}>
              <p><span>That was the last one</span><span lang="ko">수고했어요! 이제 사진을 골라요</span></p>
              <div>{shots.map((shot) => <ShotThumb key={shot.id} image={shot.thumb} />)}</div>
            </div>
          )}
          <div className={styles.sleep} aria-hidden="true" />
        </div>
        {plan && shape && monitor && (
          <>
            <div className={styles.reflection} data-column={monitor.column || undefined} aria-hidden="true"
              style={{ "--glass": `url(${stationFile(booth, shape)})`, clipPath: `polygon(${plan.quad.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})` } as CSSProperties} />
            <button type="button" className={styles.button} style={press("out")} aria-label="Back" title="Leave the booth" {...hands("out", !shooting, onBack)} />
            <button type="button" className={styles.button} style={press("sound")} aria-label="Booth sounds" aria-pressed={!quiet} title="Sound" {...hands("sound", true, onSound)} />
            <button type="button" className={styles.button} style={press("cam")} aria-label="Change camera" title="Change camera" {...hands("cam", !shooting && camera !== "opening", swap)} />
            <div role="radiogroup" aria-label="Timer" className={styles.timer}>
              {TIMERS.map((value) => {
                const id = `t${value}` as ButtonId;
                return (
                  <label key={value} className={styles.button} style={press(id)} data-lit={seconds === value || undefined} title={`${value} seconds`}
                    onPointerDown={() => push(id)} onPointerUp={lift} onPointerLeave={lift} onPointerCancel={lift}>
                    <input type="radio" name="timer" checked={seconds === value} disabled={shooting} onChange={() => setSeconds(value)} aria-label={`${value} seconds`} />
                  </label>
                );
              })}
            </div>
            <button type="button" className={styles.button} style={press("stop")} aria-label="Stop" title="Stop" {...hands("stop", shooting && !developing, stop)} />
            <button ref={remote} type="button" data-main className={styles.remote} aria-label={label} title={label}
              data-state={down === "remote" ? "down" : armed ? "on" : "off"} data-ready={(armed && !shooting) || undefined}
              style={{ left: `${HAND[shape].x * 100}%`, top: `${HAND[shape].y * 100}%`, width: `${HAND[shape].w * 100}%` }}
              {...hands("remote", armed, fire)}>
              <span style={{ backgroundImage: `url(${stationFile(booth, "remote")})` }} />
            </button>
          </>
        )}
      </div>
      </div>
      {arrival !== "done" && [0, 1].map((i) => <div key={i} className={styles.cloth} data-side={i ? "right" : "left"} aria-hidden="true" style={{ backgroundImage: `url(${stationFile(booth, "cloth")})` }} />)}
    </div>
  );
}
