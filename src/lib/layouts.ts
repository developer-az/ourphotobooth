export type LayoutId = "card4" | "strip4" | "strip3" | "card6";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A size of paper and the number of photos on it. */
export interface Paper {
  id: LayoutId;
  name: string;
  korean: string;
  size: string;
  /** Print size in pixels at 300 dpi. */
  width: number;
  height: number;
  cols: number;
  rows: number;
  /** How many photos the booth takes before you choose. */
  shots: number;
}

/** The paper with a frame on it. Every frame has its own photo sizes, see `layoutFor` in `frames.ts`. */
export interface Layout extends Paper {
  cells: Rect[];
}

export const LAYOUTS: Record<LayoutId, Paper> = {
  card4: { id: "card4", name: "2×2 card", korean: "네 컷 카드", size: "4 × 6 in", width: 1200, height: 1800, cols: 2, rows: 2, shots: 8 },
  strip4: { id: "strip4", name: "Long strip", korean: "네 컷 스트립", size: "2 × 6 in", width: 600, height: 1800, cols: 1, rows: 4, shots: 8 },
  strip3: { id: "strip3", name: "3-cut strip", korean: "세 컷 스트립", size: "2 × 6 in", width: 600, height: 1800, cols: 1, rows: 3, shots: 6 },
  card6: { id: "card6", name: "6-cut card", korean: "여섯 컷 카드", size: "4 × 6 in", width: 1200, height: 1800, cols: 2, rows: 3, shots: 10 },
};

export const LAYOUT_LIST = Object.values(LAYOUTS);
export const isStrip = (paper: Paper) => paper.width === 600;
