"use client";

import { useEffect, useRef, useState } from "react";
import { GlobeEngine, type HoverInfo } from "@/lib/engine/GlobeEngine";
import { loadGeo, type GeoData } from "@/lib/geo";
import { DEFAULT_CONFIG, type GlobeConfig } from "@/lib/config";
import { fromPreset, toPreset } from "@/lib/preset";
import { readEmbedHash, unpackConfig, type EmbedOptions } from "@/lib/share";

/*
 * The globe on its own, for iframes. Talks to the host page with postMessage:
 *
 *   out  { source: "globalizer", type: "ready" }
 *        { source: "globalizer", type: "countryHover" | "markerHover", name: string | null }
 *        { source: "globalizer", type: "countryClick", name, lat, lng }
 *   in   { target: "globalizer", type: "flyTo", lat, lng }
 *        { target: "globalizer", type: "highlight", country: string | null }
 *        { target: "globalizer", type: "setConfig", config: <partial preset JSON> }
 *        { target: "globalizer", type: "reset" | "pause" | "play" }
 *
 * Messages carry country names only, never anything from the host page, so they go out with "*".
 */

type Status = "loading" | "ready" | "error" | "nogl";

function post(msg: Record<string, unknown>) {
  if (window.parent !== window) window.parent.postMessage({ source: "globalizer", ...msg }, "*");
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Deep-merges a partial preset over a full one; arrays and primitives replace. */
function merge(base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = base[k];
    out[k] =
      v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)
        ? merge(b as Record<string, unknown>, v as Record<string, unknown>)
        : v;
  }
  return out;
}

export default function EmbedGlobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [tip, setTip] = useState<HoverInfo | null>(null);
  const [opts, setOpts] = useState<EmbedOptions | null>(null);

  useEffect(() => {
    let engine: GlobeEngine | null = null;
    let cancelled = false;
    const cleanups: (() => void)[] = [];

    const { packed, opts } = readEmbedHash(location.hash);
    queueMicrotask(() => setOpts(opts));
    document.documentElement.dataset.embedBg = opts.bg;

    if (!hasWebGL()) {
      queueMicrotask(() => setStatus("nogl"));
      return;
    }

    loadGeo()
      .then(async (geo: GeoData) => {
        let cfg: GlobeConfig = DEFAULT_CONFIG;
        if (packed) {
          try {
            cfg = await unpackConfig(packed, geo);
          } catch (e) {
            console.warn("Globalizer: couldn't read this embed link, showing the default globe.", e);
          }
        }
        if (cancelled || !canvasRef.current) return;
        engine = new GlobeEngine(canvasRef.current, geo, cfg);
        const eng = engine;
        eng.allowDrag = opts.drag;
        eng.allowZoom = opts.zoom;
        if (process.env.NODE_ENV !== "production") {
          // handy for poking at the embed from the dev console, like __globe in the studio
          Object.assign(window as unknown as Record<string, unknown>, { __embed: eng });
        }

        const apply = (next: GlobeConfig, fly = false) => {
          cfg = next;
          eng.setConfig(next);
          if (fly) eng.flyToSelection();
        };

        let lastHover = "";
        eng.events.onHover = (h) => {
          if (opts.labels) setTip(h);
          const kind = eng.hoverMarker >= 0 ? "markerHover" : "countryHover";
          const key = h ? `${kind}:${h.name}` : "";
          if (key === lastHover) return;
          if (lastHover && !h) post({ type: lastHover.split(":")[0], name: null });
          else if (h) post({ type: kind, name: h.name });
          lastHover = key;
        };

        eng.events.onPick = (ci) => {
          const c = geo.countries[ci - 1];
          if (!c) return;
          post({ type: "countryClick", name: c.name, lat: c.lat, lng: c.lng });
          if (!opts.pick) return;
          const mode = cfg.hl.mode === "continent" ? "continent" : "country";
          const id = mode === "continent" ? c.continent : ci;
          const same = cfg.hl.mode === mode && cfg.hl.id === id;
          apply({ ...cfg, hl: { mode, id: same ? 0 : id } }, !same);
        };

        const onMessage = (e: MessageEvent) => {
          const m = e.data;
          if (!m || typeof m !== "object" || m.target !== "globalizer") return;
          switch (m.type) {
            case "flyTo":
              if (typeof m.lat === "number" && typeof m.lng === "number") eng.flyTo(m.lat, m.lng);
              break;
            case "highlight": {
              const i = typeof m.country === "string" ? geo.countries.findIndex((c) => c.name.toLowerCase() === m.country.toLowerCase()) : -1;
              apply({ ...cfg, hl: i >= 0 ? { mode: "country", id: i + 1 } : { mode: cfg.hl.mode, id: 0 } }, i >= 0);
              break;
            }
            case "setConfig":
              if (m.config && typeof m.config === "object") {
                const base = toPreset(cfg, geo) as unknown as Record<string, unknown>;
                apply(fromPreset(merge(base, m.config), geo), true);
              }
              break;
            case "reset":
              eng.reset();
              break;
            case "pause":
              eng.setRunning(false);
              break;
            case "play":
              eng.setRunning(true);
              break;
          }
        };
        window.addEventListener("message", onMessage);
        cleanups.push(() => window.removeEventListener("message", onMessage));

        // Stop drawing while the embed is scrolled out of view.
        const io = new IntersectionObserver(([entry]) => eng.setRunning(entry.isIntersecting));
        io.observe(canvasRef.current);
        cleanups.push(() => io.disconnect());

        if (cfg.hl.id) eng.flyToSelection();
        setStatus("ready");
        post({ type: "ready" });
      })
      .catch((e) => {
        console.error(e);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      cleanups.forEach((f) => f());
      engine?.dispose();
    };
  }, []);

  const studioBg = opts?.bg === "studio";
  const message =
    status === "loading" ? null : status === "nogl" ? "This browser can't show the 3D globe." : status === "error" ? "Couldn't load the globe." : null;

  return (
    <div className={`relative h-dvh w-full overflow-hidden ${studioBg ? "bg-bg" : ""}`}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Interactive globe"
        className={`block h-full w-full ${opts && !opts.drag ? "touch-pan-y" : "cursor-grab touch-none active:cursor-grabbing"}`}
      />
      {message && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-4 text-center text-[13px] text-muted">{message}</div>
      )}
      {tip && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-[140%] whitespace-nowrap rounded-md bg-fg px-2 py-1 text-[12px] font-medium text-bg shadow-sm"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.name}
        </div>
      )}
      <a
        href="/"
        target="_blank"
        rel="noopener"
        className="absolute right-2 bottom-1.5 text-[10px] font-medium text-muted opacity-60 transition-opacity hover:opacity-100"
      >
        Made with Globalizer
      </a>
    </div>
  );
}
