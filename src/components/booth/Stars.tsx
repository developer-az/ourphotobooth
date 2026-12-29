const POINTS = "50,5 62.5,36.5 96,39 70,60.5 78.5,94 50,75.5 21.5,94 30,60.5 4,39 37.5,36.5";

/** Scattered paper stars. Positions are percentages of the parent. */
export default function Stars({ at, colour }: { at: [x: number, y: number, size: number, turn: number][]; colour: string }) {
  return (
    <>
      {at.map(([x, y, size, turn], i) => (
        <svg key={i} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true"
          style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: `rotate(${turn}deg)`, pointerEvents: "none" }}>
          <polygon points={POINTS} fill={colour} />
        </svg>
      ))}
    </>
  );
}
