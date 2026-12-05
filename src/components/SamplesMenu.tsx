"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GlobeEngine } from "@/lib/engine/GlobeEngine";
import { loadGeo } from "@/lib/geo";
import { randomSamples, type Sample } from "@/lib/samples";
import { useStudio } from "@/lib/store";
import { track } from "@/lib/analytics";
import { StyleIcon } from "./panel/StyleIcons";

const STILL_TIME = 2.4; // animation time used for the resting frame, so arcs are mid-flight
const SPIN = 24; // degrees per second while hovered

/**
 * "Samples" nav button plus a modal of nine random looks. One hidden WebGL engine renders every
 * card: each card is a plain 2D canvas that gets a copy of the engine's frame. Only the hovered
 * (or focused) card animates.
 */
export default function SamplesMenu({ className }: { className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const show = () => {
    dialog.current?.showModal();
    setOpen(true);
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <button ref={trigger} type="button" aria-haspopup="dialog" onClick={show} className={className}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <rect x="2" y="2" width="5" height="5" rx="1.2" />
          <rect x="9" y="2" width="5" height="5" rx="1.2" />
          <rect x="2" y="9" width="5" height="5" rx="1.2" />
          <rect x="9" y="9" width="5" height="5" rx="1.2" />
        </svg>
        <span>Samples</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="samples-title"
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-auto max-h-[calc(100dvh-32px)] w-[min(960px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-line bg-panel p-0 text-fg outline-none shadow-[0_24px_64px_rgb(0_0_0/0.55)] backdrop:bg-black/65 backdrop:backdrop-blur-[2px]"
      >
        {open && <SamplesBody onClose={close} />}
      </dialog>
    </>
  );
}

function SamplesBody({ onClose }: { onClose: () => void }) {
  const replace = useStudio((s) => s.replace);
  const [samples, setSamples] = useState<Sample[]>(() => randomSamples());
  const [ready, setReady] = useState(false);
  const host = useRef<HTMLCanvasElement>(null);
  const engine = useRef<GlobeEngine | null>(null);
  const cards = useRef<(HTMLCanvasElement | null)[]>([]);
  const spin = useRef<number[]>([]);

  const paint = useCallback((i: number, time: number, yaw: number, cfgs: Sample[]) => {
    const e = engine.current, dst = cards.current[i], s = cfgs[i];
    if (!e || !dst || !s) return;
    e.setConfig(s.cfg);
    e.renderAt(time, yaw);
    const src = host.current!;
    if (dst.width !== src.width) { dst.width = src.width; dst.height = src.height; }
    const ctx = dst.getContext("2d")!;
    ctx.clearRect(0, 0, dst.width, dst.height);
    ctx.drawImage(src, 0, 0);
  }, []);

  const paintAll = useCallback((cfgs: Sample[]) => {
    spin.current = cfgs.map(() => 0);
    cfgs.forEach((_, i) => paint(i, STILL_TIME, 0, cfgs));
  }, [paint]);

  // one hidden engine for the whole modal
  useEffect(() => {
    let cancelled = false;
    loadGeo().then((geo) => {
      if (cancelled || !host.current) return;
      const e = new GlobeEngine(host.current, geo, samples[0].cfg);
      e.stopLoop();
      engine.current = e;
      paintAll(samples);
      setReady(true);
    });
    return () => {
      cancelled = true;
      engine.current?.dispose();
      engine.current = null;
    };
    // the engine is created once; later sets are painted by shuffle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // spin loop for the active card only
  const [hot, setHot] = useState(-1);
  useEffect(() => {
    if (hot < 0 || !ready) return;
    let raf = 0, last = performance.now(), time = STILL_TIME;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      time += dt;
      spin.current[hot] = (spin.current[hot] ?? 0) + SPIN * dt * (0.4 + samples[hot].cfg.speed * 2);
      paint(hot, time, spin.current[hot], samples);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hot, ready, samples, paint]);

  const shuffle = () => {
    const next = randomSamples();
    setHot(-1);
    setSamples(next);
  };
  // repaint stills whenever the set changes (after the card canvases exist)
  useEffect(() => {
    if (ready) paintAll(samples);
  }, [samples, ready, paintAll]);

  const use = (s: Sample) => {
    replace(s.cfg);
    track("sample_used", { sample: s.name, style: s.cfg.style });
    onClose();
  };

  return (
    <div className="flex max-h-[calc(100dvh-34px)] flex-col">
      <header className="flex flex-none items-center justify-between gap-3 border-b border-line px-5 py-3.5 max-[520px]:px-4">
        <div className="min-w-0">
          <h2 id="samples-title" className="text-[15px] font-semibold">Samples</h2>
          <p className="text-[12.5px] text-muted">Nine random looks. Hover one to see it move, then use it as your starting point.</p>
        </div>
        <div className="flex flex-none items-center gap-1.5">
          <button
            type="button"
            onClick={shuffle}
            className="ctl flex cursor-pointer items-center gap-1.5 rounded-md bg-raised px-3 text-[13px] font-medium text-fg transition-colors hover:bg-line-2"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 4h2.5c1.2 0 2.3.6 3 1.6l1 1.4M2 12h2.5c1.2 0 2.3-.6 3-1.6l2-2.8c.7-1 1.8-1.6 3-1.6H14M12 2l2 2-2 2M12 10l2 2-2 2M10.5 12H14" />
            </svg>
            Shuffle
          </button>
          <button
            type="button"
            aria-label="Close samples"
            onClick={onClose}
            className="ctl grid min-w-8 cursor-pointer place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>

      <ul className="scroll-thin grid min-h-0 auto-rows-max grid-cols-3 content-start gap-3 overflow-y-auto p-5 max-[820px]:grid-cols-2 max-[520px]:grid-cols-1 max-[520px]:p-4">
        {samples.map((s, i) => (
          <li
            key={s.key}
            className="group relative overflow-hidden rounded-xl border border-line bg-panel-2 transition-colors hover:border-line-2 focus-within:border-line-2"
            onPointerEnter={() => setHot(i)}
            onPointerLeave={() => setHot((h) => (h === i ? -1 : h))}
            onFocus={() => setHot(i)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHot((h) => (h === i ? -1 : h))}
          >
            <div className="relative aspect-square" style={{ background: `radial-gradient(circle at 50% 45%, ${s.cfg.colors.sea}55, transparent 70%)` }}>
              <canvas
                ref={(el) => { cards.current[i] = el; }}
                aria-hidden="true"
                className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}
              />
              {!ready && <span className="absolute inset-0 grid place-items-center text-[12px] text-muted">Drawing…</span>}
              <div className="absolute inset-x-3 bottom-3 translate-y-1 opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100">
                <button
                  type="button"
                  onClick={() => use(s)}
                  className="ctl w-full cursor-pointer rounded-md bg-fg px-3 text-[13px] font-medium text-bg shadow-[0_4px_14px_rgb(0_0_0/0.4)] transition-colors hover:bg-white"
                >
                  Use this style
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-line px-3 py-2.5 text-[12.5px]">
              <span className="text-muted"><StyleIcon style={s.cfg.style} /></span>
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              <span className="flex flex-none -space-x-1" aria-hidden="true">
                {[s.cfg.colors.sea, s.cfg.colors.land, s.cfg.colors.accent].map((c, k) => (
                  <i key={k} className="block size-3 rounded-full ring-2 ring-panel-2" style={{ background: c }} />
                ))}
              </span>
            </div>
          </li>
        ))}
      </ul>

      {/* the shared renderer: kept in layout so it has a size, but off screen */}
      <canvas ref={host} aria-hidden="true" tabIndex={-1} className="pointer-events-none fixed top-0 -left-[10000px] size-[320px]" />
    </div>
  );
}
