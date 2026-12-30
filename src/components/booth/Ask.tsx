"use client";

import { useLayoutEffect, useRef } from "react";
import styles from "./Ask.module.css";

export interface Question {
  title: string;
  body: string;
  /** Label of the button that goes ahead. */
  yes: string;
  /** Label of the button that changes nothing. */
  no: string;
  onYes: () => void;
}

/** Asks before something is lost. Escape and a tap outside both mean no. */
export default function Ask({ question, inside, onClose }: { question: Question; /** Asked on a booth's monitor instead of the shop's paper. */ inside?: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Close before React detaches the dialog so the browser restores focus.
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className={styles.ask} data-inside={inside || undefined} aria-labelledby="ask-title" aria-describedby="ask-body"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        if (event.target !== ref.current) return;
        const box = ref.current.getBoundingClientRect();
        const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
        if (!inside) onClose();
      }}>
      <h2 id="ask-title">{question.title}</h2>
      <p id="ask-body">{question.body}</p>
      <div className={styles.answers}>
        <button type="button" className={inside ? styles.stay : "slab"} onClick={onClose}>{question.no}</button>
        <button type="button" className={inside ? styles.go : "ruled"} onClick={() => {
          onClose();
          question.onYes();
        }}>{question.yes}</button>
      </div>
    </dialog>
  );
}
