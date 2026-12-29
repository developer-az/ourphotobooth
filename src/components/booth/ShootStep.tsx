"use client";

import { useEffect, useRef } from "react";
import { roomFile } from "@/lib/rooms";
import { stationOf } from "@/lib/station";
import ShotThumb from "./ShotThumb";
import Station from "./Station";
import { TIMERS, useShoot, type ShootProps } from "./useShoot";
import styles from "./ShootStep.module.css";

/** A booth with a rendered camera station is shot at that. The others keep the plain desk for now. */
export default function ShootStep(props: ShootProps & { quiet: boolean; onSound: () => void }) {
  const station = stationOf(props.booth);
  return station ? <Station {...props} station={station} /> : <PlainDesk {...props} />;
}

function PlainDesk(props: ShootProps) {
  const { booth, shots, onBack, onOwn } = props;
  const {
    video, canvas, camera, cutout, downloaded, seconds, setSeconds, running, count, flash, developing, empty, review, mirror,
    devices, deviceId, shooting, enough, full, cuts, problem, info, needed, cellW, cellH, start, stop, takeNow, reopen, choose, reload, pick,
  } = useShoot(props, false);
  const desk = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  // The buttons change when the shoot starts and stops. Keep the keyboard on the one that matters.
  const ran = useRef(false);
  useEffect(() => {
    if (running || ran.current) desk.current?.querySelector<HTMLElement>("[data-main]:enabled")?.focus({ preventScroll: true });
    ran.current = running;
  }, [running]);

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
                  reopen();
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
            <button type="button" className={`slab ${styles.start}`} onClick={reload}>Try again</button>
            {booth !== "own" && <button type="button" className={`ruled ${styles.onDark}`} onClick={onOwn}>Use my own room instead</button>}
            {enough && <button type="button" className={`ruled ${styles.onDark}`} onClick={pick}>Pick from these {shots.length}</button>}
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
                <select value={deviceId ?? ""} onChange={(event) => choose(event.target.value || null)}>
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
              <button type="button" data-main={full || undefined} className={full ? `slab ${styles.start}` : `ruled ${styles.onDark} ${styles.enough}`} onClick={pick}>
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
