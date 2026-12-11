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

export * from "./loadProgress";
