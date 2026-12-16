# OurPhotobooth: Premium NYC K-Booth Overhaul Plan

**Audience:** a coding agent implementing this step by step. Follow the phases **in order**. Each task has exact files, code skeletons and an acceptance checklist. Do not skip the checklists.

**Goal:** turn the app from a cute pastel prototype into a premium experience that feels like walking into a Korean self-photo studio in Manhattan's K-Town (the "Haru Film / Life4Cuts" style booths):
- monochrome, film-like, editorial look
- pose prompts based on memes you can reenact (Roll Safe "think about it", the money-math thinking face, Drake yes/no, and more)
- every cheap element (emoji stickers, pastel dots, neo-brutal buttons, white-box JPEG cat, gray progress bar) replaced by handmade art with depth: die-cut glossy stickers, procedural paper and film textures, 3D print-out animation, tilting 3D strip
- an *experience*: curtain → pick frame → pick pose pack → shoot with countdown, sound and flash → strip "prints" out of a slot and develops → decorate → take home (photo, live video, GIF, print sheet, share)

---

## 0. Ground rules for the implementing agent

1. **Brand safety.** The app is *inspired by* Korean self-photo studios. **Never** use the names "Haru Film", "Life4Cuts", "Photoism", or copy their logos or frame art. The product name stays **OurPhotobooth**. Also do not use these marks: "I ❤ NY" (New York State trademark), MTA subway route bullets, Pokémon or Marvel names. Use generic substitutes (listed below).
2. **No meme photos.** Do not download or bundle meme images. Memes are shown as **our own pose pictograms (stick-figure SVGs generated from data) plus text**. Meme *names* as short labels are fine.
3. **Only add the dependencies named in this file.** Pin exact versions with `npm i -E`.
4. After **every task**: run `npm run lint` and `npm run build`. Both must pass with zero errors before you commit.
5. One phase = one commit series = one PR. Commit messages: `feat(phase-N): <what>`.
6. Anything that touches `window`, `document`, `navigator`, canvas or the camera lives in a `"use client"` file. Components that use them at import time are loaded with `dynamic(..., { ssr: false })`.
7. Do not use `ctx.filter` on canvas. Safari does not support it. All image effects are done with pixel loops or composite operations (code below).
8. Respect `prefers-reduced-motion: reduce`: disable curtain, print, tilt and flicker animations (show the end state instantly).
9. Keep CSS Modules (no Tailwind). Global tokens go in `src/app/globals.css`.
10. If a step is ambiguous, choose the simplest option that meets the acceptance checklist and leave a `// PLAN-NOTE:` comment.

---

## 1. Diagnosis of the current app (why it feels cheap)

| Area | Current | Problem |
|---|---|---|
| Export | `html2canvas` screenshots a hidden DOM copy (`PhotoEditor.tsx`) | Slow, CSS filters often missing in exports, GIF does a full DOM screenshot **per frame**, preview ≠ output |
| GIF | adds frames for 3 loops | `repeat: 0` already loops forever, so the 3 loops just triple file size and time |
| Filters | CSS `filter` strings duplicated in `Camera.tsx` and `PhotoEditor.tsx` | Not film-like, cannot be baked reliably, no grain or halation |
| Capture | `getScreenshot()` JPEG base64 every 100 ms for 3 s | ~30 data-URLs per shot, heavy memory, no crop to slot aspect, so framing is not WYSIWYG |
| Stickers | 10 emoji | Look different on each OS and read as "cheap" |
| Visual | pastel pink dots, Gaegu font, offset-shadow buttons | Toy look, not premium |
| Mascot | `cat.png` is actually a JPEG with a white box, hidden by `mix-blend-mode: multiply` | Halo artifacts, 380 KB each |
| Flow | Layout → Camera → Edit, reset = `window.location.reload()` | No retake, no reveal moment, no sound, no sharing |
| Leftovers | `app/page.module.css` (create-next-app template, unused), `console.log` in editor, `booth.module.css` debug classes | Noise |

---

## 2. Target architecture

**The key decision: one canvas compositor.**
Every output (editor preview, PNG, JPG, GIF frames, live video, print sheet) is drawn by **one pure function** `renderStrip(ctx, state, opts)`. Preview equals export, and export gets fast and deterministic. `html2canvas` is removed.

```
src/
  app/
    layout.tsx                 (modified: fonts, tokens, dark shell)
    page.tsx                   (rewritten: landing "storefront" scene)
    booth/page.tsx             (rewritten: state machine host)
    globals.css                (rewritten: design tokens)
  components/
    ui/Button.tsx, Button.module.css
    ui/Segmented.tsx, Segmented.module.css
    ui/Sheet.tsx, Sheet.module.css            (bottom sheet on mobile, side panel on desktop)
    landing/Storefront.tsx, Storefront.module.css
    landing/Curtain.tsx, Curtain.module.css
    booth/FramePicker.tsx, FramePicker.module.css
    booth/PosePackPicker.tsx, PosePackPicker.module.css
    booth/CameraStage.tsx, CameraStage.module.css
    booth/PoseCard.tsx, PoseCard.module.css
    booth/ShotReview.tsx, ShotReview.module.css
    booth/PrintReveal.tsx, PrintReveal.module.css
    booth/Decorate.tsx, Decorate.module.css
    booth/StickerLayer.tsx, StickerLayer.module.css
    booth/Takeaway.tsx, Takeaway.module.css
    PosePictogram.tsx
    StripCanvas.tsx            (canvas that calls renderStrip; scales to fit)
    TiltCard.tsx, TiltCard.module.css
    Navbar.tsx / Footer.tsx    (restyled; keep "made for eva" dedication)
    RoamingCat.tsx             (kept, uses transparent WebP)
  lib/
    types.ts
    layouts.ts
    themes/index.ts, themes/paper.ts, themes/nightMono.ts, themes/subwayTile.ts,
    themes/cabCheck.ts, themes/film35.ts, themes/bodega.ts
    compositor.ts              (renderStrip, drawCover, print sheet)
    film/presets.ts, film/applyFilm.ts, film/grain.ts
    camera/useCamera.ts, camera/capture.ts
    stickers/registry.ts, stickers/bake.ts
    poses/poses.ts, poses/packs.ts
    audio.ts
    export.ts                  (png/jpg/gif/video/share/print)
    fonts.ts
    boothMachine.ts            (reducer)
  public/
    stickers/<pack>/<id>.svg   (handmade SVG stickers)
    mascot/cat.webp, mascot/cat_sleeping.webp   (transparent)
docs/PREMIUM_BOOTH_PLAN.md
```

**Delete when their phase is done:** `components/LayoutSelector.*`, `components/Camera.*`, `components/PhotoEditor.*`, `app/page.module.css`, `app/booth/booth.module.css` (replace it), `public/{file,globe,next,vercel,window}.svg`, `public/cat.png`, `public/cat_sleeping.png` (after the WebP versions exist).
**Remove deps when Phase 1 is done:** `html2canvas`, `file-saver`, `@types/file-saver`, `react-draggable`, `react-webcam`. **Keep** `gif.js` and `public/gif.worker.js`.

---

## 3. Design system (Phase 0)

### 3.1 Tokens: replace `src/app/globals.css` entirely

```css
:root {
  /* Ink and paper: monochrome core, like K-booth studios */
  --ink: #0e0e0f;
  --ink-2: #1a1a1c;
  --ink-3: #2a2a2e;
  --paper: #f4f1ea;          /* warm photo paper */
  --paper-2: #e9e4d8;
  --mute: #8a8680;
  --line: rgba(244, 241, 234, 0.12);

  /* NYC accents, used sparingly (≤ 5% of any screen) */
  --cab: #f6c343;            /* taxi yellow */
  --rec: #e5372a;            /* REC / shutter red */
  --tile: #2f6f5e;           /* subway tile green */

  --radius-s: 8px;
  --radius-m: 14px;
  --radius-l: 22px;

  --shadow-1: 0 1px 1px rgba(0,0,0,.25), 0 8px 24px rgba(0,0,0,.25);
  --shadow-print: 0 2px 2px rgba(0,0,0,.2), 0 18px 40px -8px rgba(0,0,0,.45);

  --ease-out: cubic-bezier(.2, .8, .2, 1);
  --ease-spring: cubic-bezier(.34, 1.56, .64, 1);
  --t-fast: 160ms;
  --t-med: 320ms;
  --t-slow: 700ms;

  --font-display: var(--font-instrument-serif), "Times New Roman", serif;
  --font-sans: var(--font-geist-sans), system-ui, sans-serif;
  --font-mono: var(--font-geist-mono), ui-monospace, monospace;
  --font-hand: var(--font-nanum-pen), cursive;   /* handwritten date and captions */
}

* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: var(--ink); color: var(--paper); }
body {
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
  min-height: 100dvh;
}
/* Global film grain overlay over the entire UI (very subtle) */
body::after {
  content: ""; position: fixed; inset: -50%; pointer-events: none; z-index: 9999;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  opacity: .06; mix-blend-mode: overlay;
  animation: grain 1s steps(6) infinite;
}
@keyframes grain {
  0% { transform: translate(0,0) } 20% { transform: translate(-3%,2%) }
  40% { transform: translate(2%,-3%) } 60% { transform: translate(-2%,-1%) }
  80% { transform: translate(3%,3%) } 100% { transform: translate(0,0) }
}
@media (prefers-reduced-motion: reduce) { body::after { animation: none; } }

h1, h2, h3 { font-family: var(--font-display); font-weight: 400; letter-spacing: -0.01em; }
.eyebrow { font-family: var(--font-mono); font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: var(--mute); }
:focus-visible { outline: 2px solid var(--cab); outline-offset: 3px; }
```

### 3.2 Fonts: `src/lib/fonts.ts` (new) and `layout.tsx`

