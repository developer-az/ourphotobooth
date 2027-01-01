"use client";

import { useMemo, useRef, useState } from "react";
import { applyFilter, FILTERS } from "@/lib/filters";
import { layoutFor, type Frame } from "@/lib/frames";
import { isStrip, type Layout } from "@/lib/layouts";
import type { Design } from "@/lib/print";
import { facing, facingPerson, photoOf, shrink, type Shot } from "@/lib/shots";
import { freeSpot, stickerBox, STICKER_GROUPS, stickerScale, type PlacedSticker } from "@/lib/stickers";
import PrintCanvas from "./PrintCanvas";
import ShotThumb from "./ShotThumb";
import StickerArt from "./StickerArt";
import StickerLayer from "./StickerLayer";
import styles from "./DecorateStep.module.css";

const TOOLS = [
  { id: "tone", name: "Tone", korean: "보정" },
  { id: "frame", name: "Frame", korean: "프레임" },
  { id: "stickers", name: "Stickers", korean: "스티커" },
  { id: "words", name: "Words", korean: "글씨" },
] as const;
type ToolId = (typeof TOOLS)[number]["id"];
const NONE: PlacedSticker[] = [];

function Switch({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <label className={styles.switch}>
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export default function DecorateStep({ layout, frames, shots, design, onDesign, date, onBack, onNext }: {
  layout: Layout;
  /** The frames on offer today. */
  frames: Frame[];
  shots: Shot[];
  design: Design;
  onDesign: (design: Design) => void;
  date: Date;
  onBack: () => void;
  onNext: () => void;
}) {
  const [tool, setTool] = useState<ToolId>("tone");
  const [selected, setSelected] = useState<number | null>(null);
  const table = useRef<HTMLElement>(null);
  const nextKey = useRef(design.stickers.reduce((max, sticker) => Math.max(max, sticker.key), 0) + 1);
  const { filter, flip } = design;
  const ids = shots.map((shot) => shot.id).join();
  // `ids` stands in for the array, which is rebuilt on every render of the visit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const photos = useMemo(() => shots.map((shot) => photoOf(shot, { filter, flip })), [ids, filter, flip]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const small = useMemo(() => shots.map((shot) => photoOf(shot, { filter, flip }, shrink(facing(shot, flip), 160))), [ids, filter, flip]);
  const samples = useMemo(() => {
    const one = shrink(facing(shots[0], flip), 150);
    return FILTERS.map((item) => ({ ...item, image: applyFilter(one, item.id) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, flip]);

  /** Where the visitors are on the print, which a flip turns around as well. */
  const people = shots.map((shot) => facingPerson(shot, flip));

  const set = (change: Partial<Design>) => onDesign({ ...design, ...change });

  /** On a sideways phone the strip scrolls in its table, and a new sticker may land outside the visible part. */
  const reveal = (sticker: PlacedSticker) => {
    const view = table.current!;
    if (getComputedStyle(view).overflowY !== "auto") return;
    const print = view.querySelector("canvas")!.getBoundingClientRect();
    const scale = print.height / layout.height;
    const middle = print.top - view.getBoundingClientRect().top + sticker.y * scale;
    // Half the sticker, and the handle that hangs off its corner.
    const reach = (stickerBox(sticker).h * scale) / 2 + 44;
    if (middle - reach >= 0 && middle + reach <= view.clientHeight) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    view.scrollBy({ top: middle - view.clientHeight / 2, behavior: still ? "auto" : "smooth" });
  };

  const addSticker = (id: string, size: number) => {
    const key = nextKey.current++;
    const placed = size * stickerScale(layout);
    const spot = freeSpot(layout, id, placed, design.stickers, people);
    const sticker = { key, id, size: placed, turn: 0, ...spot };
    set({ stickers: [...design.stickers, sticker] });
    setSelected(key);
    reveal(sticker);
  };

  return (
    <div className={styles.page} data-strip={isStrip(layout) || undefined}>
      <h1 tabIndex={-1} className="visuallyHidden">Decorate your print</h1>
      <section ref={table} className={styles.table} onPointerDown={() => setSelected(null)}>
        <div className={styles.print} style={{ "--ratio": layout.width / layout.height } as React.CSSProperties}>
          <PrintCanvas layout={layout} design={design} photos={photos} date={date} label="Your print" />
          <StickerLayer layout={layout} stickers={design.stickers} selected={selected} onSelect={setSelected}
            onChange={(sticker) => set({ stickers: design.stickers.map((old) => (old.key === sticker.key ? sticker : old)) })}
            onRemove={(key) => {
              set({ stickers: design.stickers.filter((sticker) => sticker.key !== key) });
              setSelected(null);
            }} />
        </div>
      </section>

      <section className={styles.tools} aria-label="Tools">
        <div className={styles.side}>
          <div className={styles.tabs}>
            {TOOLS.map((item) => (
              <button key={item.id} type="button" aria-pressed={tool === item.id} onClick={() => setTool(item.id)}>
                <span lang="ko">{item.korean}</span>
                {item.name}
              </button>
            ))}
          </div>

          <div className={styles.panel}>
            {tool === "tone" && (<>
              <div className={styles.tones}>
                {samples.map((item) => (
                  <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => set({ filter: item.id })}>
                    <span className={styles.toneArt}><ShotThumb image={item.image} /></span>
                    <span lang="ko">{item.korean}</span>
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
              <label className={`${styles.check} ${styles.flip}`}>
                <input type="checkbox" checked={design.flip} onChange={(event) => set({ flip: event.target.checked })} />
                <span><span lang="ko">좌우반전</span> Turn yourself around, so writing on clothes reads the right way</span>
              </label>
            </>)}
            {tool === "frame" && (
              <>
                <div className={styles.frames}>
                  {frames.map((item) => (
                    <button key={item.id} type="button" aria-pressed={design.frame === item.id} onClick={() => set({ frame: item.id })}>
                      <span className={styles.mini}><PrintCanvas mini layout={layoutFor(layout.id, item.id)} design={{ ...design, frame: item.id, stickers: NONE }} photos={small} date={date} /></span>
                      <span lang="ko">{item.korean}</span>
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
                <div className={styles.extras}>
                  <Switch on={design.showDate} onChange={(showDate) => set({ showDate })}><span lang="ko">날짜</span> Date</Switch>
                  <Switch on={design.showQr} onChange={(showQr) => set({ showQr })}>QR code</Switch>
                </div>
              </>
            )}
            {tool === "stickers" && (
              <>
                <div className={styles.stickers}>
                  {STICKER_GROUPS.map(({ name, items }) => (
                    <section key={name}>
                      <h3>{name}</h3>
                      {items.map((item) => (
                        <button key={item.id} type="button" onClick={() => addSticker(item.id, item.size)} aria-label={`Add ${item.name}`}>
                          <StickerArt sticker={item} />
                        </button>
                      ))}
                    </section>
                  ))}
                </div>
                <p className={styles.tip}>Drag to move. Pull the corner, or use two fingers, to resize and turn.</p>
              </>
            )}
            {tool === "words" && (
              <div className={styles.words}>
                <label className={styles.caption}>
                  Write on the print
                  <input type="text" value={design.caption} maxLength={28} placeholder="our day, 오늘의 우리" onChange={(event) => set({ caption: event.target.value })} />
                </label>
                <Switch on={design.showDate} onChange={(showDate) => set({ showDate })}><span lang="ko">날짜</span> Date</Switch>
                <Switch on={design.showQr} onChange={(showQr) => set({ showQr })}>QR code <small>Opens this website, not your photos</small></Switch>
              </div>
            )}
          </div>
        </div>

        <div className={styles.foot}>
          <button type="button" className="ruled" onClick={onBack}>Change cuts</button>
          <button type="button" className="slab" onClick={onNext}>Print it</button>
        </div>
      </section>
    </div>
  );
}
