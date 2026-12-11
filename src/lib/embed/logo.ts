/*
 * Globalizer mark shapes, shared by the React LogoMark and the web component (which needs a plain
 * SVG string). A dot-matrix sphere with one tilted orbit and a satellite, in currentColor.
 */
export const MARK_DOTS: [number, number, number][] = [
  [12, 8, 1.29], [16, 8, 1.5], [20, 8, 1.29],
  [8, 12, 1.29], [12, 12, 1.83], [16, 12, 1.97], [20, 12, 1.83], [24, 12, 1.29],
  [8, 16, 1.5], [12, 16, 1.97], [16, 16, 2.1], [20, 16, 1.97], [24, 16, 1.5],
  [8, 20, 1.29], [12, 20, 1.83], [16, 20, 1.97], [20, 20, 1.83], [24, 20, 1.29],
  [12, 24, 1.29], [16, 24, 1.5], [20, 24, 1.29],
];
export const MARK_ORBIT = "M2.5 16a13.5 4.6 0 0 0 27 0";
export const MARK_ROT = "rotate(-22 16 16)";

/** The mark as an SVG string; `id` must be unique on the page (it names the mask). */
export function markSvg(id: string, size = 12) {
  const dots = MARK_DOTS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><mask id="${id}"><rect width="32" height="32" fill="#fff"/><path d="${MARK_ORBIT}" transform="${MARK_ROT}" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/></mask><g mask="url(#${id})">${dots}</g><g transform="${MARK_ROT}"><path d="${MARK_ORBIT}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="29.5" cy="16" r="2.4"/></g></svg>`;
}