Use `next/font/google`. Remove the `@import url(fonts.googleapis.com...)` line. It is render-blocking and loads Gaegu and Nunito, which are no longer used.

```ts
// src/lib/fonts.ts
import { Geist, Geist_Mono, Instrument_Serif, Nanum_Pen_Script } from "next/font/google";
export const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
export const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
export const instrumentSerif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
export const nanumPen = Nanum_Pen_Script({ variable: "--font-nanum-pen", subsets: ["latin"], weight: "400" });

/** Canvas needs the REAL generated family names, not CSS variables. */
export const CANVAS_FONTS = {
  display: instrumentSerif.style.fontFamily,
  sans: geistSans.style.fontFamily,
  mono: geistMono.style.fontFamily,
  hand: nanumPen.style.fontFamily,
};
```

In `layout.tsx`, put all four `.variable` classes on `<body>`. Set `metadata.title = "OurPhotobooth: a little K-Town photo studio"`. Add `export const viewport = { themeColor: "#0e0e0f" }`.

> **Gotcha:** before any canvas text draw, call `await ensureFonts()`:
> ```ts
> export async function ensureFonts() {
>   await Promise.all(Object.values(CANVAS_FONTS).map(f => document.fonts.load(`48px ${f}`)));
> }
> ```
> If you skip this, the first export renders in Times New Roman.

### 3.3 UI primitives

- **Button**: variants `primary` (paper background, ink text, pill radius, 1px inner top highlight `inset 0 1px 0 rgba(255,255,255,.6)`, press = scale(.97)), `ghost` (transparent, 1px `--line` border), `shutter` (72 px circle, ring + red core, used only on the camera). Sizes `m` and `l`. No offset shadows.
- **Segmented**: pill track with a sliding thumb (`transform: translateX`), used for timer (3/5/10 s), mirror on/off, film preset.
- **Sheet**: `position: fixed; bottom: 0` on screens under 768 px with a drag handle; static side panel at 768 px and up.
- Microcopy is lowercase and editorial: "step inside", "pick your frame", "strike the pose", "developing…", "take it home". One Korean touch: show **"찰칵"** (the Korean sound word for a camera click) for 400 ms on the flash.

### 3.4 Phase 0 cleanup tasks
- [ ] Remove all `console.log` from `PhotoEditor.tsx` (it is rewritten later, but keep builds clean now).
- [ ] Delete `src/app/page.module.css` (unused).
- [ ] Create `public/mascot/cat.webp` and `cat_sleeping.webp` with transparent backgrounds. Run the script below **once**, then visually check the output. If halos remain, raise `THRESH` to 245.
  ```js
  // scripts/cutout-cat.mjs (run with: node scripts/cutout-cat.mjs ; needs `npm i -D -E sharp`)
  import sharp from "sharp";
  const THRESH = 240; // near-white pixels connected to the border become transparent
  for (const name of ["cat", "cat_sleeping"]) {
    const { data, info } = await sharp(`public/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info; const seen = new Uint8Array(w * h); const stack = [];
    for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
    while (stack.length) {
      const p = stack.pop(); if (seen[p]) continue; seen[p] = 1;
      const i = p * 4; if (Math.min(data[i], data[i+1], data[i+2]) < THRESH) continue;
      data[i + 3] = 0; const x = p % w, y = (p / w) | 0;
      if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1);
      if (y > 0) stack.push(p - w); if (y < h - 1) stack.push(p + w);
    }
    await sharp(data, { raw: { width: w, height: h, channels: 4 } }).resize(256).webp({ quality: 90 }).toFile(`public/mascot/${name}.webp`);
  }
  ```
- [ ] Update `RoamingCat.tsx` to use `/mascot/*.webp` and remove `mix-blend-mode: multiply` and `image-rendering: pixelated`. Add `filter: drop-shadow(0 6px 6px rgba(0,0,0,.35))`.

**Acceptance:** the site is dark ink with paper-colored text, there are no pastel dots, fonts load through next/font (check the Network tab: no fonts.googleapis.com CSS request), the cat has no white box, and lint and build pass.

---

## 4. Phase 1: Core engine (layouts, compositor, export)

### 4.1 `src/lib/types.ts`

```ts
export type Rect = { x: number; y: number; w: number; h: number };

export type LayoutId = "strip-4" | "strip-3" | "film-4" | "grid-4" | "grid-6" | "meme-2";

export interface Layout {
  id: LayoutId;
  name: string;              // "Classic 4-cut"
  sheet: "2x6" | "4x6" | "meme";
  canvas: { w: number; h: number };  // layout space in px at 300 dpi
  slots: Rect[];             // photo windows, in shot order
  captions?: Rect[];         // text boxes (meme-2)
  footer: Rect;              // branding / date area
}

/** One shot = a full-res still + low-res motion frames (for live photo/GIF/video). */
export interface Shot {
  still: HTMLCanvasElement;          // cropped to the slot aspect, mirrored if mirror=true
  motion: HTMLCanvasElement[];       // 12 frames, 480 px wide, same crop
  poseId?: string;
}

export interface StickerInstance {
  uid: string;
  kind: "image" | "text";
  defId?: string;            // image stickers
  text?: string;             // text stickers
  font?: "display" | "hand" | "mono";
  color?: string;
  x: number; y: number;      // CENTER, in layout space
  scale: number;             // 1 = def.defaultSize
  rotation: number;          // radians
  z: number;
}

export interface StripState {
  layout: Layout;
  themeId: string;
  filmId: string;
  shots: Shot[];
  stickers: StickerInstance[];
  captions: string[];        // same length as layout.captions (or [])
  date: Date;
}
```

### 4.2 `src/lib/layouts.ts`

Layout space uses **real print sizes at 300 dpi**: a 2×6 in strip is **600 × 1800 px**, and a 4×6 in print is **1200 × 1800 px**. Exports multiply by `scale` (default 2) for crisp output.

```ts
import { Layout, Rect } from "./types";

function column(count: number, o: { W: number; H: number; mx: number; top: number; gap: number; footerH: number }): { slots: Rect[]; footer: Rect } {
  const w = o.W - o.mx * 2;
  const h = (o.H - o.top - o.footerH - o.gap * (count - 1)) / count;  // strip-4 → 528×377.5 slots, 200px footer
  const slots = Array.from({ length: count }, (_, i) => ({ x: o.mx, y: o.top + i * (h + o.gap), w, h }));
  const last = slots[count - 1];
  return { slots, footer: { x: o.mx, y: last.y + last.h, w, h: o.H - (last.y + last.h) } };
}

function grid(cols: number, rows: number, o: { W: number; H: number; m: number; gap: number; footerH: number }) {
  const w = (o.W - o.m * 2 - o.gap * (cols - 1)) / cols;
  const h = (o.H - o.m * 2 - o.footerH - o.gap * (rows - 1)) / rows;
  const slots: Rect[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
    slots.push({ x: o.m + c * (w + o.gap), y: o.m + r * (h + o.gap), w, h });
  return { slots, footer: { x: o.m, y: o.H - o.m - o.footerH, w: o.W - o.m * 2, h: o.footerH } };
}

export const LAYOUTS: Record<string, Layout> = {
  "strip-4": { id: "strip-4", name: "Classic 4-cut", sheet: "2x6", canvas: { w: 600, h: 1800 },
    ...column(4, { W: 600, H: 1800, mx: 36, top: 36, gap: 18, footerH: 200 }) },
  "strip-3": { id: "strip-3", name: "Trio", sheet: "2x6", canvas: { w: 600, h: 1800 },
    ...column(3, { W: 600, H: 1800, mx: 36, top: 36, gap: 18, footerH: 200 }) },
  "film-4": { id: "film-4", name: "35mm Roll", sheet: "2x6", canvas: { w: 600, h: 1800 },
    ...column(4, { W: 600, H: 1800, mx: 84, top: 60, gap: 30, footerH: 160 }) },   // side room for sprockets
  "grid-4": { id: "grid-4", name: "Postcard 2×2", sheet: "4x6", canvas: { w: 1200, h: 1800 },
    ...grid(2, 2, { W: 1200, H: 1800, m: 36, gap: 18, footerH: 180 }) },
  "grid-6": { id: "grid-6", name: "Party 2×3", sheet: "4x6", canvas: { w: 1200, h: 1800 },
    ...grid(2, 3, { W: 1200, H: 1800, m: 36, gap: 18, footerH: 180 }) },
  "meme-2": { id: "meme-2", name: "Meme Panel", sheet: "meme", canvas: { w: 1200, h: 1500 },
    slots: [ { x: 36, y: 36, w: 630, h: 630 }, { x: 36, y: 684, w: 630, h: 630 } ],
    captions: [ { x: 684, y: 36, w: 480, h: 630 }, { x: 684, y: 684, w: 480, h: 630 } ],
    footer: { x: 36, y: 1314, w: 1128, h: 150 } },
};

export const slotAspect = (l: Layout, i: number) => l.slots[i].w / l.slots[i].h;
```

Add `src/lib/layouts.test.ts` (Vitest, see §10): every slot lies inside the canvas, slots do not overlap, and the footer lies inside the canvas.

### 4.3 `src/lib/compositor.ts`

```ts
import { StripState, Rect } from "./types";
import { THEMES } from "./themes";
import { getFilmed } from "./film/applyFilm";
import { drawGrain } from "./film/grain";
import { drawSticker } from "./stickers/bake";

export interface RenderOpts {
  scale?: number;            // output px per layout px (2 for export, fit-to-screen for preview)
  frame?: number | null;     // null = stills; n = motion frame n (for GIF/video/live)
  showGuides?: boolean;      // editor only: dashed caption boxes when empty
}

export function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, r: Rect) {
  const s = Math.max(r.w / sw, r.h / sh);
  const cw = r.w / s, ch = r.h / s;
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, r.x, r.y, r.w, r.h);
}

