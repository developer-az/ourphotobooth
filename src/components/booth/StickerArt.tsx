import Image from "next/image";
import type { StickerDef } from "@/lib/stickers";

/** Tray version of a sticker, from the same paths the print uses. */
export default function StickerArt({ sticker }: { sticker: StickerDef }) {
  if (sticker.image) {
    return <Image src={sticker.image} alt="" width={50} height={50} style={{ width: "100%", height: "auto", imageRendering: "pixelated" }} />;
  }
  if (sticker.text) {
    return (
      <svg viewBox="0 0 100 100" width="100%" aria-hidden="true">
        <text lang="ko" x="50" y="50" textAnchor="middle" dominantBaseline="central" fontSize={Math.min(44, 118 / sticker.text.length)} fontWeight="700"
          fill={sticker.ink} stroke="#fffefb" strokeWidth="8" strokeLinejoin="round" paintOrder="stroke" style={{ fontFamily: "var(--font-hand)" }}>
          {sticker.text}
        </text>
      </svg>
    );
  }
  return (
    <svg viewBox="-5 -5 110 110" width="100%" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {sticker.cut && sticker.shapes!.map((shape, i) => <path key={i} d={shape.d} fill="none" stroke="#fffefb" strokeWidth={(shape.width ?? 0) + 8} />)}
      {sticker.shapes!.map((shape, i) => <path key={i} d={shape.d} fill={shape.fill ?? "none"} stroke={shape.stroke} strokeWidth={shape.width} />)}
    </svg>
  );
}
