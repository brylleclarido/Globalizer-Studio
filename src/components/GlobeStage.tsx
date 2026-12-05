"use client";

import { useEffect, useRef, useState } from "react";
import { GlobeEngine, type HoverInfo } from "@/lib/engine/GlobeEngine";
import { loadGeo } from "@/lib/geo";
import { live } from "@/lib/engineRef";
import { useStudio } from "@/lib/store";
import { buildSvg } from "@/lib/exportSvg";
import { failIntro, INTRO_ZOOM, reportIntro, useIntro } from "@/lib/intro";

export default function GlobeStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [tip, setTip] = useState<HoverInfo | null>(null);
  const introPhase = useIntro((s) => s.phase);

  useEffect(() => {
    let engine: GlobeEngine | null = null;
    let cancelled = false;
    const unsubs: (() => void)[] = [];
    loadGeo()
      .then((geo) => {
        if (cancelled || !canvasRef.current) return;
        engine = new GlobeEngine(canvasRef.current, geo, useStudio.getState().cfg);
        live.engine = engine;
        // Behind the loader the globe sits zoomed in; it eases out when the loader leaves.
        if (useIntro.getState().phase === "loading") engine.setZoomNow(INTRO_ZOOM);
        reportIntro("engine", 0.6);
        // the engine's first frame compiles the shaders; count it as loaded after that
        requestAnimationFrame(() => requestAnimationFrame(() => reportIntro("engine", 1)));
        live.geo = geo;
        if (process.env.NODE_ENV !== "production") {
          // handy for poking at the globe from the dev console
          Object.assign(window as unknown as Record<string, unknown>, { __globe: live, __studio: useStudio, __svg: (bg = false) => buildSvg(engine!, { background: bg }) });
        }
        engine.events.onHover = setTip;
        engine.events.onPick = (ci) => {
          const { cfg, selectRegion } = useStudio.getState();
          if (cfg.hl.mode === "country") selectRegion(ci);
          else if (cfg.hl.mode === "continent") selectRegion(geo.countries[ci - 1].continent);
        };
        unsubs.push(
          useStudio.subscribe((s, p) => {
            if (s.cfg !== p.cfg) engine?.setConfig(s.cfg);
            if (s.flySeq !== p.flySeq) engine?.flyToSelection();
          }),
        );
        setStatus("ready");
      })
      .catch((e) => {
        console.error(e);
        failIntro();
        setStatus("error");
      });
    unsubs.push(
      useIntro.subscribe((s, p) => {
        // read the live engine: in dev, Strict Mode builds and disposes one engine first
        if (s.phase === "reveal" && p.phase === "loading") live.engine?.easeZoomTo(1, 1700);
      }),
    );
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
      engine?.dispose();
      live.engine = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Interactive globe. Drag to rotate in any direction, scroll or pinch to zoom, arrow keys rotate, 0 resets."
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />
      {status !== "ready" && (status === "error" || introPhase === "done") && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-[13px] text-muted">
          {status === "loading" ? "Drawing the world…" : "Couldn't load the map data. Reload to try again."}
        </div>
      )}
      {tip && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-[140%] whitespace-nowrap rounded-md bg-fg px-2 py-1 text-[12px] font-medium text-bg shadow-sm"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.name}
        </div>
      )}
    </div>
  );
}