export function renderStrip(ctx: CanvasRenderingContext2D, st: StripState, o: RenderOpts = {}) {
  const scale = o.scale ?? 1;
  const L = st.layout;
  const theme = THEMES[st.themeId];
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingQuality = "high";

  theme.drawBackground(ctx, L);

  L.slots.forEach((r, i) => {
    const shot = st.shots[i % st.shots.length];   // fewer shots than slots → repeat
    if (!shot) { theme.drawEmptySlot(ctx, r, i); return; }
    const src = o.frame == null ? shot.still : shot.motion[Math.min(o.frame, shot.motion.length - 1)];
    const filmed = getFilmed(src, st.filmId);      // cached
    ctx.save();
    theme.clipSlot(ctx, r);                        // rounded rect or plain rect
    drawCover(ctx, filmed, filmed.width, filmed.height, r);
    drawGrain(ctx, r, st.filmId, o.frame ?? 0);    // animated grain per frame
    ctx.restore();
    theme.drawSlotOverlay?.(ctx, r, i);            // e.g. frame numbers on film-4
  });

  L.captions?.forEach((r, i) => theme.drawCaption(ctx, r, st.captions[i] ?? "", !!o.showGuides));

  theme.drawFooter(ctx, L, { date: st.date });

  [...st.stickers].sort((a, b) => a.z - b.z).forEach(s => drawSticker(ctx, s));
  ctx.restore();
}

/** New canvas at export size. */
export function renderToCanvas(st: StripState, o: RenderOpts = {}) {
  const scale = o.scale ?? 2;
  const c = document.createElement("canvas");
  c.width = Math.round(st.layout.canvas.w * scale);
  c.height = Math.round(st.layout.canvas.h * scale);
  renderStrip(c.getContext("2d")!, st, { ...o, scale });
  return c;
}

/** Real booth detail: a 4×6 print holding TWO copies of a 2×6 strip, with a cut line. */
export function renderPrintSheet(st: StripState, scale = 2) {
  if (st.layout.sheet !== "2x6") return renderToCanvas(st, { scale });
  const strip = renderToCanvas(st, { scale });
  const c = document.createElement("canvas");
  c.width = 1200 * scale; c.height = 1800 * scale;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(strip, 0, 0); ctx.drawImage(strip, 600 * scale, 0);
  ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.setLineDash([12 * scale, 10 * scale]); ctx.lineWidth = scale;
  ctx.beginPath(); ctx.moveTo(600 * scale, 0); ctx.lineTo(600 * scale, 1800 * scale); ctx.stroke();
  return c;
}
```

### 4.4 `src/components/StripCanvas.tsx`

- Props: `state: StripState`, `frame?: number | null`, `maxW: number`, `maxH: number`, `showGuides?: boolean`, `className?`.
- Compute `fit = min(maxW / L.w, maxH / L.h)` and `dpr = window.devicePixelRatio`. Set the canvas bitmap to `L.w * fit * dpr` and its CSS size to `L.w * fit`. Call `renderStrip(ctx, state, { scale: fit * dpr, frame, showGuides })`.
- Re-render inside `requestAnimationFrame` whenever `state` or `frame` changes. Coalesce: keep one pending rAF id.
- Expose `fit` through an `onFit(fit)` callback. The sticker overlay needs it.

### 4.5 `src/lib/export.ts`

```ts
export function canvasToBlob(c: HTMLCanvasElement, type: "image/png" | "image/jpeg", q = 0.92) {
  return new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error("toBlob failed"))), type, q));
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareOrDownload(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "OurPhotobooth" }); return; } catch { /* user cancelled → fall through */ }
  }
  download(blob, filename);
}

/** Boomerang GIF: forward then backward. repeat:0 already loops forever, so add the frames ONCE. */
export async function exportGif(st: StripState, onProgress: (p: number) => void): Promise<Blob> {
  const GIF = (await import("gif.js")).default;
  const n = Math.max(...st.shots.map(s => s.motion.length));
  const order = [...Array(n).keys(), ...[...Array(n).keys()].reverse().slice(1, -1)];
  const first = renderToCanvas(st, { scale: 0.6, frame: 0 });
  const gif = new GIF({ workers: 4, quality: 10, width: first.width, height: first.height, workerScript: "/gif.worker.js", repeat: 0 });
  for (const f of order) gif.addFrame(renderToCanvas(st, { scale: 0.6, frame: f }), { delay: 90 });
  return new Promise(res => { gif.on("progress", onProgress); gif.on("finished", res); gif.render(); });
}

/** Live video (MP4 on Safari, WebM elsewhere). Recorded in real time: frames/fps seconds. */
export async function exportVideo(st: StripState, onProgress: (p: number) => void): Promise<Blob> {
  const c = renderToCanvas(st, { scale: 1, frame: 0 });
  const ctx = c.getContext("2d")!;
  const fps = 12;
  const mime = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(m => MediaRecorder.isTypeSupported(m))!;
  const rec = new MediaRecorder(c.captureStream(fps), { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data);
  const stopped = new Promise(r => (rec.onstop = r));
  const n = Math.max(...st.shots.map(s => s.motion.length));
  const seq = [...Array(n).keys(), ...[...Array(n).keys()].reverse()];
  const loops = 3;
  rec.start();
  for (let k = 0; k < loops * seq.length; k++) {
    renderStrip(ctx, st, { scale: 1, frame: seq[k % seq.length] });
    onProgress(k / (loops * seq.length));
    await new Promise(r => setTimeout(r, 1000 / fps));
  }
  rec.stop(); await stopped;
  return new Blob(chunks, { type: mime.split(";")[0] });
}
```
File extension: `.mp4` if the mime type starts with `video/mp4`, otherwise `.webm`.

### 4.6 Phase 1 wiring

In this phase, rewrite the editor to use `StripCanvas` and `export.ts`, with a temporary `"natural"` film preset (identity LUT) and a temporary `"paper"` theme (see §6.1). Convert existing captured data URLs into `Shot` objects (draw each into a canvas). The old Camera is still used in this phase. After this phase, remove `html2canvas`, `file-saver`, `react-draggable`.

**Acceptance:**
- [ ] The PNG export is pixel-identical in content to the preview (same crop, stickers in the same spots).
- [ ] PNG export of `strip-4` takes under 1 s and is 1200×3600 px.
- [ ] The GIF is a boomerang, takes under 6 s for 4 shots, and has no 3× duplicated loops.
- [ ] "Print sheet" produces 2400×3600 with two strips and a dashed cut line.
- [ ] `html2canvas` no longer appears in `package.json`.

---

## 5. Phase 2: Camera and film look

### 5.1 `src/lib/camera/useCamera.ts`

This replaces `react-webcam`. The hook owns one `<video>` element.

```ts
export function useCamera(deviceId?: string) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null; let cancelled = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1440 } }
                          : { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        const v = videoRef.current!; v.srcObject = stream; v.muted = true; v.playsInline = true;
        await v.play(); setReady(true);
        setDevices((await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput"));
      } catch (e) { setError((e as Error).name); }   // NotAllowedError, NotFoundError, NotReadableError
    })();
    return () => { cancelled = true; stream?.getTracks().forEach(t => t.stop()); setReady(false); };
  }, [deviceId]);
  return { videoRef, devices, error, ready };
}
```
Error UI: `NotAllowedError` shows an illustrated card that says "the booth needs your camera" with platform hints. `NotFoundError` shows "no camera found". `NotReadableError` shows "another app is using the camera".

### 5.2 `src/lib/camera/capture.ts`

```ts
/** Draw the current video frame cropped to `aspect`, mirrored if requested, at width `outW`. */
export function grabFrame(v: HTMLVideoElement, aspect: number, outW: number, mirror: boolean) {
  const vw = v.videoWidth, vh = v.videoHeight;
  let cw = vw, ch = vw / aspect; if (ch > vh) { ch = vh; cw = vh * aspect; }
  const c = document.createElement("canvas");
  c.width = Math.round(outW); c.height = Math.round(outW / aspect);
  const ctx = c.getContext("2d")!;
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(v, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, c.width, c.height);
  return c;
}
```
- **Still:** `grabFrame(video, slotAspect, min(1600, video.videoWidth), mirror)`.
- **Motion:** a ring buffer of the last **12 frames at 8 fps** (≈1.5 s before the shutter), `grabFrame(..., 480, mirror)`. Start the interval when the countdown hits 2, and stop it at the shutter.
- Memory estimate: 6 shots × 12 frames × 480×(≤480)×4 B ≈ 66 MB worst case. Acceptable. Drop references on reset.

### 5.3 Film pipeline: `src/lib/film/`

**`presets.ts`** (curves are `[input, output]` control points, linearly interpolated):

```ts
export interface FilmPreset {
  id: string; name: string; blurb: string;
  mono?: boolean;
  r: [number, number][]; g: [number, number][]; b: [number, number][];
  sat: number;        // 1 = unchanged
  grain: number;      // 0..0.5 overlay alpha
  vignette: number;   // 0..0.6
  glow: number;       // 0..0.4  "pro-mist" soft glow (flattering skin, K-booth look)
  halation: number;   // 0..0.4  red bloom around highlights (cinema film)
  dateStamp?: boolean;// orange digicam date in the corner
}
const I: [number, number][] = [[0,0],[255,255]];
export const FILMS: FilmPreset[] = [
  { id: "studio-mono", name: "Studio Mono", blurb: "the classic booth black & white", mono: true,
    r: [[0,8],[60,48],[128,132],[200,214],[255,250]], g: [[0,8],[60,48],[128,132],[200,214],[255,250]], b: [[0,8],[60,48],[128,132],[200,214],[255,250]],
    sat: 1, grain: .28, vignette: .3, glow: .12, halation: 0 },
  { id: "k-bright", name: "K-Bright", blurb: "airy, soft, flattering", 
    r: [[0,22],[128,152],[255,255]], g: [[0,18],[128,145],[255,252]], b: [[0,26],[128,147],[255,252]],
    sat: .86, grain: .05, vignette: 0, glow: .3, halation: 0 },
  { id: "warm-400", name: "Warm 400", blurb: "portrait film, lifted blacks",
    r: [[0,14],[64,74],[128,140],[192,202],[255,250]], g: [[0,12],[64,66],[128,131],[192,196],[255,246]], b: [[0,22],[64,62],[128,120],[192,182],[255,232]],
    sat: .92, grain: .18, vignette: .2, glow: .1, halation: .15 },
  { id: "cine-night", name: "Cine Night", blurb: "teal shadows, warm neon",
    r: [[0,8],[64,52],[128,128],[192,206],[255,248]], g: [[0,16],[64,64],[128,126],[192,192],[255,240]], b: [[0,30],[64,80],[128,128],[192,176],[255,220]],
    sat: 1.05, grain: .22, vignette: .35, glow: .05, halation: .25 },
  { id: "flash-y2k", name: "Flash '04", blurb: "direct-flash digicam + date stamp",
    r: [[0,0],[64,58],[128,136],[192,210],[255,255]], g: [[0,0],[64,58],[128,134],[192,208],[255,255]], b: [[0,6],[64,66],[128,140],[192,212],[255,255]],
    sat: 1.12, grain: .08, vignette: 0, glow: 0, halation: 0, dateStamp: true },
  { id: "natural", name: "Natural", blurb: "no look", r: I, g: I, b: I, sat: 1, grain: 0, vignette: 0, glow: 0, halation: 0 },
];
export const FILM_BY_ID = Object.fromEntries(FILMS.map(f => [f.id, f]));
```

**`applyFilm.ts`**:

```ts
import { FILM_BY_ID, FilmPreset } from "./presets";

