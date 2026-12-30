"use client";

import { useEffect } from "react";

type Gate = (event: PopStateEvent) => void;
let gate: Gate | null = null;

/** The visit decides what the browser's Back does while it is open. */
export const setGate = (next: Gate | null) => {
  gate = next;
};

/**
 * Listens for Back and Forward ahead of the router. Listeners on the window run
 * in the order they were added, and effects of the layout run before the
 * router's own, so this has to live in the root layout.
 */
export default function BackGate() {
  useEffect(() => {
    const pass = (event: PopStateEvent) => gate?.(event);
    window.addEventListener("popstate", pass);
    return () => window.removeEventListener("popstate", pass);
  }, []);
  return null;
}
