import type { ReactNode } from "react";
import type { StyleKey } from "@/lib/config";

/*
 * One 20px icon per globe style. All drawn on the same 7px-radius sphere with a
 * 1.25 stroke in currentColor, so they follow the button's text color in every state.
 */

const Sphere = () => <circle cx="10" cy="10" r="7" />;

const ICONS: Record<StyleKey, ReactNode> = {
  // Even dot grid on the sphere
  dots: (
    <>
      <Sphere />
      <g fill="currentColor" stroke="none">
        {[
          [7, 6.5], [10, 6.5], [13, 6.5],
          [5.5, 10], [8.5, 10], [11.5, 10], [14.5, 10],
          [7, 13.5], [10, 13.5], [13, 13.5],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="0.9" />
        ))}
      </g>
    </>
  ),
  // Dots that grow toward the lit side
  halftone: (
    <>
      <Sphere />
      <g fill="currentColor" stroke="none">
        <circle cx="7" cy="7" r="1.5" />
        <circle cx="10.5" cy="6" r="1.1" />
        <circle cx="5.6" cy="10.5" r="1.2" />
        <circle cx="9" cy="10" r="1.1" />
        <circle cx="12.6" cy="9.2" r="0.75" />
        <circle cx="7.6" cy="13.6" r="0.8" />
        <circle cx="11" cy="13" r="0.6" />
        <circle cx="14.2" cy="12.2" r="0.4" />
      </g>
    </>
  ),
  // Meridians and parallels
  wire: (
    <>
      <Sphere />
      <ellipse cx="10" cy="10" rx="3" ry="7" />
      <path d="M3 10h14M4.2 6.5h11.6M4.2 13.5h11.6" />
    </>
  ),
  // Land shape with a shadowed terminator
  shaded: (
    <>
      <Sphere />
      <path d="M10 3a7 7 0 0 1 0 14a10 10 0 0 0 0-14z" fill="currentColor" fillOpacity="0.35" stroke="none" />
      <path d="M6.2 7.4c1.2-.9 2.6-.6 3.3.4c.6.9-.2 1.6.5 2.5c.6.8-.3 2-1.5 1.7c-1.1-.3-1.2-1.4-2-1.9c-.9-.6-1.2-1.9-.3-2.7z" fill="currentColor" stroke="none" />
    </>
  ),
  // Dark crescent with glowing city clusters
  night: (
    <>
      <path d="M13.5 3.9A7 7 0 1 0 16.1 13.5A6 6 0 0 1 13.5 3.9z" />
      <g fill="currentColor" stroke="none">
        <circle cx="7.4" cy="8.2" r="1" />
        <circle cx="9.3" cy="9.6" r="0.6" />
        <circle cx="6.4" cy="11.6" r="0.6" />
        <circle cx="8.6" cy="13.3" r="0.9" />
        <circle cx="11.2" cy="12.4" r="0.5" />
      </g>
      <path d="M15.5 4.2v2M14.5 5.2h2" />
    </>
  ),
  // Scanlines over a sphere on a projector base
  holo: (
    <>
      <circle cx="10" cy="8.5" r="5.5" />
      <path d="M5.6 6.5h8.8M4.6 8.5h10.8M5.6 10.5h8.8" strokeOpacity="0.55" />
      <path d="M6.6 4.6h6.8" strokeWidth="1.75" />
      <ellipse cx="10" cy="17" rx="4.5" ry="1.2" />
      <path d="M10 14v1.8" />
    </>
  ),
  // Honeycomb cluster
  hex: (
    <>
      <path d="M6.5 3.2l3 1.7v3.5l-3 1.7l-3-1.7V4.9z" />
      <path d="M13.5 3.2l3 1.7v3.5l-3 1.7l-3-1.7V4.9z" fill="currentColor" fillOpacity="0.35" />
      <path d="M10 9.4l3 1.7v3.5l-3 1.7l-3-1.7v-3.5z" fill="currentColor" />
    </>
  ),
  // Solid planet with continents and a specular highlight
  photo: (
    <>
      <circle cx="10" cy="10" r="7" fill="currentColor" fillOpacity="0.2" />
      <path d="M5 7.5c1.5-1.6 3.6-1.4 4.4.2c.6 1.2-.6 2 .3 3.3c.8 1.1-.4 2.8-2 2.4c-1.5-.4-1.4-1.8-2.5-2.5c-1-.7-1.3-2.4-.2-3.4zM12 5.5c1.3-.3 2.6.4 3.3 1.6c-.6.5-1.5.4-2.1 1c-.6.6-.3 1.6-1 2c-.7.3-1.4-.4-1.3-1.2c.1-.9-.6-1.5-.3-2.3c.2-.5.7-.9 1.4-1.1z" fill="currentColor" stroke="none" />
      <circle cx="7.2" cy="6.4" r="1.2" fill="currentColor" fillOpacity="0.5" stroke="none" />
    </>
  ),
};

export function StyleIcon({ style }: { style: StyleKey }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {ICONS[style]}
    </svg>
  );
}
