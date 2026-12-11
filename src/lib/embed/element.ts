import { mountGlobe, NoWebGLError, type GlobeController } from "./controller";
import type { EmbedOptions } from "../share";
import { SITE, defaultDataBase } from "./dataBase";
import { markSvg } from "./logo";

let markSeq = 0;

/*
 * <globalizer-globe config="..."></globalizer-globe>
 *
 * Attributes: config (packed look or a whole embed link), drag, zoom, labels, pick, credit ("false" turns
 * one off; zoom is off unless present), data-base (where the map files live).
 * Events (CustomEvent, detail as below): ready, countryhover {country}, markerhover {marker},
 * countryclick {country}.
 * Methods: flyTo(lat, lng), highlight(nameOrIso), setConfig(partialPreset), getConfig(),
 * reset(), pause(), play().
 * Style hooks: ::part(tooltip), ::part(credit), and --globalizer-tooltip-bg / -fg.
 */

const STYLE = `
:host { display: block; position: relative; width: 100%; aspect-ratio: 1 / 1; contain: content; }
canvas { display: block; width: 100%; height: 100%; touch-action: none; cursor: grab; outline: none; }
canvas:active { cursor: grabbing; }
:host([drag="false"]) canvas { touch-action: pan-y; cursor: default; }
[part=tooltip] {
  position: absolute; pointer-events: none; transform: translate(-50%, -140%); white-space: nowrap;
  padding: 4px 8px; border-radius: 6px; font: 500 12px/1.3 system-ui, sans-serif;
  background: var(--globalizer-tooltip-bg, #ededee); color: var(--globalizer-tooltip-fg, #0e0f11);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
}
[part=tooltip][hidden], [part=message][hidden] { display: none; }
[part=message] {
  position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; text-align: center;
  font: 13px/1.4 system-ui, sans-serif; color: #9b9da4; pointer-events: none;
}
[part=credit] {
  position: absolute; right: 8px; bottom: 6px; display: flex; align-items: center; gap: 4px;
  font: 500 10px system-ui, sans-serif; color: #9b9da4;
  opacity: 0.6; text-decoration: none; transition: opacity 0.15s;
}
[part=credit]:hover { opacity: 1; }
:host([credit="false"]) [part=credit] { display: none; }
`;

// read while the script is still executing; document.currentScript is null afterwards
const SCRIPT_BASE = typeof document !== "undefined" ? defaultDataBase() : SITE;

export class GlobalizerGlobe extends HTMLElement {
  static observedAttributes = ["drag", "zoom", "labels", "pick"];

  private ctl: GlobeController | null = null;
  private canvas: HTMLCanvasElement;
  private tip: HTMLDivElement;
  private msg: HTMLDivElement;
  private alive = false;
  private abort: AbortController | null = null;
  private queue: ((c: GlobeController) => void)[] = [];

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${STYLE}</style><canvas tabindex="0" aria-label="Interactive globe"></canvas><div part="tooltip" hidden></div><div part="message" hidden></div><a part="credit" href="${SITE}" target="_blank" rel="noopener">${markSvg(`globalizer-mark-${++markSeq}`)}Made with Globalizer</a>`;
    this.canvas = root.querySelector("canvas")!;
    this.tip = root.querySelector("[part=tooltip]")!;
    this.msg = root.querySelector("[part=message]")!;
  }

  private options(): Partial<EmbedOptions> {
    const on = (k: string, d: boolean) => {
      const v = this.getAttribute(k);
      return v === null ? d : v !== "false";
    };
    return { drag: on("drag", true), zoom: on("zoom", false), labels: on("labels", true), pick: on("pick", true) };
  }

  private emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
  }

  connectedCallback() {
    if (this.alive) return;
    this.alive = true;
    const dataBase = this.getAttribute("data-base") ?? SCRIPT_BASE;
    this.abort = new AbortController();
    mountGlobe(this.canvas, {
      config: this.getAttribute("config"),
      options: this.options(),
      dataBase,
      signal: this.abort.signal,
      events: {
        tooltip: (t) => {
          this.tip.hidden = !t;
          if (t) {
            this.tip.textContent = t.name;
            this.tip.style.left = `${t.x}px`;
            this.tip.style.top = `${t.y}px`;
          }
        },
        countryHover: (country) => this.emit("countryhover", { country }),
        markerHover: (marker) => this.emit("markerhover", { marker }),
        countryClick: (country) => this.emit("countryclick", { country }),
      },
    })
      .then((c) => {
        if (!this.alive) return c.destroy();
        this.ctl = c;
        this.queue.splice(0).forEach((f) => f(c));
        this.emit("ready");
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        this.msg.hidden = false;
        this.msg.textContent = e instanceof NoWebGLError ? "This browser can't show the 3D globe." : "Couldn't load the globe.";
        if (!(e instanceof NoWebGLError)) console.error(e);
      });
  }

  disconnectedCallback() {
    this.alive = false;
    this.abort?.abort();
    this.ctl?.destroy();
    this.ctl = null;
  }

  attributeChangedCallback() {
    this.ctl?.setOptions(this.options());
  }

  /** Runs now if the globe is ready, otherwise as soon as it is. */
  private when(f: (c: GlobeController) => void) {
    if (this.ctl) f(this.ctl);
    else this.queue.push(f);
  }

  flyTo(lat: number, lng: number) {
    this.when((c) => c.flyTo(lat, lng));
  }
  highlight(country: string | null) {
    this.when((c) => c.highlight(country));
  }
  setConfig(partial: object) {
    this.when((c) => c.setConfig(partial));
  }
  getConfig() {
    return this.ctl?.getConfig() ?? null;
  }
  reset() {
    this.when((c) => c.reset());
  }
  pause() {
    this.when((c) => c.pause());
  }
  play() {
    this.when((c) => c.play());
  }
}

export function defineGlobalizerGlobe(tag = "globalizer-globe") {
  if (typeof customElements !== "undefined" && !customElements.get(tag)) customElements.define(tag, GlobalizerGlobe);
}

declare global {
  interface HTMLElementTagNameMap {
    "globalizer-globe": GlobalizerGlobe;
  }
}
