import { create } from "zustand";

/*
 * Page-load intro. Real loading reports into weighted steps; the overlay reads the sum each frame
 * and eases its counter toward it. Nothing starts until the tab is visible, so someone who opens
 * the studio in a background tab still sees the sequence from the start.
 */

export type IntroPhase = "loading" | "reveal" | "done";

export const useIntro = create<{ phase: IntroPhase }>(() => ({ phase: "loading" }));

export const setIntroPhase = (phase: IntroPhase) => useIntro.setState({ phase });

/** Zoom the globe starts at, before it eases out to its resting size. */
export const INTRO_ZOOM = 1.7;
/** Length of the zoom-out and the cascade after the loader leaves, in ms. */
export const INTRO_REVEAL_MS = 1900;

const WEIGHTS = { fonts: 0.08, data: 0.42, map: 0.3, engine: 0.2 } as const;
export type IntroStep = keyof typeof WEIGHTS;

const parts: Record<IntroStep, number> = { fonts: 0, data: 0, map: 0, engine: 0 };
let failed = false;

export function reportIntro(step: IntroStep, frac: number) {
  parts[step] = Math.max(parts[step], Math.min(1, frac));
}

/** Something broke: let the loader finish so the studio (and its error message) shows. */
export function failIntro() {
  failed = true;
}

/** 0..1 sum of everything that has actually loaded. */
export function introProgress() {
  if (failed) return 1;
  let p = 0;
  for (const k of Object.keys(WEIGHTS) as IntroStep[]) p += WEIGHTS[k] * parts[k];
  return Math.min(1, p);
}

export function prefersReducedMotion() {
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Resolves once the tab is in front. */
export function whenVisible(): Promise<void> {
  if (typeof document === "undefined" || document.visibilityState === "visible") return Promise.resolve();
  return new Promise((resolve) => {
    const on = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", on);
      resolve();
    };
    document.addEventListener("visibilitychange", on);
  });
}

/** Give the browser a turn between heavy steps so the counter keeps painting. */
export const yieldToBrowser = () => new Promise<void>((r) => setTimeout(r, 0));
