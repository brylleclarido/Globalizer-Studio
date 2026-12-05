import { useId } from "react";

/*
 * Globalizer Studio mark: a dot-matrix sphere (dots shrink toward the rim) with one tilted orbit
 * and a satellite. Drawn in currentColor; a mask cuts a gap in the dots where the orbit passes.
 * src/app/icon.svg uses the same shapes on a dark tile.
 */
const DOTS: [number, number, number][] = [
  [12, 8, 1.29], [16, 8, 1.5], [20, 8, 1.29],
  [8, 12, 1.29], [12, 12, 1.83], [16, 12, 1.97], [20, 12, 1.83], [24, 12, 1.29],
  [8, 16, 1.5], [12, 16, 1.97], [16, 16, 2.1], [20, 16, 1.97], [24, 16, 1.5],
  [8, 20, 1.29], [12, 20, 1.83], [16, 20, 1.97], [20, 20, 1.83], [24, 20, 1.29],
  [12, 24, 1.29], [16, 24, 1.5], [20, 24, 1.29],
];
const ORBIT = "M2.5 16a13.5 4.6 0 0 0 27 0";
const ROT = "rotate(-22 16 16)";

export function LogoMark({ size = 22 }: { size?: number }) {
  const id = `gs-mark${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className="shrink-0">
      <mask id={id}>
        <rect width="32" height="32" fill="#fff" />
        <path d={ORBIT} transform={ROT} fill="none" stroke="#000" strokeWidth="5" strokeLinecap="round" />
      </mask>
      <g mask={`url(#${id})`}>
        {DOTS.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g transform={ROT}>
        <path d={ORBIT} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="29.5" cy="16" r="2.4" />
      </g>
    </svg>
  );
}
