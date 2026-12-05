export type StyleKey =
  | "dots"
  | "halftone"
  | "wire"
  | "shaded"
  | "night"
  | "holo"
  | "hex"
  | "photo";

export type HighlightMode = "off" | "continent" | "country";
export type DotShape = "circle" | "square";

export interface Colors {
  land: string;
  accent: string;
  sea: string;
}

export interface GlobeConfig {
  style: StyleKey;
  palette: string; // palette key or "custom"
  colors: Colors;
  spacing: number; // degrees between dots
  dotSize: number;
  dotShape: DotShape;
  oceanOp: number;
  glow: number;
  speed: number;
  tilt: number;
  hexHeight: number;
  scanPole: boolean; // hologram scan follows the globe's north-south axis
  arcs: boolean;
  arcIntensity: number; // 0.2-2, multiplies arc opacity
  markerIntensity: number; // 0.2-2, multiplies marker opacity
  randomRoutes: boolean; // arcs pick new city pairs after each pass
  markers: boolean;
  markerCount: number; // how many cities get a marker (main marker always shows)
  arcCount: number; // how many arcs fly at once
  oceanDots: boolean;
  hoverHl: boolean;
  main: number; // city index, -1 = none
  hl: { mode: HighlightMode; id: number }; // country index (1-based) or continent id
}

export const STYLES: Record<StyleKey, { name: string; vector: boolean }> = {
  dots: { name: "Dot matrix", vector: true },
  halftone: { name: "Halftone", vector: true },
  wire: { name: "Wireframe", vector: true },
  shaded: { name: "Shaded map", vector: false },
  night: { name: "Night lights", vector: false },
  holo: { name: "Hologram", vector: false },
  hex: { name: "Hex bins", vector: true },
  photo: { name: "Photo-real", vector: false },
};

export const PALETTES: Record<string, Colors & { name: string }> = {
  indigo: { name: "Indigo", land: "#aab6ff", accent: "#ffb08a", sea: "#141a3a" },
  ink: { name: "Ink", land: "#f1f1ee", accent: "#ffd166", sea: "#16161b" },
  ember: { name: "Ember", land: "#ffb27a", accent: "#ffe2a8", sea: "#1f0f0c" },
  mint: { name: "Mint", land: "#8ef0c8", accent: "#c4a6ff", sea: "#08201b" },
  glacier: { name: "Glacier", land: "#a8dcff", accent: "#ffcf7a", sea: "#0a1826" },
  rose: { name: "Rose", land: "#ffb8c9", accent: "#8fe3d6", sea: "#231019" },
};

export const CITIES: [string, number, number][] = [
  ["San Francisco", 37.77, -122.42],
  ["New York", 40.71, -74.0],
  ["São Paulo", -23.55, -46.63],
  ["London", 51.5, -0.12],
  ["Lagos", 6.52, 3.38],
  ["Dubai", 25.2, 55.27],
  ["Mumbai", 19.07, 72.88],
  ["Singapore", 1.35, 103.82],
  ["Tokyo", 35.68, 139.69],
  ["Sydney", -33.87, 151.2],
  ["Manila", 14.6, 120.98],
  ["Mexico City", 19.43, -99.13],
  // Extra cities, ordered so any marker count stays spread around the globe.
  ["Paris", 48.86, 2.35],
  ["Los Angeles", 34.05, -118.24],
  ["Johannesburg", -26.2, 28.05],
  ["Seoul", 37.57, 126.98],
  ["Buenos Aires", -34.6, -58.38],
  ["Delhi", 28.61, 77.21],
  ["Moscow", 55.76, 37.62],
  ["Jakarta", -6.21, 106.85],
  ["Cairo", 30.04, 31.24],
  ["Toronto", 43.65, -79.38],
  ["Hong Kong", 22.32, 114.17],
  ["Lima", -12.05, -77.04],
  ["Nairobi", -1.29, 36.82],
  ["Berlin", 52.52, 13.4],
  ["Bangkok", 13.76, 100.5],
  ["Chicago", 41.88, -87.63],
  ["Auckland", -36.85, 174.76],
  ["Istanbul", 41.01, 28.98],
  ["Bogotá", 4.71, -74.07],
  ["Shanghai", 31.23, 121.47],
  ["Madrid", 40.42, -3.7],
  ["Riyadh", 24.71, 46.68],
  ["Vancouver", 49.28, -123.12],
  ["Santiago", -33.45, -70.67],
  ["Beijing", 39.9, 116.41],
  ["Casablanca", 33.57, -7.59],
  ["Rome", 41.9, 12.5],
  ["Honolulu", 21.31, -157.86],
];

/** The original 12 cities; night lights and hex hotspots keep using only these. */
export const CORE_CITIES = 12;

export const ARCS: [number, number][] = [
  [0, 8], [1, 3], [3, 5], [5, 7], [7, 9], [2, 4],
  [10, 0], [1, 2], [6, 3], [8, 10], [11, 1], [4, 5],
];

export const CONT_CENTER: Record<number, [number, number]> = {
  1: [4, 20], 2: [38, 92], 3: [52, 15], 4: [42, -98], 5: [-18, -60], 6: [-24, 140], 7: [-82, 20],
};

