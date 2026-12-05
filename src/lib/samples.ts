import { CITIES, DEFAULT_CONFIG, PALETTES, STYLES, randomColors, type GlobeConfig, type StyleKey } from "./config";

export interface Sample {
  key: string;
  name: string;
  cfg: GlobeConfig;
}

const r = (a: number, b: number) => a + Math.random() * (b - a);
const ri = (a: number, b: number) => Math.round(r(a, b));
const chance = (p: number) => Math.random() < p;
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const round = (v: number, step: number) => Math.round(v / step) * step;

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A whole random look, kept inside ranges that read well. */
export function randomConfig(
  style: StyleKey,
  hue?: number,
  presets: string[] = Object.keys(PALETTES),
): { cfg: GlobeConfig; paletteName: string } {
  const usePreset = presets.length > 0 && chance(0.45);
  const presetKey = pick(presets.length ? presets : Object.keys(PALETTES));
  const colors = usePreset
    ? { land: PALETTES[presetKey].land, accent: PALETTES[presetKey].accent, sea: PALETTES[presetKey].sea }
    : randomColors(hue);
  const arcs = chance(0.8);
  const cfg: GlobeConfig = {
    ...DEFAULT_CONFIG,
    style,
    palette: usePreset ? presetKey : "custom",
    colors,
    spacing: round(r(1.6, 3), 0.1),
    dotSize: round(r(0.45, 0.85), 0.05),
    dotShape: chance(0.2) ? "square" : "circle",
    oceanOp: round(r(0.7, 1), 0.05),
    glow: round(r(0.3, 0.85), 0.05),
    speed: round(r(0.15, 0.5), 0.05),
    tilt: ri(-20, 30),
    hexHeight: round(r(0.2, 0.7), 0.05),
    scanPole: chance(0.5),
    arcs,
    arcIntensity: round(r(0.8, 1.4), 0.1),
    markerIntensity: round(r(0.8, 1.3), 0.1),
    randomRoutes: arcs && chance(0.4),
    markers: chance(0.85),
    markerCount: ri(6, 24),
    arcCount: ri(4, 16),
    oceanDots: (style === "dots" || style === "halftone") && chance(0.25),
    main: chance(0.7) ? ri(0, CITIES.length - 1) : -1,
    hl: { mode: "off", id: 0 },
  };
  return { cfg, paletteName: usePreset ? PALETTES[presetKey].name : "Custom" };
}

/** Nine looks: every style once, plus one more, in random order. */
export function randomSamples(count = 9): Sample[] {
  const styles = Object.keys(STYLES) as StyleKey[];
  const picks = shuffle([...shuffle(styles), ...shuffle(styles)].slice(0, count));
  const seed = Date.now().toString(36);
  const offset = Math.random() * 360;
  const hues = shuffle(picks.map((_, i) => offset + (i * 360) / count));
  // each preset palette shows up at most once per set, so no two cards share a style and palette
  const unused = Object.keys(PALETTES);
  return picks.map((style, i) => {
    const { cfg, paletteName } = randomConfig(style, hues[i], unused);
    if (cfg.palette !== "custom") unused.splice(unused.indexOf(cfg.palette), 1);
    return { key: `${seed}-${i}`, name: `${STYLES[style].name} · ${paletteName}`, cfg };
  });
}
