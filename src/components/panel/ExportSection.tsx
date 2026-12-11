"use client";

import { useState } from "react";
import { live } from "@/lib/engineRef";
import { useStudio } from "@/lib/store";
import { STYLES } from "@/lib/config";
import { buildSvg } from "@/lib/exportSvg";
import { download } from "@/lib/preset";
import { track } from "@/lib/analytics";
import { Btn, SegButton, Segmented, selectCls } from "./ui";
import EmbedSection from "./EmbedSection";

// Matches the studio background so an exported image looks like the preview.
export const STAGE_BG = "#0e0f11";

function paintBg(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = STAGE_BG;
  ctx.fillRect(0, 0, w, h);
}

export default function ExportSection() {
  const [tab, setTab] = useState<"image" | "embed">("image");
  return (
    <section aria-label="Export" className="grid gap-2.5">
      <Segmented cols={2}>
        <SegButton pressed={tab === "image"} onClick={() => setTab("image")}>
          Image
        </SegButton>
        <SegButton pressed={tab === "embed"} onClick={() => setTab("embed")}>
          Embed
        </SegButton>
      </Segmented>
      {tab === "image" ? <ImageExport /> : <EmbedSection />}
    </section>
  );
}

function ImageExport() {
  const style = useStudio((s) => s.cfg.style);
  const [scale, setScale] = useState(2);
  const [bg, setBg] = useState(false);
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<"png" | "svg">("png");

  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

  const png = async () => {
    const e = live.engine;
    if (!e) return;
    track("export_clicked", { format: "png", style, scale, background: bg });
    setBusy(true);
    try {
      const blob = await e.snapshot(scale, bg ? paintBg : undefined);
      download(blob, `globe-${style}-${stamp()}.png`);
    } finally {
      setBusy(false);
    }
  };
  const svg = () => {
    const e = live.engine;
    if (!e) return;
    track("export_clicked", { format: "svg", style, background: bg });
    const text = buildSvg(e, { background: bg });
    download(new Blob([text], { type: "image/svg+xml" }), `globe-${style}-${stamp()}.svg`);
  };

  const flatSvg = !STYLES[style].vector;
  const isSvg = format === "svg";

  return (
    <div className="grid gap-2.5">
      <div className="flex items-center gap-3 text-[13px]">
        <label className={`flex items-center gap-2 text-muted ${isSvg ? "opacity-50" : ""}`}>
          Size
          <select
            value={scale}
            onChange={(e) => setScale(+e.target.value)}
            disabled={isSvg}
            title={isSvg ? "SVG is resolution-independent" : undefined}
            className="ctl cursor-pointer rounded-md border border-transparent bg-panel-2 px-2 text-fg hover:border-line disabled:cursor-not-allowed"
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </label>
        <label className="ctl ml-auto flex cursor-pointer items-center gap-2 text-muted">
          <input type="checkbox" checked={bg} onChange={(e) => setBg(e.target.checked)} />
          Background
        </label>
      </div>
      <div className="grid grid-cols-[84px_1fr] gap-2">
        <select
          aria-label="Export format"
          value={format}
          onChange={(e) => setFormat(e.target.value as "png" | "svg")}
          className={selectCls}
        >
          <option value="png">PNG</option>
          <option value="svg">SVG</option>
        </select>
        <Btn primary onClick={isSvg ? svg : png} disabled={busy}>
          {busy ? "Rendering…" : `Export ${isSvg ? "SVG" : "PNG"}`}
        </Btn>
      </div>
      {flatSvg && isSvg && (
        <p className="text-[12px] leading-snug text-muted">
          {STYLES[style].name} lighting only exists in the GPU, so its SVG uses flat land shapes. The PNG keeps the full look.
        </p>
      )}
    </div>
  );
}