export const DEFAULT_CONFIG: GlobeConfig = {
  style: "dots",
  palette: "indigo",
  colors: { land: PALETTES.indigo.land, accent: PALETTES.indigo.accent, sea: PALETTES.indigo.sea },
  spacing: 2,
  dotSize: 0.6,
  dotShape: "circle",
  oceanOp: 1,
  glow: 0.55,
  speed: 0.3,
  tilt: 18,
  hexHeight: 0.35,
  scanPole: false,
  arcs: true,
  arcIntensity: 1,
  markerIntensity: 1,
  randomRoutes: false,
  markers: true,
  markerCount: 12,
  arcCount: 12,
  oceanDots: false,
  hoverHl: true,
  main: 10,
  hl: { mode: "off", id: 0 },
};

/* ---------- color helpers (same derivations as the prototype) ---------- */
export function rgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export function mixHex(a: string, b: string, t: number): string {
  const A = rgb(a), B = rgb(b);
  return "#" + A.map((v, q) => Math.round(v + (B[q] - v) * t).toString(16).padStart(2, "0")).join("");
}
export function hexA(h: string, a: number) {
  const [r, g, b] = rgb(h);
  return `rgba(${r},${g},${b},${a})`;
}

export interface FullPalette {
  land: string; accent: string; sea: string; arc: string;
  ocean: string; glow: string; lines: string; marker: string;
}
export function fullPal(c: Colors): FullPalette {
  return {
    land: c.land,
    accent: c.accent,
    sea: c.sea,
    arc: c.accent,
    ocean: mixHex(c.sea, c.land, 0.3),
    glow: mixHex(c.land, c.sea, 0.2),
    lines: mixHex(c.sea, c.land, 0.42),
    marker: mixHex(c.land, "#ffffff", 0.75),
  };
}

/* ---------- random palette ---------- */
function hsl(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
}
function lum(h: string): number {
  const c = rgb(h).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/**
 * A random palette that still looks designed: dark tinted ocean, light land with
 * strong contrast against it, and an accent picked from a harmony rule (analogous,
 * split-complementary, triadic or complementary) so it never matches the land.
 */
/** Random readable palette. `hue` nudges the base hue (used by Samples to spread looks around the wheel). */
export function randomColors(hue?: number): Colors {
  const r = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  for (let i = 0; i < 40; i++) {
    const base = hue !== undefined && i < 30 ? hue + r(-20, 20) : r(0, 360);
    const neutralLand = Math.random() < 0.15;
    const sea = hsl(base + r(-20, 20), r(30, 60), r(7, 13));
    const landHue = base + r(-25, 25);
    const land = neutralLand ? hsl(landHue, r(5, 15), r(88, 94)) : hsl(landHue, r(55, 95), r(68, 82));
    const offset = pick([r(35, 60), 150, 210, 120, 240, 180]) * (Math.random() < 0.5 ? 1 : -1);
    const accent = hsl(landHue + offset, r(75, 95), r(64, 74));
    if (contrast(land, sea) >= 8 && contrast(accent, sea) >= 6) return { land, accent, sea };
  }
  return { land: PALETTES.indigo.land, accent: PALETTES.indigo.accent, sea: PALETTES.indigo.sea };
}

/* ---------- marker / arc sets ---------- */
const cityVec = (i: number) => {
  const a = (CITIES[i][1] * Math.PI) / 180, b = (CITIES[i][2] * Math.PI) / 180;
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
};
/** Angle between two cities, in degrees. */
export function cityAngle(i: number, j: number): number {
  const p = cityVec(i), q = cityVec(j);
  return (Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * 180) / Math.PI;
}
export const MIN_ROUTE_DEG = 25;
const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** City indices that show a marker and that arcs may connect: the first markerCount, plus the main marker. */
export function routeCities(cfg: Pick<GlobeConfig, "markerCount" | "main">): number[] {
  const n = Math.max(2, Math.min(CITIES.length, Math.round(cfg.markerCount)));
  const ids = Array.from({ length: n }, (_, i) => i);
  if (cfg.main >= n) ids.push(cfg.main);
  return ids;
}

/**
 * The fixed (non-random) routes for a config: the original ARCS where both ends are
 * showing, then stable seeded pairs among the shown cities to fill arcCount.
 */
export function fixedRoutes(cfg: Pick<GlobeConfig, "markerCount" | "main" | "arcCount">): [number, number][] {
  const ids = routeCities(cfg);
  const shown = new Set(ids);
  const count = Math.max(0, Math.min(20, Math.round(cfg.arcCount)));
  const out: [number, number][] = [];
  const used = new Set<string>();
  const add = (a: number, b: number) => { out.push([a, b]); used.add(pairKey(a, b)); };
  for (const [a, b] of ARCS) if (out.length < count && shown.has(a) && shown.has(b)) add(a, b);
  let s = 12345;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; out.length < count && k < 2000; k++) {
    const a = ids[Math.floor(rnd() * ids.length)], b = ids[Math.floor(rnd() * ids.length)];
    if (a === b || used.has(pairKey(a, b)) || cityAngle(a, b) < MIN_ROUTE_DEG) continue;
    add(a, b);
  }
  return out;
}

/** A new random route among the shown cities: not `last`, not in `active`, far enough apart to read. */
export function randomRoute(ids: number[], active: [number, number][], last: [number, number]): [number, number] {
  const used = new Set(active.map(([a, b]) => pairKey(a, b)));
  used.add(pairKey(last[0], last[1]));
  for (let k = 0; k < 60; k++) {
    const a = ids[Math.floor(Math.random() * ids.length)], b = ids[Math.floor(Math.random() * ids.length)];
    if (a === b || used.has(pairKey(a, b)) || cityAngle(a, b) < MIN_ROUTE_DEG) continue;
    return [a, b];
  }
  return last;
}
