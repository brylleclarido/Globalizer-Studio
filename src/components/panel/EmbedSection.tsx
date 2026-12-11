"use client";

import { useEffect, useState } from "react";
import { live } from "@/lib/engineRef";
import { useStudio } from "@/lib/store";
import { track } from "@/lib/analytics";
import { DEFAULT_EMBED, embedHash, packConfig, type EmbedOptions } from "@/lib/share";
import { Btn, Check, SegButton, Segmented } from "./ui";

type Format = "iframe" | "script" | "react" | "link";

/** globalizer-globe is on npm (0.1.0, Dec 2026); set false to show the "works once published" note again. */
const PACKAGE_LIVE = true;
const PKG = "globalizer-globe";
const CDN = `https://cdn.jsdelivr.net/npm/${PKG}@0/dist/globalizer.js`;
const STAGE_BG = "#0e0f11";

const FORMATS: { key: Format; label: string }[] = [
  { key: "iframe", label: "iframe" },
  { key: "script", label: "Script" },
  { key: "react", label: "React" },
  { key: "link", label: "Link" },
];

/** Attributes / props that differ from the package defaults. */
function switches(o: EmbedOptions, react: boolean) {
  const out: string[] = [];
  if (!o.drag) out.push(react ? "drag={false}" : 'drag="false"');
  if (o.zoom) out.push("zoom");
  if (!o.labels) out.push(react ? "labels={false}" : 'labels="false"');
  if (!o.pick) out.push(react ? "pick={false}" : 'pick="false"');
  if (!o.credit) out.push(react ? "credit={false}" : 'credit="false"');
  if (o.bg === "studio") out.push(react ? `style={{ background: "${STAGE_BG}" }}` : `style="background:${STAGE_BG}"`);
  return out.length ? " " + out.join(" ") : "";
}

function snippetFor(format: Format, url: string, packed: string, o: EmbedOptions) {
  if (format === "link") return url;
  if (format === "script")
    return `<script src="${CDN}"></script>\n<globalizer-globe config="${packed}"${switches(o, false)}></globalizer-globe>`;
  if (format === "react")
    return `// npm install ${PKG}\nimport { GlobalizerGlobe } from "${PKG}/react";\n\n<GlobalizerGlobe config="${packed}"${switches(o, true)} />`;
  return `<iframe src="${url}" title="Interactive globe" loading="lazy" style="width:100%;max-width:640px;aspect-ratio:1/1;border:0;display:block"></iframe>`;
}

function promptFor(format: Format, code: string) {
  const how =
    format === "react"
      ? `Install the ${PKG} npm package and add the component below.`
      : format === "script"
        ? "Add the script tag once (in the page head or before the closing body tag) and place the <globalizer-globe> element below."
        : "Paste the iframe below exactly as written.";
  return `Add this interactive 3D globe to my website. ${how} Don't edit the config value or the URL: it holds the globe's colors and settings. Put it where it fits the layout best (for example the hero section), keep it responsive (full width of its container, square, max 640px), and keep its background transparent.

${code}`;
}

export default function EmbedSection() {
  const cfg = useStudio((s) => s.cfg);
  const [opts, setOpts] = useState<EmbedOptions>(DEFAULT_EMBED);
  const [format, setFormat] = useState<Format>("iframe");
  const [packed, setPacked] = useState("");
  const [copied, setCopied] = useState<"" | "code" | "prompt">("");

  useEffect(() => {
    let stale = false;
    packConfig(cfg, live.geo).then((p) => !stale && setPacked(p));
    return () => {
      stale = true;
    };
  }, [cfg]);

  const url = packed ? `${location.origin}/embed${embedHash(packed, opts)}` : "";
  const code = url ? snippetFor(format, url, packed, opts) : "";
  const promptCode = url ? snippetFor(format === "link" ? "iframe" : format, url, packed, opts) : "";
  const needsPackage = !PACKAGE_LIVE && (format === "script" || format === "react");
  const flip = (k: "drag" | "zoom" | "labels" | "pick" | "credit") => (v: boolean) => setOpts((o) => ({ ...o, [k]: v }));

  const copy = async (what: "code" | "prompt") => {
    if (!url) return;
    await navigator.clipboard.writeText(what === "code" ? code : promptFor(format, promptCode));
    setCopied(what);
    setTimeout(() => setCopied(""), 1500);
    track("embed_copied", { format: what === "prompt" ? "ai_prompt" : format, style: cfg.style });
  };

  return (
    <div className="grid gap-2.5">
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-muted">
        <Check label="Drag to rotate" checked={opts.drag} onChange={flip("drag")} />
        <Check label="Scroll to zoom" checked={opts.zoom} onChange={flip("zoom")} />
        <Check label="Hover labels" checked={opts.labels} onChange={flip("labels")} />
        <Check label="Click to highlight" checked={opts.pick} onChange={flip("pick")} />
        <Check label="Show credit" checked={opts.credit} onChange={flip("credit")} />
        <Check
          label="Dark background"
          checked={opts.bg === "studio"}
          onChange={(v) => setOpts((o) => ({ ...o, bg: v ? "studio" : "none" }))}
        />
      </div>
      <Segmented cols={4}>
        {FORMATS.map((f) => (
          <SegButton key={f.key} pressed={format === f.key} onClick={() => setFormat(f.key)}>
            {f.label}
          </SegButton>
        ))}
      </Segmented>
      <textarea
        readOnly
        aria-label={format === "link" ? "Embed link" : "Embed code"}
        value={code}
        rows={format === "react" || format === "script" ? 4 : 3}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full resize-none rounded-md border border-transparent bg-panel-2 px-2.5 py-2 font-mono text-[11px] leading-snug break-all text-fg hover:border-line focus-visible:border-fg/40 focus-visible:outline-none"
      />
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 whitespace-nowrap">
        <Btn primary onClick={() => copy("code")} disabled={!url}>
          {copied === "code" ? "Copied" : format === "link" ? "Copy link" : "Copy code"}
        </Btn>
        <Btn onClick={() => copy("prompt")} disabled={!url}>
          {copied === "prompt" ? "Copied" : "Copy AI prompt"}
        </Btn>
        <a
          href={url || undefined}
          target="_blank"
          rel="noopener"
          className="ctl grid cursor-pointer place-items-center rounded-md bg-raised px-3 text-[13px] font-medium text-fg transition-colors hover:bg-line-2"
        >
          Preview
        </a>
      </div>
      {needsPackage && (
        <p className="text-[12px] leading-snug text-muted">This code works once the globalizer-globe package is published on npm.</p>
      )}
      {cfg.style === "photo" && (
        <p className="text-[12px] leading-snug text-muted">
          Uploaded photos stay on your computer, so the embed shows Photo-real with its built-in surface instead.
        </p>
      )}
    </div>
  );
}
