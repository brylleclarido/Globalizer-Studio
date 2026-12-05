"use client";

import { useEffect, useMemo, useState } from "react";
import { useStudio } from "@/lib/store";
import type { GeoData } from "@/lib/geo";
import { download, fromPreset, loadLibrary, saveLibrary, toPreset, type SavedPreset } from "@/lib/preset";
import { Btn, Group } from "./ui";

const inputCls =
  "ctl min-w-0 flex-1 rounded-lg border border-line bg-panel-2 px-2.5 text-[13px] text-fg placeholder:text-muted hover:border-line-2";

export default function PresetsSection({ geo }: { geo: GeoData | null }) {
  const cfg = useStudio((s) => s.cfg);
  const replace = useStudio((s) => s.replace);
  const preset = useMemo(() => toPreset(cfg, geo), [cfg, geo]);
  const json = useMemo(() => JSON.stringify(preset, null, 2), [preset]);
  const [lib, setLib] = useState<SavedPreset[]>([]);
  const [name, setName] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // localStorage is browser-only, so read it after hydration
  useEffect(() => queueMicrotask(() => setLib(loadLibrary())), []);

  const persist = (l: SavedPreset[]) => {
    setLib(l);
    saveLibrary(l);
  };
  const save = () => {
    const n = name.trim() || preset.name;
    const rest = lib.filter((p) => p.name !== n);
    persist([{ name: n, savedAt: Date.now(), preset }, ...rest]);
    setName("");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setCopied("Copied");
    } catch {
      setCopied("Copy failed");
    }
    setTimeout(() => setCopied(null), 1400);
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      replace(fromPreset(data, geo));
      setErr(null);
    } catch {
      setErr("That file isn't a valid preset JSON.");
    }
  };

  return (
    <Group label="Presets">
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder={preset.name}
          aria-label="Preset name"
          className={inputCls}
        />
        <div className="w-20 flex-none">
          <Btn onClick={save}>Save</Btn>
        </div>
      </div>
      {lib.length === 0 ? (
        <p className="text-[12px] text-muted">Saved looks show up here. They stay in this browser.</p>
      ) : (
        <ul className="grid overflow-hidden rounded-lg border border-line">
          {lib.map((p) => (
            <li key={p.name} className="flex items-center border-b border-line text-[13px] last:border-b-0">
              <button
                type="button"
                className="ctl min-w-0 flex-1 cursor-pointer truncate px-2.5 text-left hover:bg-panel-2"
                onClick={() => replace(fromPreset(p.preset, geo))}
                title={`Load ${p.name}`}
              >
                {p.name}
              </button>
              <button
                type="button"
                aria-label={`Delete ${p.name}`}
                title="Delete"
                className="ctl grid w-9 flex-none cursor-pointer place-items-center text-muted hover:bg-panel-2 hover:text-danger"
                onClick={() => persist(lib.filter((x) => x.name !== p.name))}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <details className="group rounded-lg border border-line">
        <summary className="ctl flex cursor-pointer list-none items-center justify-between px-2.5 text-[13px] text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
          Share as JSON
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="transition-transform group-open:rotate-180"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </summary>
        <div className="grid gap-2 border-t border-line p-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            <Btn onClick={copy}>{copied ?? "Copy"}</Btn>
            <Btn onClick={() => download(new Blob([json], { type: "application/json" }), "globe-preset.json")}>Download</Btn>
            <label className="ctl grid w-full cursor-pointer place-items-center rounded-lg border border-line bg-panel-2 px-3 text-[13px] font-medium text-fg hover:border-line-2 focus-within:outline-2 focus-within:outline-fg">
              Import
              <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
          {err && <p role="alert" className="text-[12px] text-danger">{err}</p>}
          <pre className="scroll-thin max-h-44 overflow-auto rounded-md bg-bg px-3 py-2.5 font-mono text-[11.5px] leading-normal text-muted">
            {json}
          </pre>
        </div>
      </details>
    </Group>
  );
}