export function buildLut(pts: [number, number][]) {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0, k = 0; i < 256; i++) {
    while (k < pts.length - 2 && i > pts[k + 1][0]) k++;
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
    const t = Math.min(1, Math.max(0, (i - x0) / (x1 - x0)));
    lut[i] = y0 + (y1 - y0) * t;
  }
  return lut;
}
const LUTS = new Map<string, [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray]>();
function luts(p: FilmPreset) {
  if (!LUTS.has(p.id)) LUTS.set(p.id, [buildLut(p.r), buildLut(p.g), buildLut(p.b)]);
  return LUTS.get(p.id)!;
}

/** Pure pixel op: tone curves + saturation (+ mono). Mutates `img`. */
export function gradePixels(img: ImageData, p: FilmPreset) {
  const d = img.data; const [lr, lg, lb] = luts(p); const s = p.sat;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (p.mono) { r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b; }
    r = lr[r | 0]; g = lg[g | 0]; b = lb[b | 0];
    if (s !== 1 && !p.mono) { const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; r = y + (r - y) * s; g = y + (g - y) * s; b = y + (b - y) * s; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
}

/** Cheap blur that works everywhere: downscale 1/8 then upscale (bilinear). */
function softCopy(src: HTMLCanvasElement, factor = 8) {
  const s = document.createElement("canvas");
  s.width = Math.max(1, src.width / factor | 0); s.height = Math.max(1, src.height / factor | 0);
  s.getContext("2d")!.drawImage(src, 0, 0, s.width, s.height);
  return s;
}

export function applyFilmToCanvas(src: HTMLCanvasElement, p: FilmPreset): HTMLCanvasElement {
  const out = document.createElement("canvas"); out.width = src.width; out.height = src.height;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height); gradePixels(img, p); ctx.putImageData(img, 0, 0);

  if (p.glow > 0) {           // pro-mist: blurred copy, screen blend
    ctx.save(); ctx.globalAlpha = p.glow; ctx.globalCompositeOperation = "screen";
    ctx.drawImage(softCopy(out), 0, 0, out.width, out.height); ctx.restore();
  }
  if (p.halation > 0) {       // red bloom from highlights only
    const s = softCopy(out, 6); const sc = s.getContext("2d", { willReadFrequently: true })!;
    const hd = sc.getImageData(0, 0, s.width, s.height); const d = hd.data;
    for (let i = 0; i < d.length; i += 4) {
      const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      const k = Math.max(0, (y - 200) / 55);             // 0 below 200, 1 at 255
      d[i] = 255 * k; d[i + 1] = 60 * k; d[i + 2] = 20 * k;
    }
    sc.putImageData(hd, 0, 0);
    ctx.save(); ctx.globalAlpha = p.halation; ctx.globalCompositeOperation = "screen";
    ctx.drawImage(s, 0, 0, out.width, out.height); ctx.restore();
  }
  if (p.vignette > 0) {
    const g = ctx.createRadialGradient(out.width / 2, out.height / 2, Math.min(out.width, out.height) * .35,
                                       out.width / 2, out.height / 2, Math.hypot(out.width, out.height) / 2);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${p.vignette})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, out.width, out.height);
  }
  return out;
}

const CACHE = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();
export function getFilmed(src: HTMLCanvasElement, filmId: string) {
  let m = CACHE.get(src); if (!m) CACHE.set(src, (m = new Map()));
  if (!m.has(filmId)) m.set(filmId, applyFilmToCanvas(src, FILM_BY_ID[filmId]));
  return m.get(filmId)!;
}
```

**`grain.ts`**: build one 256×256 noise tile once (gray 128 ± ~40, approximately Gaussian: average of 3 randoms). In `drawGrain(ctx, rect, filmId, frame)`, if `grain > 0`, create a pattern from the tile, offset it by `(frame * 37) % 256, (frame * 91) % 256` so that grain **moves** in video like real film, set `globalCompositeOperation = "overlay"` and `globalAlpha = grain`, and fill the rect. If `dateStamp` is set, draw `'26 12 16`-style text (`'YY MM DD` from `st.date`) in `CANVAS_FONTS.mono`, color `#ff9a3c`, with `shadowColor` set to the same color and `shadowBlur` 8, in the bottom-right corner of the slot. Pass the date into `drawGrain` or split it into `drawDateStamp`.

### 5.4 Live preview in `CameraStage.tsx`

- The `<video>` element is hidden (`opacity: 0; position: absolute`). A visible `<canvas>` shows the preview.
- rAF loop: `grabFrame` into a reused preview canvas at width 720 (fall back to 480 if the average frame time over 30 frames is above 28 ms). Then `gradePixels` plus vignette and glow at preview quality. **Reuse canvases.** Do not allocate per frame in the preview loop. Write a `previewFilm(ctx, preset)` variant that grades in place on a provided context.
- The preview canvas uses the **current slot's aspect ratio**, so framing is WYSIWYG. Around it, show a darkened "letterbox" area with corner crop marks (four L-shaped 2 px paper lines).
- The film preset chooser sits under the viewfinder as horizontal chips, each with a **tiny live thumbnail** (render a 64 px version of the current preview frame every 500 ms with each preset). This is a premium touch.

### 5.5 Shot sequence (inside `CameraStage`)

```
for i in 0..shotsNeeded-1:
  show PoseCard(pose for shot i)  (if pose pack ≠ "free")
  wait for user: tap shutter / press Space    (or auto: "auto" toggle starts immediately after 1.2 s)
  countdown T (3 | 5 | 10, default 5 in meme mode, 3 otherwise):
     big numeral flips (see 5.6), beep() each second, pitch 660 Hz then 880 Hz on "1"
     at T≤2: start motion ring buffer
  shutter:
     still = grabFrame(...), stop ring buffer
     white flash div (opacity 1 → 0 over 350 ms), shutter() sound, navigator.vibrate?.(30)
     show "찰칵" for 400 ms
     thumbnail flies from the viewfinder into the filmstrip tray at the bottom (FLIP animation, 450 ms)
after all shots → ShotReview
```
**ShotReview:** a grid of the stills. Each has a **Retake** button that re-runs just that shot, then returns to the review. Primary CTA: "print it".

### 5.6 Countdown numeral
Big Instrument Serif numerals (clamp(120px, 30vw, 260px)), paper color, `mix-blend-mode: difference`. On change, the old numeral flips up (`rotateX(90deg)` with `transform-origin: bottom`) and the new one enters from `rotateX(-90deg)`, 260 ms, `--ease-out`. `aria-live="assertive"` on the wrapper. Remove the current `pulse` keyframes: they set `translate(-50%,-50%)` on an element positioned with `top: 20%`, which is a bug that makes it jump.

### 5.7 `src/lib/audio.ts` (synthesized, no audio files, no licensing)

```ts
let ac: AudioContext | null = null;
let muted = typeof localStorage !== "undefined" && localStorage.getItem("booth-muted") === "1";
export const setMuted = (m: boolean) => { muted = m; localStorage.setItem("booth-muted", m ? "1" : "0"); };
export const isMuted = () => muted;
function A() { ac ??= new AudioContext(); if (ac.state === "suspended") ac.resume(); return ac; }
function noise(a: AudioContext, dur: number) {
  const b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; return s;
}
export function beep(freq = 660, dur = 0.07) {
  if (muted) return; const a = A(), t = a.currentTime;
  const o = a.createOscillator(), g = a.createGain(); o.type = "sine"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}
export function shutter() {      // two mechanical clicks: curtain open + close
  if (muted) return; const a = A();
  [0, 0.085].forEach((dt, k) => {
    const t = a.currentTime + dt, n = noise(a, 0.05), f = a.createBiquadFilter(), g = a.createGain();
    f.type = "bandpass"; f.frequency.value = k ? 1800 : 3200; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    n.connect(f).connect(g).connect(a.destination); n.start(t); n.stop(t + 0.06);
  });
}
export function printer(dur = 2.4) { // motor whir: low-passed noise, amplitude-modulated at 14 Hz
  if (muted) return; const a = A(), t = a.currentTime;
  const n = noise(a, dur), f = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
  f.type = "lowpass"; f.frequency.value = 700; g.gain.value = 0.12; lfo.frequency.value = 14; lg.gain.value = 0.06;
  lfo.connect(lg).connect(g.gain); n.connect(f).connect(g).connect(a.destination);
  g.gain.setValueAtTime(0.12, t + dur - 0.2); g.gain.linearRampToValueAtTime(0, t + dur);
  n.start(t); lfo.start(t); n.stop(t + dur); lfo.stop(t + dur);
}
```
Add a mute toggle (speaker icon) in the Navbar's right side.

