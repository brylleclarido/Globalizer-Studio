"use client";

import dynamic from "next/dynamic";
import { live } from "@/lib/engineRef";
import { track } from "@/lib/analytics";
import Panel from "./panel/Panel";
import ExportSection from "./panel/ExportSection";
import SamplesMenu from "./SamplesMenu";
import { LogoMark } from "./Logo";
import IntroOverlay, { IntroRoot } from "./IntroOverlay";

/** Chuy's portfolio, linked from "Meet the Maker". */
const PORTFOLIO_URL = "https://brylleclarido.com";
const BEER_URL = "https://buymeacoffee.com/brylle";

const navLink =
  "ctl flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-raised hover:text-fg";

const GlobeStage = dynamic(() => import("./GlobeStage"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-[13px] text-muted">Starting the globe…</div>,
});

const toolBtn =
  "ctl grid min-w-8 cursor-pointer place-items-center rounded-md px-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-line hover:text-fg";

export default function Studio() {
  return (
    <>
    <IntroRoot className="relative flex h-dvh flex-col overflow-hidden">
      <header data-reveal="down" className="flex h-12 flex-none items-center justify-between gap-3 border-b border-line px-4 max-[640px]:px-3">
        <h1 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold tracking-tight">
          <LogoMark />
          <span className="truncate">Globalizer Studio</span>
          <span className="sr-only">: free 3D globe generator with SVG and PNG export</span>
        </h1>
        <nav aria-label="Main" className="flex flex-none items-center gap-0.5">
          <SamplesMenu className={navLink} />
          <a href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer" className={navLink} onClick={() => track("outbound_click", { link: "meet_the_maker" })} aria-label="Meet the Maker (opens in a new tab)">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <circle cx="8" cy="5.5" r="2.75" />
              <path d="M2.75 14c.6-2.6 2.7-4.25 5.25-4.25S12.65 11.4 13.25 14" />
            </svg>
            <span className="max-[640px]:sr-only">Meet the Maker</span>
          </a>
          <a href={BEER_URL} target="_blank" rel="noopener noreferrer" className={navLink} onClick={() => track("outbound_click", { link: "buy_me_a_beer" })} aria-label="Buy me a beer (opens in a new tab)">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 4.5h7.5V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
              <path d="M10.5 6.5h1.75a1.25 1.25 0 0 1 1.25 1.25v2a1.25 1.25 0 0 1-1.25 1.25H10.5M5.5 7v4.5M8 7v4.5" />
              <path d="M3 4.5c0-1.1.9-2 2-2 .5-.6 1.2-1 2-1s1.6.4 2 1c.9 0 1.5.9 1.5 2" />
            </svg>
            <span className="max-[640px]:sr-only">Buy me a beer</span>
          </a>
        </nav>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_360px] grid-rows-[minmax(0,1fr)] max-[900px]:grid-cols-1 max-[900px]:grid-rows-[minmax(380px,58vh)_auto] max-[900px]:overflow-auto">
        <div className="relative min-h-0 overflow-hidden bg-bg">
          <div data-reveal="stage" className="h-full">
            <GlobeStage />
          </div>
          <div data-reveal="tools" className="absolute right-3 top-3 flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5">
            <button className={toolBtn} aria-label="Zoom in" title="Zoom in" onClick={() => live.engine?.zoomBy(1.2)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
            <button className={toolBtn} aria-label="Zoom out" title="Zoom out" onClick={() => live.engine?.zoomBy(1 / 1.2)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
            <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />
            <button className={toolBtn} onClick={() => live.engine?.reset()}>Reset view</button>
          </div>
          <p data-reveal="tools" className="pointer-events-none absolute bottom-3 left-4 right-4 text-[12px] text-muted max-[900px]:hidden">
            Drag to rotate · Scroll to zoom · Double-click to reset · Click land to highlight
          </p>
        </div>
        <aside data-reveal="side" className="flex min-h-0 flex-col max-[900px]:min-h-max border-l border-line bg-panel max-[900px]:border-l-0 max-[900px]:border-t">
          <div className="scroll-thin relative min-h-0 flex-1 overflow-y-auto pb-2 max-[900px]:flex-none max-[900px]:overflow-visible">
            <Panel />
          </div>
          <div data-reveal="footer" className="flex-none border-t border-line bg-panel px-4 py-3 max-[900px]:sticky max-[900px]:bottom-0">
            <ExportSection />
          </div>
        </aside>
      </main>
    </IntroRoot>
    <IntroOverlay />
    </>
  );
}
