"use client";

import { useEffect, useRef, useState } from "react";
import type { HoverInfo } from "@/lib/engine/GlobeEngine";
import { mountGlobe, NoWebGLError, type GlobeController } from "@/lib/embed/controller";
import { readEmbedHash, type EmbedOptions } from "@/lib/share";
import { LogoMark } from "@/components/Logo";

/*
 * The globe on its own, for iframes. Talks to the host page with postMessage:
 *
 *   out  { source: "globalizer", type: "ready" }
 *        { source: "globalizer", type: "countryHover", country: { name, iso, lat, lng } | null }
 *        { source: "globalizer", type: "markerHover", marker: { name } | null }
 *        { source: "globalizer", type: "countryClick", country: { name, iso, lat, lng } }
 *   in   { target: "globalizer", type: "flyTo", lat, lng }
 *        { target: "globalizer", type: "highlight", country: "Philippines" | "PH" | null }
 *        { target: "globalizer", type: "setConfig", config: <partial preset JSON> }
 *        { target: "globalizer", type: "reset" | "pause" | "play" }
 *
 * Messages carry country names only, never anything from the host page, so they go out with "*".
 * countryHover / countryClick also keep a top-level `name` for links copied during phase 1.
 */

type Status = "loading" | "ready" | "error" | "nogl";

function post(msg: Record<string, unknown>) {
  if (window.parent !== window) window.parent.postMessage({ source: "globalizer", ...msg }, "*");
}

export default function EmbedGlobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [tip, setTip] = useState<HoverInfo | null>(null);
  const [opts, setOpts] = useState<EmbedOptions | null>(null);

  useEffect(() => {
    let ctl: GlobeController | null = null;
    let cancelled = false;
    const abort = new AbortController();
    let removeListener = () => {};

    const { packed, opts } = readEmbedHash(location.hash);
    queueMicrotask(() => setOpts(opts));
    document.documentElement.dataset.embedBg = opts.bg;

    mountGlobe(canvasRef.current!, {
      config: packed,
      signal: abort.signal,
      options: opts,
      events: {
        tooltip: setTip,
        countryHover: (c) => post({ type: "countryHover", country: c, name: c?.name ?? null }),
        markerHover: (m) => post({ type: "markerHover", marker: m, name: m?.name ?? null }),
        countryClick: (c) => post({ type: "countryClick", country: c, ...c }),
      },
    })
      .then((c) => {
        if (cancelled) return c.destroy();
        ctl = c;
        const onMessage = (e: MessageEvent) => {
          const m = e.data;
          if (!m || typeof m !== "object" || m.target !== "globalizer") return;
          if (m.type === "flyTo" && typeof m.lat === "number" && typeof m.lng === "number") c.flyTo(m.lat, m.lng);
          else if (m.type === "highlight") c.highlight(typeof m.country === "string" ? m.country : null);
          else if (m.type === "setConfig" && m.config && typeof m.config === "object") c.setConfig(m.config);
          else if (m.type === "reset") c.reset();
          else if (m.type === "pause") c.pause();
          else if (m.type === "play") c.play();
        };
        window.addEventListener("message", onMessage);
        removeListener = () => window.removeEventListener("message", onMessage);
        setStatus("ready");
        post({ type: "ready" }); // after the listener, so commands sent on ready land
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        if (e instanceof NoWebGLError) return setStatus("nogl");
        console.error(e);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      abort.abort();
      removeListener();
      ctl?.destroy();
    };
  }, []);

  const studioBg = opts?.bg === "studio";
  const message =
    status === "nogl" ? "This browser can't show the 3D globe." : status === "error" ? "Couldn't load the globe." : null;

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
      {opts?.credit && (
        <a
          href="/"
          target="_blank"
          rel="noopener"
          className="absolute right-2 bottom-1.5 flex items-center gap-1 text-[10px] font-medium text-muted opacity-60 transition-opacity hover:opacity-100"
        >
          <LogoMark size={12} />
          Made with Globalizer
        </a>
      )}
    </div>
  );
}