**Phase 2 acceptance:**
- [ ] The preview matches the captured still's crop exactly (test by holding an object at the preview edge).
- [ ] Switching the film preset in Decorate changes all photos and the change is reflected in PNG/GIF/video.
- [ ] Studio Mono looks contrasty with visible but fine grain. K-Bright looks airy and soft.
- [ ] Preview runs at 24 fps or more on a 2020+ laptop (log the average once in dev only).
- [ ] Retake replaces only that one shot.
- [ ] Space bar triggers the shutter. With sound muted, no audio plays.
- [ ] iOS Safari: the camera works (playsInline + muted), there is no `ctx.filter` usage, and the export downloads or opens the share sheet.

---

## 6. Phase 3: Handmade frames (themes) and stickers

### 6.1 Themes: `src/lib/themes/*`

```ts
export interface Theme {
  id: string; name: string; swatch: string;          // swatch = CSS background for the picker chip
  drawBackground(ctx: CanvasRenderingContext2D, L: Layout): void;
  clipSlot(ctx: CanvasRenderingContext2D, r: Rect): void;   // ctx.beginPath(); roundRect...; ctx.clip()
  drawEmptySlot(ctx: CanvasRenderingContext2D, r: Rect, i: number): void;
  drawSlotOverlay?(ctx: CanvasRenderingContext2D, r: Rect, i: number): void;
  drawCaption(ctx: CanvasRenderingContext2D, r: Rect, text: string, guides: boolean): void;
  drawFooter(ctx: CanvasRenderingContext2D, L: Layout, info: { date: Date }): void;
}
```
Everything is **drawn procedurally**: crisp at any export scale, no image assets to license, and it looks handmade because of seeded irregularity. Write `src/lib/themes/rand.ts` with a seeded PRNG (`mulberry32`) so exports are deterministic.

| id | Look | Drawing notes |
|---|---|---|
| `paper` | warm off-white photo paper | fill `#f4f1ea`; add 4,000 seeded specks (1 px, alpha .04 to .08, dark); footer: "OurPhotobooth" in Instrument Serif italic 54 px ink, date in Nanum Pen 40 px, `NEW YORK, NY` in mono 16 px letter-spaced |
| `night-mono` | the signature K-booth black strip | fill `#0e0e0f`; slots 4 px radius; footer: logo in paper color, a thin 1 px rule, `40.7480° N 73.9862° W` mono 14 px (approx. K-Town on W 32nd St), and the date |
| `film-35` | 35mm negative edge | fill `#141210`; sprocket holes: rounded rects 22×30 px every 52 px down both side margins, filled `#f4f1ea` at 0.9; edge printing in mono 14 px orange `#ff9a3c` rotated 90°: `OURPHOTO 400  ▸ 12  ▸ 12A` with frame numbers per slot; slot corners square |
| `subway-tile` | NYC subway station mosaic | background: 3:1 white tiles (40×13 px) in a running bond pattern with 2 px grout `#d8d2c4`, each tile's lightness jittered ±3% (seeded); footer: a mosaic band (border of 10 px squares alternating `--tile` and cream) and center text "OUR PHOTOBOOTH ST" in Geist 600 caps; **next to it, a plain circle with a heart (not an MTA route bullet)** |
| `cab-check` | yellow cab | `--cab` background; a two-row black/white checker band (16 px squares) across the top and above the footer; footer text in ink; slight inner shadow on slots (draw a `strokeRect` with `rgba(0,0,0,.18)` 3 px) |
| `bodega` | corner-store awning | cream background; top 120 px: an awning of alternating red/white vertical stripes with a **scalloped bottom edge** (arcs); footer hand-lettered "open 24 hrs ♥" in Nanum Pen; a small cat silhouette (path) sitting on the footer line, as a nod to the mascot |

**Hand-made irregularity helper** (use for footers and rules): `wobblyLine(ctx, x1, y1, x2, y2, amp = 1.2, seed)` draws a polyline with 24 segments, each offset by `(rand() - .5) * amp`. Use it for rules and cut lines so they look drawn with a pen.

`drawCaption` (meme-2): paper fill with a 2 px ink border, text centered and wrapped (write `wrapText(ctx, text, maxW)`), Geist 700, auto-shrink from 64 px down to 28 px until it fits. When the text is empty and `guides` is true, draw a dashed border with the placeholder "tap to add caption".

### 6.2 Sticker system

**Asset rules (handmade SVGs in `public/stickers/<pack>/<id>.svg`):**
- `viewBox="0 0 512 512"`, the subject fills about 80%, transparent background.
- Style: flat shapes with **3 tones per color** (base, shade toward bottom-right, highlight toward top-left) and **ink outlines of 10 to 14 px** with round joins. Slight hand-drawn irregularity: no perfect circles, so offset control points a little.
- **No SVG filters** (they are inconsistent in Safari when drawn into canvas). The "3D" look comes from `bake.ts` below.
- An optional higher-end path: any `.png` (512×512, transparent) placed in the same folder works the same, so 3D renders (Blender or Spline) can replace any SVG later without code changes.

**Packs and ids** (author each as an SVG; keep each file under 6 KB):
- `nyc`: `taxi`, `pizza-slice`, `bagel`, `pretzel`, `hot-dog`, `deli-cup` (blue Greek-key coffee cup reading "HAPPY TO SEE YOU", **not** the trademarked text), `torch` (Liberty-style torch), `big-apple` (red apple with "NYC" on a leaf), `metrocard-ish` (a generic yellow transit card labeled "OUR FARE"), `pigeon`, `bodega-cat`, `skyline-sticker` (a generic skyline with an Empire-ish spire)
- `meme`: `money-stack`, `dollar-bill`, `bills-rain` (several flying bills), `math-equations` (a scribble of `∫ x² π √ ÷ $` in hand style: the "money math" overlay), `flames`, `pixel-shades` (8-bit black sunglasses), `brain-1`, `brain-2`, `brain-3`, `brain-4` (progressively glowing; brain-4 has rays), `question-marks`, `sweat-drop`, `sparkle-eyes`, `clown-nose`, `thinking-bubble`
- `kbooth`: `hair-bow`, `bunny-ears`, `cat-ears`, `heart-hand` (finger heart), `blush` (two pink ovals), `crown`, `star-sparkle`, `ribbon-tape` (washi tape strip), `hearts-cluster`, `angel-halo`
- `text`: not files. Text stickers are created in the UI (see 6.4).

**`src/lib/stickers/registry.ts`:**
```ts
export interface StickerDef { id: string; pack: "nyc" | "meme" | "kbooth"; src: string; label: string; defaultSize: number /* layout px */ }
export const STICKERS: StickerDef[] = [ /* one entry per file above, defaultSize 160 (220 for overlays like bills-rain, math-equations, flames) */ ];
```

**`src/lib/stickers/bake.ts`: turn any flat asset into a glossy die-cut vinyl sticker:**
```ts
const BAKED = new Map<string, HTMLCanvasElement>();

export async function loadImage(src: string) {
  const img = new Image(); img.decoding = "async"; img.src = src; await img.decode(); return img;
}

/** White die-cut border + glossy highlight + soft lower shading. Output has padding for the border. */
export async function bake(def: StickerDef, px = 512): Promise<HTMLCanvasElement> {
  if (BAKED.has(def.id)) return BAKED.get(def.id)!;
  const img = await loadImage(def.src);
  const border = Math.round(px * 0.045), pad = border + 4;
  const c = document.createElement("canvas"); c.width = c.height = px + pad * 2;
  const ctx = c.getContext("2d")!;
  // 1) silhouette dilation: stamp the art in a circle → then paint it white
  const steps = 32;
  for (let k = 0; k < steps; k++) {
    const a = (k / steps) * Math.PI * 2;
    ctx.drawImage(img, pad + Math.cos(a) * border, pad + Math.sin(a) * border, px, px);
  }
  ctx.globalCompositeOperation = "source-in"; ctx.fillStyle = "#fffdf8"; ctx.fillRect(0, 0, c.width, c.height);
  // 2) art on top
  ctx.globalCompositeOperation = "source-over"; ctx.drawImage(img, pad, pad, px, px);
  // 3) gloss: diagonal highlight, only where pixels exist
  ctx.globalCompositeOperation = "source-atop";
  const g = ctx.createLinearGradient(0, 0, c.width, c.height);
  g.addColorStop(0, "rgba(255,255,255,.45)"); g.addColorStop(.35, "rgba(255,255,255,.08)");
  g.addColorStop(.36, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.14)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = "source-over";
  BAKED.set(def.id, c); return c;
}

/** Synchronous draw used by renderStrip; bake must have finished (preload on Decorate mount). */
export function drawSticker(ctx: CanvasRenderingContext2D, s: StickerInstance) {
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rotation);
  ctx.shadowColor = "rgba(0,0,0,.28)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  if (s.kind === "image") {
    const baked = BAKED.get(s.defId!); const def = STICKER_BY_ID[s.defId!];
    if (baked && def) { const size = def.defaultSize * s.scale; ctx.drawImage(baked, -size / 2, -size / 2, size, size); }
  } else {
    drawTextSticker(ctx, s);   // see 6.4
  }
  ctx.restore();
}
```
Preload: when Decorate mounts, `await Promise.all(STICKERS.map(bake))` while showing a tiny loading shimmer on the tray. The tray itself shows the **baked canvases** (convert each with `toDataURL` once, or draw into small tray canvases) so the tray looks identical to the output.

