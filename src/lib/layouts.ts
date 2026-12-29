export type LayoutId = "card4" | "strip4" | "strip3" | "card6";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  id: LayoutId;
  name: string;
  korean: string;
  size: string;
  /** Print size in pixels at 300 dpi. */
  width: number;
  height: number;
  cells: Rect[];
  /** How many photos the booth takes before you choose. */
  shots: number;
  header: number;
  footer: number;
}

function grid(width: number, cols: number, rows: number, margin: number, gap: number, header: number, footer: number) {
  const height = 1800;
  const w = (width - margin * 2 - gap * (cols - 1)) / cols;
  const h = (height - header - footer - gap * (rows - 1)) / rows;
  return Array.from({ length: cols * rows }, (_, i) => ({
    x: margin + (i % cols) * (w + gap),
    y: header + Math.floor(i / cols) * (h + gap),
    w,
    h,
  }));
}

export const LAYOUTS: Record<LayoutId, Layout> = {
  card4: {
    id: "card4", name: "2×2 card", korean: "네 컷 카드", size: "4 × 6 in", width: 1200, height: 1800,
    cells: grid(1200, 2, 2, 40, 28, 136, 156), shots: 8, header: 136, footer: 156,
  },
  strip4: {
    id: "strip4", name: "Long strip", korean: "네 컷 스트립", size: "2 × 6 in", width: 600, height: 1800,
    cells: grid(600, 1, 4, 30, 18, 96, 164), shots: 8, header: 96, footer: 164,
  },
  strip3: {
    id: "strip3", name: "3-cut strip", korean: "세 컷 스트립", size: "2 × 6 in", width: 600, height: 1800,
    cells: grid(600, 1, 3, 30, 20, 96, 164), shots: 6, header: 96, footer: 164,
  },
  card6: {
    id: "card6", name: "6-cut card", korean: "여섯 컷 카드", size: "4 × 6 in", width: 1200, height: 1800,
    cells: grid(1200, 2, 3, 40, 24, 136, 156), shots: 10, header: 136, footer: 156,
  },
};

export const LAYOUT_LIST = Object.values(LAYOUTS);
export const isStrip = (layout: Layout) => layout.width === 600;
