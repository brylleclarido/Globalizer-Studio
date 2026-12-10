"use client";

import { useEffect, useState } from "react";
import { live } from "@/lib/engineRef";
import { useStudio } from "@/lib/store";
import { track } from "@/lib/analytics";
import { DEFAULT_EMBED, embedHash, packConfig, type EmbedOptions } from "@/lib/share";
import { Btn, Check, SegButton, Segmented } from "./ui";

type Format = "link" | "iframe";

function snippetFor(format: Format, url: string) {
  if (format === "link") return url;
  return `<iframe src="${url}" title="Interactive globe" loading="lazy" style="width:100%;max-width:640px;aspect-ratio:1/1;border:0;display:block"></iframe>`;
}

function promptFor(url: string) {
  return `Add this interactive 3D globe to my website. Paste the iframe below exactly as written and don't edit the src URL: everything after the # holds the globe's colors and settings. Put it where it fits the layout best (for example the hero section), keep it responsive (full width of its container, square, max 640px), and keep its background transparent.

${snippetFor("iframe", url)}`;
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
  const code = url ? snippetFor(format, url) : "";
  const flip = (k: "drag" | "zoom" | "labels" | "pick") => (v: boolean) => setOpts((o) => ({ ...o, [k]: v }));

  const copy = async (what: "code" | "prompt") => {
    if (!url) return;
    await navigator.clipboard.writeText(what === "code" ? code : promptFor(url));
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
        <Check
          label="Dark background"
          checked={opts.bg === "studio"}
          onChange={(v) => setOpts((o) => ({ ...o, bg: v ? "studio" : "none" }))}
        />
      </div>
      <Segmented cols={2}>
        <SegButton pressed={format === "iframe"} onClick={() => setFormat("iframe")}>
          Embed code
        </SegButton>
        <SegButton pressed={format === "link"} onClick={() => setFormat("link")}>
          Link
        </SegButton>
      </Segmented>
      <textarea
        readOnly
        aria-label={format === "link" ? "Embed link" : "Embed code"}
        value={code}
        rows={3}
        onFocus={(e) => e.currentTarget.select()}
        className="w-full resize-none rounded-md border border-transparent bg-panel-2 px-2.5 py-2 font-mono text-[11px] leading-snug break-all text-fg hover:border-line focus-visible:border-fg/40 focus-visible:outline-none"
      />
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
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
      {cfg.style === "photo" && (
        <p className="text-[12px] leading-snug text-muted">
          Uploaded photos stay on your computer, so the embed shows Photo-real with its built-in surface instead.
        </p>
      )}
    </div>
  );
}