### 6.3 Sticker interactions: `StickerLayer.tsx`

The canvas draws the stickers. A transparent DOM overlay of the **same size** as the preview canvas gives hit targets and handles.

- For each sticker: an absolutely positioned `div` with `left = (s.x - size/2) * fit`, `top = (s.y - size/2) * fit`, `width = height = size * fit`, `transform: rotate(${s.rotation}rad)`, `touch-action: none`.
- **Drag** (pointerdown on the body): `setPointerCapture`, then on pointermove update `x += dx / fit`, `y += dy / fit`.
- **Scale + rotate handle** (a 28 px circle at the bottom-right corner, only on the selected sticker): on drag, `scale = scale0 * dist(center, p) / dist(center, p0)` (clamped to 0.3..4) and `rotation = rot0 + atan2(p - center) - atan2(p0 - center)`. Snap the rotation to 0 when within ±4° (also give a haptic tick).
- **Two-finger pinch** on mobile: track two pointers; scale by the distance ratio and rotate by the angle delta.
- Selected sticker: a 1 px dashed paper outline, plus a delete "×" chip at the top-right and "bring to front" / "duplicate" chips.
- Clicking empty space deselects. `Backspace`/`Delete` removes the selected sticker; `[`/`]` changes z.
- New stickers drop at the center of the strip with a little spring (scale 0.6 → 1 over 320 ms `--ease-spring`), applied as an animated `scale` in state through rAF.
- Keep an **undo stack** (last 30 sticker states) with `Cmd/Ctrl+Z`.

### 6.4 Text stickers
"Aa" button → a sheet with an input and 3 fonts (Display italic / Hand / Mono) and 5 colors (paper, ink, cab, rec, tile). Draw the text with a **die-cut outline**: `ctx.lineWidth = fontSize * .28; ctx.lineJoin = "round"; ctx.strokeStyle = "#fffdf8"; ctx.strokeText(...)`, then `fillText`. Double-click or tap a text sticker to edit it.

### 6.5 Decorate screen layout
- Desktop: strip preview center-left (`TiltCard` disabled while editing), and a right panel with tabs **Frame** (theme chips with swatches) · **Film** (preset chips with live mini-thumbnails rendered from shot 1) · **Stickers** (pack tabs with a grid of baked stickers) · **Text** · **Captions** (meme layouts only: one input per caption).
- Mobile: the strip fills the width; the panel becomes a bottom `Sheet` with the same tabs as horizontal pills.
- A "Live" toggle above the strip plays the motion frames at 8 fps through `StripCanvas frame={i}`. It is off by default while dragging stickers.

**Phase 3 acceptance:**
- [ ] No emoji anywhere in the UI or in outputs (`grep -rP "[\x{1F300}-\x{1FAFF}]" src` returns nothing).
- [ ] All 6 themes render correctly for all 6 layouts (generate a 6×6 contact sheet in a dev-only page `/dev/themes` and check it visually).
- [ ] Stickers have a white die-cut border, gloss and a drop shadow, and look the same in the tray, the preview and the export.
- [ ] Drag, scale, rotate and pinch all work; rotation snaps to 0; undo works.

---

## 7. Phase 4: Pose packs and meme mode

### 7.1 Data model: `src/lib/poses/poses.ts`

The coordinate system is **viewer space as seen in the mirrored preview**: x goes right, y goes down, the box `0..1 × 0..1` spans head-top to waist. "l" means the **viewer's left**.

```ts
export type Pt = [number, number];
export interface Skeleton {
  head: Pt; lS: Pt; rS: Pt; lE: Pt; rE: Pt; lW: Pt; rW: Pt; lH: Pt; rH: Pt;
  lHand?: HandShape; rHand?: HandShape; headTilt?: number /* degrees */; look?: "camera" | "left" | "right" | "up";
}
export type HandShape = "open" | "fist" | "point" | "thumb" | "v" | "heart" | "palm-out";
export interface PoseDef {
  id: string; title: string; aka?: string;
  people: 1 | 2 | 3;
  instruction: string;   // ≤ 70 chars, imperative
  face: string;          // ≤ 40 chars expression hint
  skeletons: Skeleton[]; // one per person, each in its own 0..1 box (rendered side by side)
  props?: string[];      // sticker ids auto-offered after capture ("add the props?")
  caption?: string;      // default caption for meme-2 layout
  trend?: "classic" | "2024" | "2025" | "2026";
}

const BASE = { head: [.5, .28] as Pt, lS: [.34, .52] as Pt, rS: [.66, .52] as Pt, lH: [.38, 1] as Pt, rH: [.62, 1] as Pt };
const L_DOWN = { lE: [.30, .75] as Pt, lW: [.30, .98] as Pt };
const R_DOWN = { rE: [.70, .75] as Pt, rW: [.70, .98] as Pt };
```

**Starter poses (implement all; the coordinates are given):**

| id | title | people | skeleton (deltas vs BASE) | instruction / face | props |
|---|---|---|---|---|---|
| `roll-safe` | Think About It | 1 | L_DOWN; rE `[.80,.45]`, rW `[.62,.22]`, rHand `point` | "tap your temple with one finger" / "smug half-smile, brows up" | `thinking-bubble` |
| `money-math` | The Money Math | 1 | head `[.52,.30]`, headTilt 12; rE `[.72,.72]`, rW `[.56,.40]` rHand `point` (finger on chin); lE `[.30,.74]`, lW `[.42,.78]` (arm folded under) | "finger on chin, stare into the void" / "squint like you're doing taxes" | `math-equations`, `dollar-bill` |
| `make-it-rain` | Make It Rain | 1 | lE `[.22,.40]`, lW `[.18,.18]` lHand `open`; rE `[.78,.40]`, rW `[.82,.18]` rHand `open` | "throw imaginary cash in the air" / "big boss grin" | `bills-rain`, `money-stack` |
| `drake-no` | Nah | 1 | head `[.46,.30]`, look `left`; L_DOWN; rE `[.78,.50]`, rW `[.62,.30]` rHand `palm-out` | "hand up, turn away" / "disgusted, eyes closed" | — (caption) |
| `drake-yes` | Yeah | 1 | head `[.53,.28]`; L_DOWN; rE `[.80,.55]`, rW `[.96,.45]` rHand `point` | "point to the side, approve" / "pleased little smile" | — |
| `shocked` | Shocked Face | 1 | lE `[.32,.70]`, lW `[.44,.36]` lHand `open`; rE `[.68,.70]`, rW `[.56,.36]` rHand `open` | "hands on cheeks" / "mouth wide open: O" | `question-marks` |
| `side-eye` | The Side-Eye | 1 | look `right`; lE `[.30,.74]`, lW `[.62,.72]`; rE `[.70,.74]`, rW `[.38,.70]` | "arms crossed, eyes to the side" / "lips pressed, judging" | — |
| `this-is-fine` | This Is Fine | 1 | lE `[.30,.78]`, lW `[.47,.68]`; rE `[.70,.78]`, rW `[.55,.66]` | "hold a cup at your chest, sip calmly" / "everything is fine :)" | `flames`, `deli-cup` |
| `hide-the-pain` | Hide The Pain | 1 | L_DOWN; rE `[.74,.72]`, rW `[.74,.50]` rHand `thumb` | "thumbs up" / "smile with your mouth, cry with your eyes" | `sweat-drop` |
| `deal-with-it` | Deal With It | 1 | headTilt -8; lE `[.30,.70]`, lW `[.40,.42]` lHand `fist`; R_DOWN | "chin up, adjust invisible shades" / "too cool" | `pixel-shades` |
| `point-at-each-other` | Pointing at Each Other | 2 | A: L_DOWN, rE `[.78,.55]`, rW `[.98,.50]` point · B: mirror of A (x → 1-x) | "point at your twin" / "accusing, same face" | — |
| `yelling-at-cat` | Yelling at the Cat | 2 | A: lE `[.30,.60]`, lW `[.50,.48]` point, rE `[.72,.62]`, rW `[.86,.40]` open · B: arms crossed (like side-eye), look `left` | "A: yell and point · B: be the confused cat" / "A: furious · B: unbothered" | `bodega-cat` |
| `distracted` | The Distracted One | 3 | A: look `right`, head turned; B: hands on hips (lE `[.18,.70]`, lW `[.36,.95]`, mirror on the right); C: walking past, look `left` | "middle person looks back at the right one" / "middle: whoa · left: offended" | — |
| `kombucha-1` / `kombucha-2` | Kombucha (yuck → hmm) | 1 | 1: rE `[.70,.72]`, rW `[.56,.42]` (hand at mouth) · 2: head tilt 10, rW at chin `[.56,.46]` | "1: first sip, yuck · 2: wait… actually?" | — |
| `galaxy-1`..`galaxy-4` | Expanding Brain 1–4 | 1 | 1: arms down · 2: hand on chin · 3: both hands at temples (lW `[.36,.26]`, rW `[.64,.26]`) · 4: arms wide up (lW `[.10,.10]`, rW `[.90,.10]`) | escalating "enlightenment" | `brain-1`..`brain-4` (one per shot) |
| **K-booth** | | | | | |
| `finger-heart` | Finger Heart | 1 | L_DOWN; rE `[.72,.74]`, rW `[.58,.56]` rHand `heart` | "cross thumb and index finger" / "cute wink" | `hearts-cluster` |
| `v-chin` | V Under Chin | 1 | lE `[.34,.72]`, lW `[.44,.48]` v; rE `[.66,.72]`, rW `[.56,.48]` v | "two peace signs under your chin" / "aegyo smile" | `blush` |
| `big-heart` | Big Heart | 1 | lE `[.20,.30]`, lW `[.48,.06]`; rE `[.80,.30]`, rW `[.52,.06]` | "arms over head, make a heart" / "big smile" | `star-sparkle` |
| `bunny` | Bunny Hop | 1 | lE `[.30,.36]`, lW `[.38,.10]` v; rE `[.70,.36]`, rW `[.62,.10]` v | "peace signs as bunny ears" | `bunny-ears` |
| `couple-heart` | Half Hearts | 2 | A: rE `[.80,.40]`, rW `[.98,.25]` (curved arm) · B: mirror | "each makes half a heart over your heads" | `hearts-cluster` |

