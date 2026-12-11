import { GlobeEngine, type HoverInfo } from "../engine/GlobeEngine";
import { loadGeo, setDataBase, type GeoData } from "../geo";
import { DEFAULT_CONFIG, type GlobeConfig } from "../config";
import { fromPreset, toPreset, type Preset } from "../preset";
import { DEFAULT_EMBED, unpackConfig, type EmbedOptions } from "../share";

/*
 * Everything an embedded globe does, without any UI framework: load the map, read the look,
 * start the engine, wire hover / click / highlight, pause offscreen. The /embed page, the
 * <globalizer-globe> element and the React component are thin shells around this.
 */

export interface CountryRef {
  name: string;
  /** ISO 3166-1 alpha-2, e.g. "PH"; null for a few disputed areas */
  iso: string | null;
  lat: number;
  lng: number;
}

export interface EmbedEvents {
  countryHover?: (country: CountryRef | null) => void;
  markerHover?: (marker: { name: string } | null) => void;
  countryClick?: (country: CountryRef) => void;
  /** where to draw the hover label, already in canvas pixels; null hides it */
  tooltip?: (tip: HoverInfo | null) => void;
}

export interface MountOptions {
  /** A packed look (the part after #c= in an embed link) or a preset object from the Studio. */
  config?: string | object | null;
  options?: Partial<EmbedOptions>;
  /** Where /data/world.json and /data/countries.json live. Empty = this site. */
  dataBase?: string;
  events?: EmbedEvents;
  /**
   * Abort before the engine starts (e.g. the component unmounted while the map was loading).
   * Matters because a WebGL context can't be reused once a disposed engine has released it.
   */
  signal?: AbortSignal;
}

export interface GlobeController {
  flyTo(lat: number, lng: number): void;
  /** Highlight a country by name or ISO code; null clears it. Returns false if nothing matched. */
  highlight(country: string | null): boolean;
  /** Change part of the look, using the preset JSON shape (e.g. { palette: { land: "#ff6a3d" } }). */
  setConfig(partial: object): void;
  /** The current look as preset JSON. */
  getConfig(): Preset;
  setOptions(options: Partial<EmbedOptions>): void;
  reset(): void;
  pause(): void;
  play(): void;
  destroy(): void;
}

export class NoWebGLError extends Error {
  constructor() {
    super("WebGL is not available in this browser");
    this.name = "NoWebGLError";
  }
}

export function hasWebGL() {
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

async function readLook(config: MountOptions["config"], geo: GeoData): Promise<GlobeConfig> {
  if (!config) return DEFAULT_CONFIG;
  try {
    if (typeof config === "string") {
      // accept a whole embed link too, not just the packed part
      const packed = config.includes("c=") ? new URLSearchParams(config.split("#").pop()).get("c") ?? "" : config.trim();
      return await unpackConfig(packed, geo);
    }
    return fromPreset(config, geo);
  } catch (e) {
    console.warn("Globalizer: couldn't read this config, showing the default globe.", e);
    return DEFAULT_CONFIG;
  }
}

export async function mountGlobe(canvas: HTMLCanvasElement, mount: MountOptions = {}): Promise<GlobeController> {
  if (!hasWebGL()) throw new NoWebGLError();
  if (mount.dataBase !== undefined) setDataBase(mount.dataBase);
  const geo = await loadGeo();
  let cfg = await readLook(mount.config, geo);
  if (mount.signal?.aborted) throw new DOMException("Globe mount was aborted", "AbortError");
  let opts: EmbedOptions = { ...DEFAULT_EMBED, ...mount.options };
  const ev = mount.events ?? {};

  const eng = new GlobeEngine(canvas, geo, cfg);
  const applyOpts = () => {
    eng.allowDrag = opts.drag;
    eng.allowZoom = opts.zoom;
    if (!opts.labels) ev.tooltip?.(null);
  };
  applyOpts();

  const ref = (ci: number): CountryRef | null => {
    const c = geo.countries[ci - 1];
    return c ? { name: c.name, iso: c.iso ?? null, lat: c.lat, lng: c.lng } : null;
  };
  const apply = (next: GlobeConfig, fly = false) => {
    cfg = next;
    eng.setConfig(next);
    if (fly) eng.flyToSelection();
  };

  let lastCountry = 0;
  let lastMarker = -1;
  eng.events.onHover = (h) => {
    if (opts.labels) ev.tooltip?.(h);
    const mk = eng.hoverMarker;
    if (mk !== lastMarker) {
      lastMarker = mk;
      ev.markerHover?.(mk >= 0 && h ? { name: h.name } : null);
    }
    const ci = eng.hoverCountry;
    if (ci !== lastCountry) {
      lastCountry = ci;
      ev.countryHover?.(ci ? ref(ci) : null);
    }
  };
  eng.events.onPick = (ci) => {
    const c = ref(ci);
    if (!c) return;
    ev.countryClick?.(c);
    if (!opts.pick) return;
    const mode = cfg.hl.mode === "continent" ? "continent" : "country";
    const id = mode === "continent" ? geo.countries[ci - 1].continent : ci;
    const same = cfg.hl.mode === mode && cfg.hl.id === id;
    apply({ ...cfg, hl: { mode, id: same ? 0 : id } }, !same);
  };

  // Stop drawing while the globe is scrolled out of view or paused by the host.
  let visible = true;
  let paused = false;
  const run = () => eng.setRunning(visible && !paused);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  io.observe(canvas);

  if (cfg.hl.id) eng.flyToSelection();
  if (process.env.NODE_ENV !== "production") {
    // handy for poking at an embed from the dev console, like __globe in the studio
    Object.assign(window as unknown as Record<string, unknown>, { __embed: eng });
  }

  return {
    flyTo: (lat, lng) => eng.flyTo(lat, lng),
    highlight(country) {
      if (!country) {
        apply({ ...cfg, hl: { mode: cfg.hl.mode, id: 0 } });
        return true;
      }
      const q = country.trim().toLowerCase();
      const i = geo.countries.findIndex((c) => c.name.toLowerCase() === q || c.iso?.toLowerCase() === q);
      if (i < 0) return false;
      apply({ ...cfg, hl: { mode: "country", id: i + 1 } }, true);
      return true;
    },
    setConfig(partial) {
      if (!partial || typeof partial !== "object") return;
      const base = toPreset(cfg, geo) as unknown as Record<string, unknown>;
      apply(fromPreset(merge(base, partial as Record<string, unknown>), geo), true);
    },
    getConfig: () => toPreset(cfg, geo),
    setOptions(o) {
      opts = { ...opts, ...o };
      applyOpts();
    },
    reset: () => eng.reset(),
    pause() {
      paused = true;
      run();
    },
    play() {
      paused = false;
      run();
    },
    destroy() {
      io.disconnect();
      eng.dispose();
    },
  };
}
