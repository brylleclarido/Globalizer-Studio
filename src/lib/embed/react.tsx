"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { HoverInfo } from "../engine/GlobeEngine";
import { mountGlobe, NoWebGLError, type CountryRef, type GlobeController } from "./controller";
import { SITE, defaultDataBase } from "./dataBase";
import { LogoMark } from "../../components/Logo";

/*
 * <GlobalizerGlobe config="..." onCountryClick={(c) => ...} />
 *
 * Styles are inline on purpose: the component ships inside other people's apps, which may not use
 * Tailwind. Restyle the label with tooltipClassName / tooltipStyle, or draw your own with
 * renderTooltip, or hide it with labels={false} and use onCountryHover.
 */

export interface GlobalizerGlobeProps {
  /** Packed look (from the Studio's Embed tab), a whole embed link, or a preset object. */
  config?: string | object;
  drag?: boolean;
  zoom?: boolean;
  labels?: boolean;
  pick?: boolean;
  /** Where the map files live; defaults to jsDelivr for this package version. */
  dataBase?: string;
  /** Show the small "Made with Globalizer" link. */
  credit?: boolean;
  className?: string;
  style?: CSSProperties;
  tooltipClassName?: string;
  tooltipStyle?: CSSProperties;
  renderTooltip?: (tip: { name: string }) => ReactNode;
  onReady?: () => void;
  onCountryHover?: (country: CountryRef | null) => void;
  onMarkerHover?: (marker: { name: string } | null) => void;
  onCountryClick?: (country: CountryRef) => void;
  /** Shown when WebGL is missing or the map can't load. */
  fallback?: ReactNode;
}

export type GlobalizerGlobeHandle = Omit<GlobeController, "destroy" | "setOptions">;

const tipBase: CSSProperties = {
  position: "absolute",
  pointerEvents: "none",
  transform: "translate(-50%, -140%)",
  whiteSpace: "nowrap",
  padding: "4px 8px",
  borderRadius: 6,
  font: "500 12px/1.3 system-ui, sans-serif",
  background: "#ededee",
  color: "#0e0f11",
  boxShadow: "0 1px 2px rgb(0 0 0 / 0.2)",
};

export const GlobalizerGlobe = forwardRef<GlobalizerGlobeHandle | null, GlobalizerGlobeProps>(function GlobalizerGlobe(props, ref) {
  const { config, drag = true, zoom = false, labels = true, pick = true, dataBase, credit = true } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctlRef = useRef<GlobeController | null>(null);
  const [tip, setTip] = useState<HoverInfo | null>(null);
  const [failed, setFailed] = useState(false);

  // latest callbacks, so changing a handler doesn't remount the globe
  const cb = useRef(props);
  useEffect(() => {
    cb.current = props;
  });

  // config is read once per value; objects are compared by content
  const configKey = typeof config === "string" ? config : JSON.stringify(config ?? null);

  useEffect(() => {
    let cancelled = false;
    let ctl: GlobeController | null = null;
    const abort = new AbortController();
    mountGlobe(canvasRef.current!, {
      config: configKey === "null" ? null : typeof config === "string" ? config : JSON.parse(configKey),
      options: { drag, zoom, labels, pick },
      dataBase: dataBase ?? defaultDataBase(),
      signal: abort.signal,
      events: {
        tooltip: setTip,
        countryHover: (c) => cb.current.onCountryHover?.(c),
        markerHover: (m) => cb.current.onMarkerHover?.(m),
        countryClick: (c) => cb.current.onCountryClick?.(c),
      },
    })
      .then((c) => {
        if (cancelled) return c.destroy();
        ctl = ctlRef.current = c;
        cb.current.onReady?.();
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        if (!(e instanceof NoWebGLError)) console.error(e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      abort.abort();
      ctl?.destroy();
      ctlRef.current = null;
    };
    // options are pushed live below; only a new look or data location remounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configKey, dataBase]);

  useEffect(() => {
    ctlRef.current?.setOptions({ drag, zoom, labels, pick });
  }, [drag, zoom, labels, pick]);

  useImperativeHandle(
    ref,
    () => ({
      flyTo: (lat, lng) => ctlRef.current?.flyTo(lat, lng),
      highlight: (c) => ctlRef.current?.highlight(c) ?? false,
      setConfig: (p) => ctlRef.current?.setConfig(p),
      getConfig: () => ctlRef.current!.getConfig(),
      reset: () => ctlRef.current?.reset(),
      pause: () => ctlRef.current?.pause(),
      play: () => ctlRef.current?.play(),
    }),
    [],
  );

  return (
    <div className={props.className} style={{ position: "relative", width: "100%", aspectRatio: "1 / 1", ...props.style }}>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        aria-label="Interactive globe"
        style={{ display: "block", width: "100%", height: "100%", touchAction: drag ? "none" : "pan-y", cursor: drag ? "grab" : "default", outline: "none" }}
      />
      {failed && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", font: "13px system-ui, sans-serif", color: "#9b9da4" }}>
          {props.fallback ?? "Couldn't show the 3D globe."}
        </div>
      )}
      {tip &&
        (props.renderTooltip ? (
          <div style={{ position: "absolute", left: tip.x, top: tip.y, pointerEvents: "none" }}>{props.renderTooltip({ name: tip.name })}</div>
        ) : (
          <div className={props.tooltipClassName} style={{ ...tipBase, left: tip.x, top: tip.y, ...props.tooltipStyle }}>
            {tip.name}
          </div>
        ))}
      {credit && (
        <a
          href={SITE}
          target="_blank"
          rel="noopener"
          style={{ position: "absolute", right: 8, bottom: 6, display: "flex", alignItems: "center", gap: 4, font: "500 10px system-ui, sans-serif", color: "#9b9da4", opacity: 0.6, textDecoration: "none" }}
        >
          <LogoMark size={12} />
          Made with Globalizer
        </a>
      )}
    </div>
  );
});