Missing values come from `BASE`, `L_DOWN` and `R_DOWN`. For 2–3 people, each skeleton is in its own 0..1 box.

### 7.2 Packs: `src/lib/poses/packs.ts`

```ts
export interface PosePack { id: string; name: string; blurb: string; poses: string[]; layoutHint?: LayoutId; filmHint?: string; themeHint?: string }
export const PACKS: PosePack[] = [
  { id: "free", name: "Freestyle", blurb: "no prompts, just you", poses: [] },
  { id: "meme-classics", name: "Meme Classics", blurb: "reenact the internet", poses: ["roll-safe", "money-math", "shocked", "this-is-fine", "side-eye", "hide-the-pain"], filmHint: "flash-y2k" },
  { id: "money-moves", name: "Money Moves", blurb: "think rich, act rich", poses: ["money-math", "roll-safe", "make-it-rain", "deal-with-it"], layoutHint: "strip-4", themeHint: "cab-check" },
  { id: "galaxy-brain", name: "Galaxy Brain", blurb: "a 4-step awakening", poses: ["galaxy-1", "galaxy-2", "galaxy-3", "galaxy-4"], layoutHint: "strip-4", themeHint: "night-mono" },
  { id: "nah-yeah", name: "Nah / Yeah", blurb: "the 2-panel verdict (add captions)", poses: ["drake-no", "drake-yes"], layoutHint: "meme-2" },
  { id: "kombucha", name: "Plot Twist", blurb: "yuck… wait", poses: ["kombucha-1", "kombucha-2"], layoutHint: "meme-2" },
  { id: "k-booth", name: "K-Booth Classics", blurb: "the poses everyone does in K-Town", poses: ["finger-heart", "v-chin", "bunny", "big-heart"], filmHint: "k-bright", themeHint: "paper" },
  { id: "duo", name: "Duo", blurb: "for two (or three)", poses: ["point-at-each-other", "yelling-at-cat", "couple-heart", "distracted"] },
];
```
Rules: if a pack has fewer poses than the layout has shots, cycle through them; if it has more, use the first N. Picking a pack with a `layoutHint` **pre-selects** that layout (the user can still change it), and the hints pre-select film and theme the same way.

### 7.3 `PosePictogram.tsx`
An SVG with `viewBox="0 0 100 100"` per person (people sit side by side; the total width is `100 * people`):
- Torso: a path `lS → rS → rH → lH` filled with `currentColor` at 0.18 opacity, stroke 6.
- Limbs: lines `S→E→W` with `stroke-width: 7`, `stroke-linecap: round`, `stroke-linejoin: round`.
- Head: circle r=10 at `head`, rotated by `headTilt`. Add a small 2 px tick on the side the figure looks toward (`look`) as a nose cue.
- Hands: a glyph at the wrist by `HandShape`: `point` = a short line extending the forearm direction by 6; `v` = two short lines in a 30° fan; `heart` = a tiny heart path; `thumb` = a short vertical line up; `palm-out` = a small circle with 5 tick lines; `open` = circle r=3.5; `fist` = filled circle r=3.5.
- Color: `currentColor` (paper on dark backgrounds).
- Animate on mount: `stroke-dasharray` draw-on over 500 ms (skipped under reduced motion).

### 7.4 `PoseCard.tsx` (on the camera screen)
Shown at the top-left of the viewfinder (on mobile, above it): a frosted card (`backdrop-filter: blur(12px)`, `background: rgba(14,14,15,.55)`, 1 px `--line` border, radius `--radius-m`) containing:
`SHOT 2 / 4` (eyebrow) · pictogram 96 px · title in Instrument Serif 28 px · instruction (14 px) · face hint in Nanum Pen 20 px · a "skip pose" text button.
When the shot changes, the card flips like a cue card (rotateY 180°, 420 ms).

### 7.5 Meme layout captions
In `meme-2`, captions start as `pose.caption ?? ""`. Decorate shows a "Captions" tab with inputs. Suggested caption chips per pose (3 each, short and funny, stored in `PoseDef.caption` plus an extra `captionIdeas?: string[]`). Example ideas for `drake-no`/`drake-yes`: "studying" / "taking 40 photobooth pics"; "sleeping 8 hours" / "one more booth session".

### 7.6 After-capture prop suggestion
In ShotReview, if any shot's pose has `props`, show the chip "add the props?". Tapping it auto-places the prop stickers in sensible spots: `math-equations` at the top-right of that slot, `bills-rain` across the top half, `flames` along the bottom edge, `brain-N` above the head (use the slot's rect plus the skeleton's head position mapped into the slot).

**Phase 4 acceptance:**
- [ ] Every pack can be played end to end, and the pose card shows the correct pose per shot.
- [ ] Pictograms are legible at 96 px and resemble the described poses (check a dev page `/dev/poses` that renders all of them).
- [ ] The Nah/Yeah pack produces a 2-panel meme with editable captions and exports correctly.
- [ ] "Add the props" places stickers inside the matching slot.

---

## 8. Phase 5: The experience layer (premium feel)

### 8.1 Booth state machine: `src/lib/boothMachine.ts`
```ts
type Step = "frame" | "pack" | "camera" | "review" | "print" | "decorate" | "takeaway";
type State = { step: Step; layoutId: LayoutId; packId: string; themeId: string; filmId: string; timer: 3 | 5 | 10; mirror: boolean;
               shots: (Shot | null)[]; retakeIndex: number | null; stickers: StickerInstance[]; captions: string[] };
type Action =
  | { type: "PICK_LAYOUT"; id: LayoutId } | { type: "PICK_PACK"; id: string } | { type: "SET"; patch: Partial<State> }
  | { type: "SHOT_TAKEN"; index: number; shot: Shot } | { type: "RETAKE"; index: number }
  | { type: "GO"; step: Step } | { type: "RESET" };
```
`RESET` returns to `frame` **without** reloading the page (replaces `window.location.reload()`) and drops shot references. The Navbar center shows a 7-dot progress indicator with the current step label in mono caps. Use `useReducer` in `booth/page.tsx`. Persist `layoutId/packId/themeId/filmId/timer/mirror` (not the photos) to `localStorage`.

Step transitions: cross-fade plus an 8 px rise, 320 ms. Wrap step content in a keyed container. Skip under reduced motion.

### 8.2 Landing page: "the storefront" (`app/page.tsx` + `landing/*`)
A full-viewport night scene, built only with CSS and SVG (no 3D library needed):
1. **Background:** a vertical gradient from `#0b0b0d` to `#16141a`; a blurred skyline silhouette SVG at the bottom (two parallax layers moving with pointer x by ±8 px / ±16 px); a few window lights blinking slowly (random `animation-delay`).
2. **The booth (CSS 3D box):** a container with `perspective: 1400px`; a `.booth` element with `transform-style: preserve-3d`, `rotateY(-18deg) rotateX(4deg)`. Faces:
   - *front*: dark lacquer panel (`linear-gradient` with a subtle vertical sheen), a **curtain opening** in the middle, and a small screen showing a looping slideshow of **example strips rendered by the compositor using pose pictograms as photo placeholders** (no stock photos);
   - *side*: a darker panel with a printer slot (an inset dark rectangle) and a sample strip peeking out;
   - *top*: a sign box reading **PHOTO** in a neon tube style (paper-colored text with `text-shadow: 0 0 4px #fff, 0 0 12px var(--cab), 0 0 28px var(--cab)` and a flicker keyframe that dims at 2 random points of an 8 s loop);
   - the **cat sleeps on top of the sign box** (`/mascot/cat_sleeping.webp`, 64 px).
   - Pointer parallax: rotateY varies by ±6° with pointer x (lerp 0.08 per frame for smoothness).
3. **Curtain (`Curtain.tsx`):** two halves made of a vertical repeating gradient (folds: `repeating-linear-gradient(90deg, #5a1414 0 18px, #7a1d1d 18px 30px, #4a1010 30px 44px)`) plus a soft top shadow. They sway at idle (`skewX(±1deg)`, 5 s). Hover: the halves part by 6%.
4. **CTA:** "step inside" (primary, large) under the booth, plus the eyebrow `K-TOWN · NEW YORK · EST. 2026` and a one-line subhead in Instrument Serif italic: *"a tiny photo studio in your browser."*
5. **On click:** the curtain halves slide fully open (translateX ±100%, 700 ms `--ease-out`), the camera zooms into the opening (`scale(2.4)` on the scene, 700 ms), then `router.push("/booth")`. Pre-fetch `/booth` on hover. Under reduced motion, navigate immediately.
6. A small "photos never leave your device" line in mono below (privacy is a real selling point: all processing is local).
7. The RoamingCat stays on the landing page only and walks along the bottom "sidewalk" (y fixed at 88–94%) instead of anywhere on the screen.

