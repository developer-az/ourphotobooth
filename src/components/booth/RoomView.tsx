"use client";

import { useEffect, useRef, useState } from "react";
import { roomFile, type RoomId } from "@/lib/rooms";
import openings from "@/lib/rooms/openings.json";
import { allowTilt, openSphere, type Sphere } from "@/lib/sphere";
import styles from "./RoomView.module.css";

// Same order as the layout overrides in BoothStep.module.css.
const landscape = "(max-height: 520px) and (orientation: landscape)";
const portrait = "(max-width: 900px)";

/** Stand inside the booth and look around. Without WebGL, or until the room has loaded, a still picture shows the same view. */
export default function RoomView({ id, name }: { id: RoomId; name: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const sphere = useRef<Sphere | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [shown, setShown] = useState<RoomId | null>(null);
  const [works, setWorks] = useState(true);
  const [moved, setMoved] = useState(false);
  const [tilt, setTilt] = useState<"none" | "offer" | "on">("none");

  useEffect(() => {
    // A canvas keeps its graphics context for life, so every visit to this step gets a new one.
    const view = document.createElement("canvas");
    view.className = styles.sphere;
    view.tabIndex = 0;
    view.setAttribute("role", "application");
    holder.current!.append(view);
    canvas.current = view;
    sphere.current = openSphere(view, () => setMoved(true), () => setWorks(false));
    if (!sphere.current) view.remove();
    setWorks(!!sphere.current);
    if (sphere.current && "DeviceOrientationEvent" in window && matchMedia("(pointer: coarse)").matches) setTilt("offer");
    return () => {
      sphere.current?.close();
      sphere.current = null;
      view.remove();
    };
  }, []);

  useEffect(() => {
    const stop = new AbortController();
    const sideways = matchMedia(landscape);
    const narrow = matchMedia(portrait);
    const look = () => openings[id][sideways.matches ? "landscape" : narrow.matches ? "portrait" : "desktop"];
    sphere.current?.show({ large: roomFile(id, "sphere"), small: roomFile(id, "sphere-small") }, look, stop.signal)
      .then(() => {
        if (!stop.signal.aborted) setShown(id);
      })
      .catch(() => {});
    return () => stop.abort();
  }, [id]);

  const ready = works && shown === id;
  useEffect(() => {
    const view = canvas.current;
    if (!view) return;
    view.setAttribute("aria-label", `Inside the ${name} booth. Look around with the arrow keys or by dragging.`);
    view.toggleAttribute("data-ready", ready);
    view.tabIndex = ready ? 0 : -1;
  }, [ready, name]);

  return (
    <div className={styles.view}>
      <picture>
        <source media={landscape} srcSet={roomFile(id, "still-landscape")} />
        <source media={portrait} srcSet={roomFile(id, "still-portrait")} />
        <img src={roomFile(id, "still")} fetchPriority="high" alt={ready ? "" : `Inside the ${name} booth`} className={styles.still} />
      </picture>
      <div ref={holder} />
      {ready && (tilt === "offer" ? (
        <button type="button" className={styles.hint} onClick={async () => {
          const allowed = await allowTilt().catch(() => false);
          if (allowed) sphere.current?.tilt(true);
          setTilt(allowed ? "on" : "none");
        }}>Look by moving your phone</button>
      ) : (
        <p className={styles.hint} data-gone={moved || tilt === "on" || undefined} aria-hidden="true">Drag to look around</p>
      ))}
    </div>
  );
}
