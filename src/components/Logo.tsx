import { useId } from "react";
import { MARK_DOTS, MARK_ORBIT, MARK_ROT } from "../lib/embed/logo";

/*
 * Globalizer Studio mark: a dot-matrix sphere (dots shrink toward the rim) with one tilted orbit
 * and a satellite. Drawn in currentColor; a mask cuts a gap in the dots where the orbit passes.
 * src/app/icon.svg uses the same shapes on a dark tile.
 */
const DOTS = MARK_DOTS;
const ORBIT = MARK_ORBIT;
const ROT = MARK_ROT;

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
