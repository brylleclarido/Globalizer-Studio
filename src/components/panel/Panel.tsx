"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CITIES, PALETTES, STYLES, type StyleKey, type Colors } from "@/lib/config";
import { useStudio } from "@/lib/store";
import { live } from "@/lib/engineRef";
import { track } from "@/lib/analytics";
import { loadGeo, type GeoData } from "@/lib/geo";
import { Check, Group, Row, SegButton, Segmented, Slider, selectCls } from "./ui";
import { ColorTile } from "./ColorPicker";
import PresetsSection from "./PresetsSection";
import { StyleIcon } from "./StyleIcons";

const CONT_ORDER = [1, 4, 5, 3, 2, 6, 7];

export default function Panel() {
  const cfg = useStudio((s) => s.cfg);
  const canUndoColors = useStudio((s) => s.colorHistory.length > 0);
  const { set, applyPalette, setColor, setHlMode, selectRegion, randomize, undoColors } = useStudio.getState();
  const [geo, setGeo] = useState<GeoData | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);

  useEffect(() => {
    loadGeo().then(setGeo).catch(() => {});
  }, []);

  const countryOptions = useMemo(
    () =>
      geo
        ? geo.countries
            .map((c, i) => ({ ...c, id: i + 1 }))
            .filter((c) => c.listed)
            .sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [geo],
  );

  const hlNote = (() => {
    const { mode, id } = cfg.hl;
    if (mode === "off") return "Spotlight a continent or country and dim the rest.";
    if (!id) return "Choose from the list, or click land on the globe.";
    if (!geo) return "";
    if (mode === "country") {
      const c = geo.countries[id - 1];
      return `${c.name} · ${geo.continents[c.continent]}`;
    }
    return `${geo.continents[id]} · auto-spin pauses while a region is lit`;
  })();

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    new THREE.TextureLoader().load(url, (tex) => {
      tex.flipY = false;
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      live.engine?.setPhoto(tex);
      setPhotoName(file.name);
      URL.revokeObjectURL(url);
    });
  };

  const isDots = cfg.style === "dots" || cfg.style === "halftone";

  return (
    <div className="grid content-start" data-reveal-list>
      <Group label="Style">
        <Segmented cols={2}>
          {(Object.keys(STYLES) as StyleKey[]).map((k) => (
            <SegButton key={k} pressed={cfg.style === k} onClick={() => {
              if (k !== cfg.style) track("style_changed", { style: k });
              set("style", k);
            }}>
              <span className="flex min-w-0 items-center gap-2 py-1.5 pl-1">
                <StyleIcon style={k} />
                <span className="truncate">{STYLES[k].name}</span>
              </span>
            </SegButton>
          ))}
        </Segmented>
      </Group>

      <Group
        label="Colors"
        aside={
          <div className="flex items-center gap-1">
            {canUndoColors && (
              <button
                type="button"
                onClick={undoColors}
                className="h-7 cursor-pointer rounded-md px-2 text-[12px] text-muted transition-colors hover:bg-raised hover:text-fg"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                randomize();
                track("palette_randomized");
              }}
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-raised px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-line-2"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 4h2.5c1.2 0 2.3.6 3 1.6l1 1.4M2 12h2.5c1.2 0 2.3-.6 3-1.6l2-2.8c.7-1 1.8-1.6 3-1.6H14M12 2l2 2-2 2M12 10l2 2-2 2M10.5 12H14" />
              </svg>
              Randomize
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ["land", "Land"],
              ["accent", "Accent"],
              ["sea", "Ocean"],
            ] as [keyof Colors, string][]
          ).map(([k, label]) => (
            <ColorTile key={k} label={label} value={cfg.colors[k]} onChange={(v) => setColor(k, v)} />
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Palette presets">
          {Object.entries(PALETTES).map(([k, p]) => (
            <button
              key={k}
              type="button"
              aria-pressed={cfg.palette === k}
              onClick={() => {
                if (k !== cfg.palette) track("palette_selected", { palette: k });
                applyPalette(k);
              }}
              className={`ctl flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md border py-1 pl-1.5 pr-2 text-[12.5px] transition-colors ${
                cfg.palette === k ? "border-fg/45 bg-raised text-fg" : "border-transparent bg-panel-2 text-muted hover:border-line hover:text-fg"
              }`}
            >
              <span className="flex -space-x-1" aria-hidden="true">
                {[p.sea, p.land, p.accent].map((c, i) => (
                  <i key={i} className="block size-3.5 rounded-full ring-2 ring-panel-2" style={{ background: c }} />
                ))}
              </span>
              <span className="truncate">{p.name}</span>
            </button>
          ))}
        </div>
      </Group>

      <Group label="Highlight">
        <div role="group" aria-label="Highlight mode">
          <Segmented cols={3}>
            {(["off", "continent", "country"] as const).map((m) => (
              <SegButton key={m} pressed={cfg.hl.mode === m} onClick={() => setHlMode(m)}>
                {m === "off" ? "Off" : m === "continent" ? "Continent" : "Country"}
              </SegButton>
            ))}
          </Segmented>
        </div>
        {cfg.hl.mode === "continent" && geo && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Continents">
            {CONT_ORDER.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={cfg.hl.id === k}
                onClick={() => selectRegion(k)}
                className={`ctl cursor-pointer rounded-md border px-3 text-[12.5px] transition-colors ${
                  cfg.hl.id === k ? "border-fg/45 bg-raised text-fg" : "border-transparent bg-panel-2 text-muted hover:border-line hover:text-fg"
                }`}
              >
                {geo.continents[k]}
              </button>
            ))}
          </div>
        )}
        {cfg.hl.mode === "country" && (
          <Row label="Country" htmlFor="hl-country">
            <select
              id="hl-country"
              className={selectCls}
              value={cfg.hl.id || ""}
              onChange={(e) => selectRegion(+e.target.value)}
            >
              <option value="" disabled>
                Choose a country…
              </option>
              {countryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Row>
        )}
        <p className="text-[12px] leading-snug text-muted">{hlNote}</p>
        <Check label="Highlight countries on hover" checked={cfg.hoverHl} onChange={(v) => set("hoverHl", v)} />
      </Group>

      <Group label="Adjust">
        <div className="grid">
          {(isDots || cfg.style === "holo") && (
            <>
              <Slider label={cfg.style === "holo" ? "Line spacing" : "Dot spacing"} value={cfg.spacing} min={1.4} max={4} step={0.1} format={(v) => v.toFixed(1) + "°"} onChange={(v) => set("spacing", v)} />
              <Slider label={cfg.style === "holo" ? "Line weight" : "Dot size"} value={cfg.dotSize} min={0.3} max={1} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => set("dotSize", v)} />
            </>
          )}
          {cfg.style === "night" && (
            <Slider label="City glow" value={cfg.dotSize} min={0.3} max={1} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => set("dotSize", v)} />
          )}
          {cfg.style === "hex" && (
            <Slider label="Extrusion" value={cfg.hexHeight} min={0} max={1} step={0.05} format={(v) => Math.round(v * 100) + "%"} onChange={(v) => set("hexHeight", v)} />
          )}
          <Slider label="Ocean opacity" value={cfg.oceanOp} min={0} max={1} step={0.05} format={(v) => Math.round(v * 100) + "%"} onChange={(v) => set("oceanOp", v)} />
          <Slider label="Atmosphere" value={cfg.glow} min={0} max={1} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => set("glow", v)} />
          <Slider label="Spin speed" value={cfg.speed} min={0} max={1} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => set("speed", v)} />
          <Slider label="Start tilt" value={cfg.tilt} min={-40} max={40} step={1} format={(v) => v + "°"} onChange={(v) => set("tilt", v)} />
        </div>
        {isDots && (
          <Row label="Dot shape">
            <Segmented>
              <SegButton pressed={cfg.dotShape === "circle"} onClick={() => set("dotShape", "circle")}>Circle</SegButton>
              <SegButton pressed={cfg.dotShape === "square"} onClick={() => set("dotShape", "square")}>Square</SegButton>
            </Segmented>
          </Row>
        )}
        {cfg.style === "holo" && (
          <Check label="Scan from the north pole" checked={cfg.scanPole} onChange={(v) => set("scanPole", v)} />
        )}
        {cfg.style === "photo" && (
          <div className="grid gap-1.5 text-[12.5px] text-muted">
            <label className="ctl relative flex cursor-pointer items-center justify-between gap-2 rounded-md border border-dashed border-line-2 bg-panel-2 px-3 py-2 text-fg hover:border-fg/50">
              <span className="truncate">{photoName ?? "Load a satellite image (equirectangular)"}</span>
              <span className="text-[12px] text-muted">Browse</span>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
            </label>
            {photoName && (
              <button
                type="button"
                className="cursor-pointer justify-self-start text-fg underline underline-offset-2 hover:text-white"
                onClick={() => {
                  live.engine?.setPhoto(null);
                  setPhotoName(null);
                }}
              >
                Back to the procedural surface
              </button>
            )}
          </div>
        )}
      </Group>

      <Group label="Overlays">
        <div className="grid grid-cols-3 gap-x-3">
          <Check label="Arcs" checked={cfg.arcs} onChange={(v) => set("arcs", v)} />
          <Check label="Markers" checked={cfg.markers} onChange={(v) => set("markers", v)} />
          <Check label="Ocean dots" checked={cfg.oceanDots} onChange={(v) => set("oceanDots", v)} />
        </div>
        {(cfg.arcs || cfg.markers) && (
          <div className="grid">
            {cfg.markers && (
              <Slider label="Markers" value={cfg.markerCount} min={2} max={CITIES.length} step={1} format={(v) => String(v)} onChange={(v) => set("markerCount", v)} />
            )}
            {cfg.arcs && (
              <Slider label="Arcs" value={cfg.arcCount} min={1} max={20} step={1} format={(v) => String(v)} onChange={(v) => set("arcCount", v)} />
            )}
            {cfg.arcs && (
              <Slider label="Arc intensity" value={cfg.arcIntensity} min={0.2} max={2} step={0.05} format={(v) => Math.round(v * 100) + "%"} onChange={(v) => set("arcIntensity", v)} />
            )}
            {cfg.markers && (
              <Slider label="Marker intensity" value={cfg.markerIntensity} min={0.2} max={2} step={0.05} format={(v) => Math.round(v * 100) + "%"} onChange={(v) => set("markerIntensity", v)} />
            )}
          </div>
        )}
        {cfg.arcs && (
          <Check label="Randomize routes" checked={cfg.randomRoutes} onChange={(v) => set("randomRoutes", v)} />
        )}
        <Row label="Main marker" htmlFor="main-marker">
          <select id="main-marker" className={selectCls} value={cfg.main} onChange={(e) => set("main", +e.target.value)}>
            <option value={-1}>None</option>
            {CITIES.map((c, i) => (
              <option key={c[0]} value={i}>
                {c[0]}
              </option>
            ))}
          </select>
        </Row>
      </Group>

      <PresetsSection geo={geo} />
    </div>
  );
}
