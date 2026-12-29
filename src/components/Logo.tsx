import { NAME, weightAt } from "@/lib/wordmark";

/** The name as drawn on the prints. `width` is about how wide it is shown, in pixels, and sets the weight of the lines. */
export default function Logo({ width, className }: { width: number; className?: string }) {
  return (
    <svg viewBox={`-8 -160 ${NAME.width + 16} 216`} className={className} role="img" aria-label="OurPhotobooth">
      <path d={NAME.line} fill="none" stroke="currentColor" strokeWidth={weightAt(width)} strokeLinejoin="round" />
      <path d={NAME.lens} fill="currentColor" />
    </svg>
  );
}