### 8.3 Frame and pack pickers as physical objects
- **FramePicker:** each layout is a **mini printed strip** rendered by `renderStrip` with empty slots drawn in the current theme (`drawEmptySlot` = slightly darker paper with the number in mono). They lie on a dark "counter" in a horizontal scroll-snap row (mobile) or a grid (desktop). Each card is wrapped in `TiltCard`. The selected card lifts (translateY -8px, shadow-print) and gets a small ink "✓" stamp.
- **PosePackPicker:** cards in the style of **trading cards / cue cards**: paper background, the pack name in Instrument Serif, the pictograms of the first 3 poses in a row, the blurb in Nanum Pen, and a "N poses" mono tag. The "Freestyle" card is plain.

### 8.4 `TiltCard.tsx` (reusable 3D tilt + glare)
```tsx
// pointer → rotateX/rotateY up to ±10deg; glare = radial-gradient positioned at the pointer
// <div class=wrap style="perspective:900px"><div class=card style="transform: rotateX(var(--rx)) rotateY(var(--ry)); transform-style: preserve-3d"> {children} <span class=glare/></div></div>
// .glare { position:absolute; inset:0; background: radial-gradient(circle at var(--gx) var(--gy), rgba(255,255,255,.35), transparent 40%); mix-blend-mode: soft-light; pointer-events:none }
```
Update the CSS variables inside rAF; return to 0 on pointerleave with a 400 ms transition. Disabled on touch (`(hover: none)`) and under reduced motion. Optional on mobile: use `DeviceOrientationEvent` (requires a permission prompt on iOS; only after a user tap).

### 8.5 Print reveal: `PrintReveal.tsx` (the signature moment)
After the "print it" button:
1. The screen dims, and a **printer face** appears: a dark panel with a horizontal slot (an inset shadow line) and a tiny blinking green LED.
2. `printer()` sound starts. The strip (a `StripCanvas` at final size, wrapped in a container with `overflow: hidden` placed just under the slot) **slides down out of the slot** over 2.4 s using a stepped ease. Implement it as keyframes with 6 stops that pause briefly, like a real motor: `0% {transform: translateY(-100%)} 30% {-68%} 34% {-66%} 62% {-30%} 66% {-28%} 100% {0}`.
3. **Developing:** the strip starts as `filter: blur(6px) brightness(1.6) sepia(.6) contrast(.6)` (a CSS filter on the DOM *display only*, not on export) and animates to `none` over 2.8 s, starting 0.6 s after the slide begins. This feels like the print fading in.
4. At the end, the strip drops onto the "table" with a tiny bounce, tilted 3° (`rotate(-3deg)`) inside `TiltCard`, casting `--shadow-print`. Show "nice. decorate it →" with a secondary "keep it plain" button that goes straight to Takeaway.
5. Under reduced motion: show the final state with a 200 ms fade.

### 8.6 Takeaway screen
- The strip in `TiltCard`, a "Live" toggle (plays motion), and a large primary "save photo" button (PNG at 2×; uses `shareOrDownload` on mobile so it lands in Photos via the share sheet).
- A secondary row: **live video** (MP4/WebM, with a progress ring), **GIF**, **print sheet 4×6** (2 strips + cut line, for 2×6 layouts), **JPG**.
- Progress UI: a thin paper-colored ring around the button icon (SVG circle with `stroke-dasharray`), not a gray bar.
- "Shoot again" (same settings) and "new booth" (RESET).
- Footer note: "printed with love in K-Town, NYC · photos stay on your device".

### 8.7 Navbar and footer restyle
- Navbar: transparent over dark, the logo "OurPhotobooth" in Instrument Serif italic 22 px with a tiny 8 px red REC dot that pulses only while the camera is live; step dots in the center (on the booth only); a mute toggle and "start booth" on the right. Height 56 px, `backdrop-filter: blur(10px)` once the page is scrolled.
- Footer: mono 12 px, `--mute` color, keeping "made for eva ♥" in Nanum Pen with the heart in `--rec`. Hidden on the camera step for immersion.

**Phase 5 acceptance:**
- [ ] The landing page shows the 3D booth with parallax, neon flicker and a swaying curtain; clicking opens the curtain and zooms into `/booth`.
- [ ] The print reveal plays with motor stutter, sound and develop fade, and the reduced-motion version works.
- [ ] Share sheet on iOS/Android; download on desktop.
- [ ] Lighthouse (mobile) on `/`: Performance ≥ 85, Accessibility ≥ 95.
- [ ] No layout shift when fonts load (next/font handles this).

---

## 9. Phase 6 (stretch, optional): AI pose match and a WebGL hero

### 9.1 Pose match score + auto-shutter (high-impact, very shareable)
- Dependency: `npm i -E @mediapipe/tasks-vision@0.10.14`. Self-host the wasm: add `"postinstall": "node -e \"require('fs').cpSync('node_modules/@mediapipe/tasks-vision/wasm','public/mediapipe',{recursive:true})\""` and git-ignore `public/mediapipe`. Model: download `pose_landmarker_lite.task` from `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task` into `public/models/` (about 5 MB; lazy-load **only** when the user enables "pose match").
- Run `detectForVideo` on the **unmirrored** video at most 10×/s. Map landmarks into our viewer space: `x' = 1 - x` (because the preview is mirrored), then MediaPipe 11 → `lS`, 12 → `rS`, 13 → `lE`, 14 → `rE`, 15 → `lW`, 16 → `rW`, 23 → `lH`, 24 → `rH`, 0 → `head`. (MediaPipe "left" is the person's left, which is the viewer's left after mirroring.)
- Score: for each segment in `[lS→lE, lE→lW, rS→rE, rE→rW, mid(lS,rS)→head]`, compute the angle θ of the live segment and of the target segment; segment score = `(1 + cos(θlive - θtarget)) / 2`. Overall = mean, shown as `87% match` on the pose card with a ring that fills up. Ignore segments whose landmarks have `visibility < .5`.
- Auto-shutter: if the "auto" toggle is on and the score stays ≥ 0.85 for 600 ms, start a **1-second** countdown. The score is also stamped small in the footer of the strip: `ROLL SAFE · 91%`. This is the viral detail.
- Unit-test the scoring with Vitest using the skeletons themselves (a pose vs itself = 1.0; `roll-safe` vs `make-it-rain` < 0.7).

### 9.2 WebGL hero (only if the CSS booth is done and approved)
`npm i -E three @react-three/fiber @react-three/drei`. Build the booth from primitives (`RoundedBox` body, a plane curtain with a cloth-like vertex wobble in `useFrame`, an emissive "PHOTO" text using drei `Text`), add `Environment preset="night"` and `ContactShadows`. Lazy-load with `dynamic(..., { ssr: false })` and **fall back to the CSS booth** when `navigator.hardwareConcurrency <= 4`, when reduced motion is on, or when WebGL is unavailable. Keep the JS budget for this chunk under 250 KB gzipped.

---

## 10. Testing and verification

### 10.1 Unit tests (Vitest)
`npm i -D -E vitest jsdom` and add `"test": "vitest run"` to the scripts. Tests:
- `layouts.test.ts`: slots inside the canvas, no overlaps, footer inside.
- `film.test.ts`: `buildLut([[0,0],[255,255]])` is the identity; `gradePixels` with `natural` leaves pixels unchanged; studio-mono yields r = g = b.
- `poses.test.ts`: every pose's points lie in `[-.05, 1.05]`; every pack references existing pose ids; every `props` id exists in the sticker registry.
- (Stretch) `poseScore.test.ts` as in §9.1.

### 10.2 End-to-end (Playwright, uses the preinstalled Chromium)
`npm i -D -E @playwright/test` (do **not** run `playwright install`). Config:
```ts
use: { launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }, permissions: ["camera"] }
```
`e2e/booth.spec.ts`: landing → step inside → pick `strip-4` → pick `money-moves` → set timer 3 → shoot 4 times (press Space) → review → retake shot 2 → print → (skip animation via `page.emulateMedia({ reducedMotion: "reduce" })`) → decorate: add `money-stack` sticker → takeaway → click "save photo" and assert the `download` event filename ends in `.png` and the file is larger than 100 KB. Run with `npx playwright test --trace off`.

### 10.3 Manual QA matrix (record results in the PR description)
| | Chrome desktop | Safari macOS | iOS Safari | Android Chrome |
|---|---|---|---|---|
| camera starts / errors handled | | | | |
| preview fps ≥ 24 | | | | |
| PNG / GIF / video / share | | | | |
| stickers drag/pinch/rotate | | | | |
| reduced motion | | | | |

---

## 11. Phase checklist summary (for PR titles)

1. **Phase 0:** design tokens, fonts, cleanup, transparent mascot
2. **Phase 1:** canvas compositor, layouts, export (remove html2canvas)
3. **Phase 2:** custom camera, WYSIWYG crop, film pipeline, countdown, sounds, retakes
4. **Phase 3:** procedural NYC themes, handmade glossy sticker system, gestures, text
5. **Phase 4:** pose packs, pictograms, meme mode and captions, prop suggestions
6. **Phase 5:** storefront landing, curtain, print reveal, tilt, takeaway and share
7. **Phase 6 (stretch):** pose-match AI and auto-shutter, WebGL hero

## 12. Things NOT to do
- Don't reintroduce `html2canvas` or screenshot the DOM for any export.
- Don't use emoji as stickers or icons in outputs.
- Don't add stock photos, meme images or brand logos.
- Don't use `ctx.filter`, SVG filters inside sticker files, or `backdrop-filter` on anything that gets exported.
- Don't allocate new canvases inside the 60 fps preview loop.
- Don't upload photos anywhere. There is no backend.
- Don't make the GIF loop by duplicating frames; `repeat: 0` already loops.
