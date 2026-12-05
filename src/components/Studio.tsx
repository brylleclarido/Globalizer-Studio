"use client";

import dynamic from "next/dynamic";
import { live } from "@/lib/engineRef";
import Panel from "./panel/Panel";
import ExportSection from "./panel/ExportSection";

const GlobeStage = dynamic(() => import("./GlobeStage"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-[13px] text-muted">Starting the globe…</div>,
});

const toolBtn =
  "ctl grid min-w-8 cursor-pointer place-items-center rounded-md px-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-line hover:text-fg";

export default function Studio() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex h-12 flex-none items-center border-b border-line px-4">
        <h1 className="text-[15px] font-semibold tracking-tight">Globalizer</h1>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_360px] grid-rows-[minmax(0,1fr)] max-[900px]:grid-cols-1 max-[900px]:grid-rows-[minmax(380px,58vh)_auto] max-[900px]:overflow-auto">
        <div className="relative min-h-0 overflow-hidden bg-bg">
          <GlobeStage />
          <div className="absolute right-3 top-3 flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5">
            <button className={toolBtn} aria-label="Zoom in" title="Zoom in" onClick={() => live.engine?.zoomBy(1.2)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
            <button className={toolBtn} aria-label="Zoom out" title="Zoom out" onClick={() => live.engine?.zoomBy(1 / 1.2)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
            <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />
            <button className={toolBtn} onClick={() => live.engine?.reset()}>Reset view</button>
          </div>
          <p className="pointer-events-none absolute bottom-3 left-4 right-4 text-[12px] text-muted max-[900px]:hidden">
            Drag to rotate · Scroll to zoom · Double-click to reset · Click land to highlight
          </p>
        </div>
        <aside className="flex min-h-0 flex-col max-[900px]:min-h-max border-l border-line bg-panel max-[900px]:border-l-0 max-[900px]:border-t">
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-5 max-[900px]:flex-none max-[900px]:overflow-visible">
            <Panel />
          </div>
          <div className="flex-none border-t border-line bg-panel px-4 py-3 max-[900px]:sticky max-[900px]:bottom-0">
            <ExportSection />
          </div>
        </aside>
      </main>
    </div>
  );
}
