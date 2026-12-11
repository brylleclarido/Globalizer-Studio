import type { GlobeConfig } from "./config";
import type { GeoData } from "./geo";
import { fromPreset, toPreset } from "./preset";

/*
 * Share links. The look travels in the URL hash as the preset JSON (same shape as the preset
 * download), compressed and base64url-encoded:
 *
 *   /embed#c=<preset>&drag=1&zoom=0&labels=1&pick=1&credit=1&bg=none
 *
 * Everything after # stays in the browser, so links need no server storage. fromPreset already
 * clamps every value and falls back to defaults, which is the validation layer.
 */

/** Interaction switches for an embed. Kept separate from the look so the panel can flip them. */
export interface EmbedOptions {
  drag: boolean; // drag to rotate
  zoom: boolean; // scroll / pinch to zoom; off by default so the host page scrolls
  labels: boolean; // hover tooltip with the country or city name
  pick: boolean; // click a country to highlight it
  bg: "none" | "studio"; // transparent, or the studio's dark background
  credit: boolean; // small "Made with Globalizer" link with the logo
}

export const DEFAULT_EMBED: EmbedOptions = { drag: true, zoom: false, labels: true, pick: true, bg: "none", credit: true };

/** Upper bounds, so a crafted link can't make the page unpack something huge. */
const MAX_PACKED = 6000; // characters of base64url
const MAX_JSON = 8192; // bytes once unpacked

function toB64url(bytes: Uint8Array) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function readAll(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      await reader.cancel();
      throw new Error("Share link is too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** The current look as a compact, URL-safe string. */
export async function packConfig(cfg: GlobeConfig, geo: GeoData | null): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toPreset(cfg, geo)));
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return toB64url(await readAll(stream, Infinity));
}

/** Reads a packed look back. Anything malformed throws; the caller falls back to the default globe. */
export async function unpackConfig(packed: string, geo: GeoData | null): Promise<GlobeConfig> {
  if (!packed || packed.length > MAX_PACKED || !/^[A-Za-z0-9_-]+$/.test(packed)) throw new Error("Bad share link");
  const stream = new Blob([fromB64url(packed)]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const json = new TextDecoder().decode(await readAll(stream, MAX_JSON));
  return fromPreset(JSON.parse(json), geo);
}

/** The hash part of an embed link: look plus interaction switches (defaults are left out). */
export function embedHash(packed: string, o: EmbedOptions) {
  const q = new URLSearchParams({ c: packed });
  (["drag", "zoom", "labels", "pick", "credit"] as const).forEach((k) => {
    if (o[k] !== DEFAULT_EMBED[k]) q.set(k, o[k] ? "1" : "0");
  });
  if (o.bg !== DEFAULT_EMBED.bg) q.set("bg", o.bg);
  return `#${q.toString()}`;
}

/** Parses an embed hash into the packed look and the switches. */
export function readEmbedHash(hash: string): { packed: string; opts: EmbedOptions } {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const flag = (k: keyof EmbedOptions, d: boolean) => {
    const v = q.get(k);
    return v === "1" ? true : v === "0" ? false : d;
  };
  return {
    packed: q.get("c") ?? "",
    opts: {
      drag: flag("drag", DEFAULT_EMBED.drag),
      zoom: flag("zoom", DEFAULT_EMBED.zoom),
      labels: flag("labels", DEFAULT_EMBED.labels),
      pick: flag("pick", DEFAULT_EMBED.pick),
      credit: flag("credit", DEFAULT_EMBED.credit),
      bg: q.get("bg") === "studio" ? "studio" : "none",
    },
  };
}
