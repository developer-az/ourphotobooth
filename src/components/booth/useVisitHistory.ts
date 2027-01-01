"use client";

import { useCallback, useEffect, useRef } from "react";
import { setGate } from "@/components/BackGate";

const BOOTH = "/booth";

/**
 * Gives every step of the visit its own entry in the browser's history, so Back
 * goes one step back. Entry 0 is the first step and the steps follow in order.
 */
export function useVisitHistory({ canShow, onShow, mayLeave, onLeaveAsked }: {
  /** Whether a step can be shown with what the visitor has so far. */
  canShow: (step: number) => boolean;
  onShow: (step: number) => void;
  mayLeave: () => boolean;
  /** The visitor went back past the first step while there is something to lose. */
  onLeaveAsked: () => void;
}) {
  const at = useRef(0);
  const arrive = useRef<(() => void) | null>(null);
  const leaving = useRef(false);
  /** On the way back to the step on screen, after a jump out of the visit. */
  const returning = useRef(false);
  const latest = useRef({ canShow, onShow, mayLeave, onLeaveAsked });
  useEffect(() => {
    latest.current = { canShow, onShow, mayLeave, onLeaveAsked };
  });

  useEffect(() => {
    // After a reload, or a return from another page, the visit starts over at its first entry.
    const old: unknown = window.history.state?.visit;
    if (typeof old === "number" && old > 0) window.history.go(-old);
    else window.history.replaceState({ ...window.history.state, visit: 0 }, "");

    const move = (event: PopStateEvent) => {
      const step: unknown = event.state?.visit;
      if (window.location.pathname !== BOOTH || typeof step !== "number") {
        if (leaving.current || latest.current.mayLeave()) return;
        // Step back in before the router acts on it, then ask.
        event.stopImmediatePropagation();
        window.history.go(1);
        if (!returning.current) latest.current.onLeaveAsked();
        returning.current = true;
        return;
      }
      // The page stays the same, so the router has nothing to do.
      event.stopImmediatePropagation();
      if (returning.current && step !== at.current) {
        // The jump skipped a few steps, so this is only the first one. Nothing on screen changes.
        window.history.go(at.current - step);
        return;
      }
      returning.current = false;
      if (step === at.current) return;
      if (step > at.current && !latest.current.canShow(step)) {
        window.history.go(at.current - step);
        return;
      }
      at.current = step;
      arrive.current?.();
      arrive.current = null;
      latest.current.onShow(step);
    };
    setGate(move);
    return () => setGate(null);
  }, []);

  /** Goes to a step. `then` runs together with the change of step. */
  const go = useCallback((step: number, then?: () => void) => {
    if (step > at.current) {
      at.current = step;
      window.history.pushState({ visit: step }, "");
      then?.();
      latest.current.onShow(step);
    } else if (step < at.current) {
      arrive.current = then ?? null;
      window.history.go(step - at.current);
    }
  }, []);

  const leave = useCallback(() => {
    leaving.current = true;
    window.history.go(-at.current - 1);
  }, []);

  return { go, leave };
}
