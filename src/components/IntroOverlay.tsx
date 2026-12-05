"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { LogoMark } from "./Logo";
import {
  INTRO_REVEAL_MS,
  introProgress,
  prefersReducedMotion,
  reportIntro,
  setIntroPhase,
  useIntro,
  whenVisible,
} from "@/lib/intro";

/** Shortest time the loader stays up once the tab is visible, so it never flashes. */
const MIN_MS = 1500;
const MIN_MS_REDUCED = 400;
/** Visible time after which the studio is shown whatever is still loading. */
const GIVE_UP_MS = 10000;
/** Pause on 100% before the loader leaves. */
const HOLD_MS = 220;

/**
 * The studio's root element. It alone re-renders on phase changes (its children are the same
 * elements each time), so starting the reveal doesn't re-render the whole studio mid-animation.
 */
export function IntroRoot({ className, children }: { className: string; children: ReactNode }) {
  const phase = useIntro((s) => s.phase);
  return (
    <div
      className={className}
      data-intro={phase === "done" ? undefined : phase}
      aria-busy={phase === "loading" || undefined}
      inert={phase === "loading"}
    >
      {children}
    </div>
  );
}

let started = false; // once per page load, even under Strict Mode's double effects

export default function IntroOverlay() {
  const phase = useIntro((s) => s.phase);
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const meterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // JS is running, so the CSS failsafe for a page that never hydrates isn't needed.
    rootRef.current?.removeAttribute("data-failsafe");
    if (started) return;
    started = true;

    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(() => reportIntro("fonts", 1), () => reportIntro("fonts", 1));
    } else reportIntro("fonts", 1);

    const reduce = prefersReducedMotion();
    const minMs = reduce ? MIN_MS_REDUCED : MIN_MS;
    let last = 0;
    let visibleMs = 0; // only advances while frames are painting, i.e. while the tab is visible
    let shown = 0;
    let doneAt = 0;

    const paint = () => {
      const pct = Math.round(shown * 100);
      if (barRef.current) barRef.current.style.transform = `scaleX(${shown})`;
      if (numRef.current) numRef.current.textContent = String(pct);
      meterRef.current?.setAttribute("aria-valuenow", String(pct));
    };

    const tick = (now: number) => {
      // rAF stops in a background tab; capping dt means hidden time never counts
      const dt = last ? Math.min(50, now - last) : 0;
      last = now;
      visibleMs += dt;

      const real = visibleMs > GIVE_UP_MS ? 1 : introProgress();
      // pace: never ahead of what has loaded, never faster than the minimum display time
      const pace = Math.min(1, visibleMs / minMs);
      const target = Math.min(real, 1 - Math.pow(1 - pace, 2));
      shown = Math.max(shown, shown + (target - shown) * Math.min(1, dt / 90));
      if (target - shown < 0.004) shown = Math.max(shown, target);
      paint();

      if (shown >= 1) {
        if (!doneAt) doneAt = visibleMs;
        if (visibleMs - doneAt >= HOLD_MS) {
          setIntroPhase("reveal");
          setTimeout(() => setIntroPhase("done"), reduce ? 450 : INTRO_REVEAL_MS);
          return;
        }
      }
      requestAnimationFrame(tick);
    };

    // The loop owns the intro from here to the end, so it isn't cancelled on cleanup
    // (Strict Mode would otherwise stop it and the module flag would block a restart).
    whenVisible().then(() => {
      meterRef.current?.setAttribute("data-on", "");
      requestAnimationFrame(tick);
    });
  }, []);

  if (phase === "done") return null;
  const leaving = phase === "reveal";

  return (
    <div
      ref={rootRef}
      data-failsafe=""
      aria-hidden={leaving || undefined}
      className={`intro-overlay fixed inset-0 z-50 grid place-items-center bg-bg ${leaving ? "intro-leaving pointer-events-none" : ""}`}
    >
      <div className="flex flex-col items-center gap-7">
        <div className="intro-logo text-fg">
          <LogoMark size={56} />
        </div>
        <div
          ref={meterRef}
          role="progressbar"
          aria-label="Loading Globalizer Studio"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          className="intro-meter flex flex-col items-center gap-2.5"
        >
          <div className="h-px w-28 overflow-hidden bg-line">
            <div ref={barRef} className="h-full w-full origin-left bg-muted" style={{ transform: "scaleX(0)" }} />
          </div>
          <span className="font-mono text-[11px] tabular-nums tracking-wide text-muted">
            <span ref={numRef}>0</span>%
          </span>
        </div>
      </div>
    </div>
  );
}
