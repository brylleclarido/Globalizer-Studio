import {
  CITIES, DEFAULT_CONFIG, PALETTES, STYLES, fullPal,
  type GlobeConfig, type StyleKey, type HighlightMode,
} from "./config";
import type { GeoData } from "./geo";

/** Preset JSON, same shape as the prototype's plus a few new fields. */
export function toPreset(cfg: GlobeConfig, geo: GeoData | null) {
  const P = fullPal(cfg.colors);
  const hlName = !cfg.hl.id
    ? null
    : cfg.hl.mode === "country"
      ? geo?.countries[cfg.hl.id - 1]?.name ?? null
      : geo?.continents[cfg.hl.id] ?? null;
  return {
    version: 1,
    name: `${STYLES[cfg.style].name} / ${cfg.palette === "custom" ? "Custom" : PALETTES[cfg.palette]?.name ?? "Custom"}`,
    palette: {
      preset: cfg.palette,
      land: cfg.colors.land,
      accent: cfg.colors.accent,
      ocean: cfg.colors.sea,
      oceanOpacity: cfg.oceanOp,
    },
    surface: {
      style: cfg.style,
      dotSpacingDeg: cfg.spacing,
      dotSize: cfg.dotSize,
      dotShape: cfg.dotShape,
      oceanDots: cfg.oceanDots,
      hexHeight: cfg.hexHeight,
      scanPole: cfg.scanPole,
      colors: { land: P.land, ocean: P.ocean, sphere: P.sea },
    },
    atmosphere: { color: P.glow, strength: cfg.glow },
    motion: { autoRotate: cfg.speed, tiltDeg: cfg.tilt },
    layers: {
      arcs: { on: cfg.arcs, color: P.arc, intensity: cfg.arcIntensity, randomRoutes: cfg.randomRoutes, count: cfg.arcCount },
      markers: { on: cfg.markers, color: P.marker, intensity: cfg.markerIntensity, count: cfg.markerCount },
      mainMarker: cfg.main >= 0 ? { city: CITIES[cfg.main][0], color: P.accent } : null,
      hoverHighlight: cfg.hoverHl,
      highlight: { mode: cfg.hl.mode, region: hlName, color: P.arc, dimOthers: 0.28 },
    },
  };
}

export type Preset = ReturnType<typeof toPreset>;

const num = (v: unknown, d: number) => (typeof v === "number" && isFinite(v) ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);

/** Reads a preset back into a config. Unknown or missing fields fall back to defaults. */
export function fromPreset(raw: unknown, geo: GeoData | null): GlobeConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = (raw ?? {}) as any;
  const d = DEFAULT_CONFIG;
  const style: StyleKey = p.surface?.style in STYLES ? p.surface.style : d.style;
  const colors = {
    land: hex(p.palette?.land, d.colors.land),
    accent: hex(p.palette?.accent, d.colors.accent),
    sea: hex(p.palette?.ocean, d.colors.sea),
  };
  const preset = typeof p.palette?.preset === "string" ? p.palette.preset : "custom";
  const pal = PALETTES[preset];
  const palette = pal && pal.land === colors.land && pal.accent === colors.accent && pal.sea === colors.sea ? preset : "custom";
  const mainName = p.layers?.mainMarker?.city;
  const main = mainName ? CITIES.findIndex((c) => c[0] === mainName) : -1;
  const mode: HighlightMode = ["off", "continent", "country"].includes(p.layers?.highlight?.mode) ? p.layers.highlight.mode : "off";
  let id = 0;
  const region = p.layers?.highlight?.region;
  if (geo && region) {
    if (mode === "country") id = geo.countries.findIndex((c) => c.name === region) + 1;
    else if (mode === "continent") id = Math.max(0, geo.continents.indexOf(region));
  }
  return {
    style,
    palette,
    colors,
    spacing: Math.min(4, Math.max(1.4, num(p.surface?.dotSpacingDeg, d.spacing))),
    dotSize: Math.min(1, Math.max(0.3, num(p.surface?.dotSize, d.dotSize))),
    dotShape: p.surface?.dotShape === "square" ? "square" : "circle",
    oceanOp: Math.min(1, Math.max(0, num(p.palette?.oceanOpacity, d.oceanOp))),
    glow: Math.min(1, Math.max(0, num(p.atmosphere?.strength, d.glow))),
    speed: Math.min(1, Math.max(0, num(p.motion?.autoRotate, d.speed))),
    tilt: Math.min(40, Math.max(-40, num(p.motion?.tiltDeg, d.tilt))),
    hexHeight: Math.min(1, Math.max(0, num(p.surface?.hexHeight, d.hexHeight))),
    scanPole: bool(p.surface?.scanPole, d.scanPole),
    arcs: bool(p.layers?.arcs?.on, d.arcs),
    arcIntensity: Math.min(2, Math.max(0.2, num(p.layers?.arcs?.intensity, d.arcIntensity))),
    markerIntensity: Math.min(2, Math.max(0.2, num(p.layers?.markers?.intensity, d.markerIntensity))),
    randomRoutes: bool(p.layers?.arcs?.randomRoutes, d.randomRoutes),
    markerCount: Math.round(Math.min(CITIES.length, Math.max(2, num(p.layers?.markers?.count, d.markerCount)))),
    arcCount: Math.round(Math.min(20, Math.max(1, num(p.layers?.arcs?.count, d.arcCount)))),
    markers: bool(p.layers?.markers?.on, d.markers),
    oceanDots: bool(p.surface?.oceanDots, d.oceanDots),
    hoverHl: bool(p.layers?.hoverHighlight, d.hoverHl),
    main: p.layers && "mainMarker" in p.layers ? main : d.main,
    hl: { mode, id: Math.max(0, id) },
  };
}

const KEY = "globalizer.presets.v1";
export interface SavedPreset {
  name: string;
  savedAt: number;
  preset: Preset;
}
export function loadLibrary(): SavedPreset[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function saveLibrary(list: SavedPreset[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
