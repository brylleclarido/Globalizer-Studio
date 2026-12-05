import { create } from "zustand";
import { DEFAULT_CONFIG, PALETTES, randomColors, type GlobeConfig, type HighlightMode, type Colors } from "./config";

interface StudioState {
  cfg: GlobeConfig;
  set: <K extends keyof GlobeConfig>(k: K, v: GlobeConfig[K]) => void;
  patch: (p: Partial<GlobeConfig>) => void;
  applyPalette: (key: string) => void;
  setColor: (k: keyof Colors, v: string) => void;
  /** new random palette; the previous one goes on a small undo stack */
  randomize: () => void;
  undoColors: () => void;
  colorHistory: { palette: string; colors: Colors }[];
  setHlMode: (m: HighlightMode) => void;
  selectRegion: (id: number) => void;
  replace: (cfg: GlobeConfig) => void;
  /** bumps to ask the globe to fly to the current selection */
  flySeq: number;
}

export const useStudio = create<StudioState>((set) => ({
  cfg: DEFAULT_CONFIG,
  flySeq: 0,
  colorHistory: [],
  set: (k, v) => set((s) => ({ cfg: { ...s.cfg, [k]: v } })),
  patch: (p) => set((s) => ({ cfg: { ...s.cfg, ...p } })),
  applyPalette: (key) =>
    set((s) => {
      const p = PALETTES[key];
      if (!p) return s;
      return { cfg: { ...s.cfg, palette: key, colors: { land: p.land, accent: p.accent, sea: p.sea } } };
    }),
  setColor: (k, v) => set((s) => ({ cfg: { ...s.cfg, palette: "custom", colors: { ...s.cfg.colors, [k]: v } } })),
  randomize: () =>
    set((s) => ({
      colorHistory: [...s.colorHistory, { palette: s.cfg.palette, colors: s.cfg.colors }].slice(-20),
      cfg: { ...s.cfg, palette: "custom", colors: randomColors() },
    })),
  undoColors: () =>
    set((s) => {
      const prev = s.colorHistory[s.colorHistory.length - 1];
      if (!prev) return s;
      return { colorHistory: s.colorHistory.slice(0, -1), cfg: { ...s.cfg, ...prev } };
    }),
  setHlMode: (m) => set((s) => ({ cfg: { ...s.cfg, hl: { mode: m, id: 0 } } })),
  selectRegion: (id) => set((s) => ({ cfg: { ...s.cfg, hl: { ...s.cfg.hl, id } }, flySeq: s.flySeq + 1 })),
  replace: (cfg) => set((s) => ({ cfg, flySeq: cfg.hl.id ? s.flySeq + 1 : s.flySeq })),
}));
