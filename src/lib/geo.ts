import { geoEquirectangular, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry, MultiLineString } from "geojson";
import { reportIntro, whenVisible, yieldToBrowser } from "./loadProgress";

export interface CountryInfo {
  name: string;
  continent: number;
  lat: number;
  lng: number;
  listed: boolean;
  /** ISO 3166-1 alpha-2 code; null for a few disputed or non-ISO areas */
  iso: string | null;
}

export interface GeoData {
  topo: Topology;
  features: Feature<Geometry>[];
  countries: CountryInfo[]; // index i -> country id i+1
  continents: string[];
  coastline: MultiLineString;
  borders: MultiLineString;
  /** anti-aliased land mask, single channel, LAND_W x LAND_H, row 0 = north */
  land: Uint8Array;
  landW: number;
  landH: number;
  /** hard-edged country id raster (0 = sea, i+1 = country i), ID_W x ID_H */
  ids: Uint8Array;
  idW: number;
  idH: number;
}

export const LAND_W = 4096;
export const LAND_H = 2048;
export const ID_W = 2048;
export const ID_H = 1024;
export const SEL_W = 2048;
export const SEL_H = 1024;

let cache: Promise<GeoData> | null = null;
let dataBase = "";

/**
 * Where the map files live. Empty (the default) means this site's own /data folder; an embed
 * running on another site can point it at the Globalizer domain, which serves /data with CORS.
 * Call before the first loadGeo().
 */
export function setDataBase(base: string) {
  dataBase = base.replace(/\/+$/, "");
}

export function loadGeo(): Promise<GeoData> {
  if (!cache) cache = build();
  return cache;
}

function projection(w: number, h: number) {
  return geoEquirectangular()
    .scale(w / (2 * Math.PI))
    .translate([w / 2, h / 2])
    .precision(0.1);
}

/** Fetch JSON and report how much of it has arrived (bytes read / Content-Length). */
async function fetchJson<T>(url: string, onProgress: (f: number) => void): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body || !total) {
    const json = (await res.json()) as T;
    onProgress(1);
    return json;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    // a compressed response reports its compressed length, so stop short of 1 until it's all in
    onProgress(Math.min(0.95, got / total));
  }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const c of chunks) {
    buf.set(c, o);
    o += c.length;
  }
  onProgress(1);
  return JSON.parse(new TextDecoder().decode(buf)) as T;
}

async function build(): Promise<GeoData> {
  // Don't load anything in a background tab: the intro should play when someone is looking.
  await whenVisible();
  let worldF = 0, metaF = 0;
  const data = () => reportIntro("data", worldF * 0.94 + metaF * 0.06);
  const [topo, meta] = await Promise.all([
    fetchJson<Topology>(`${dataBase}/data/world.json`, (f) => ((worldF = f), data())),
    fetchJson<{ continents: string[]; countries: CountryInfo[] }>(`${dataBase}/data/countries.json`, (f) => ((metaF = f), data())),
  ]);
  await yieldToBrowser();
  const obj = topo.objects.countries as GeometryCollection;
  const fc = feature(topo, obj) as unknown as FeatureCollection<Geometry>;
  const features = fc.features;
  const coastline = mesh(topo, obj, (a, b) => a === b) as MultiLineString;
  const borders = mesh(topo, obj, (a, b) => a !== b) as MultiLineString;
  reportIntro("map", 0.15);
  await yieldToBrowser();

  // Anti-aliased land mask on a 2D canvas.
  const land = rasterMask(features, LAND_W, LAND_H);
  reportIntro("map", 0.6);
  await yieldToBrowser();
  // Hard id raster via scanline fill (no blending between neighbours).
  const ids = rasterIds(features, ID_W, ID_H);
  reportIntro("map", 1);

  return {
    topo,
    features,
    countries: meta.countries,
    continents: meta.continents,
    coastline,
    borders,
    land,
    landW: LAND_W,
    landH: LAND_H,
    ids,
    idW: ID_W,
    idH: ID_H,
  };
}

function rasterMask(features: Feature<Geometry>[], w: number, h: number): Uint8Array {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fff";
  const path = geoPath(projection(w, h), ctx);
  ctx.beginPath();
  for (const f of features) path(f as GeoPermissibleObjects);
  ctx.fill();
  const data = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = data[j];
  cv.width = cv.height = 1; // free memory
  return out;
}

/** Captures d3 path output as polygon rings in pixel space. */
class RingRecorder {
  rings: number[][] = [];
  cur: number[] | null = null;
  moveTo(x: number, y: number) {
    this.cur = [x, y];
    this.rings.push(this.cur);
  }
  lineTo(x: number, y: number) {
    this.cur?.push(x, y);
  }
  closePath() {
    this.cur = null;
  }
  arc() {}
  rect() {}
}

function rasterIds(features: Feature<Geometry>[], w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const proj = projection(w, h);
  features.forEach((f, fi) => {
    const rec = new RingRecorder();
    geoPath(proj, rec as unknown as CanvasRenderingContext2D)(f as GeoPermissibleObjects);
    // edges
    const ex0: number[] = [], ey0: number[] = [], ex1: number[] = [], ey1: number[] = [];
    let minY = Infinity, maxY = -Infinity;
    for (const r of rec.rings) {
      const n = r.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const x0 = r[i * 2], y0 = r[i * 2 + 1], x1 = r[j * 2], y1 = r[j * 2 + 1];
        if (y0 === y1) continue;
        ex0.push(x0); ey0.push(y0); ex1.push(x1); ey1.push(y1);
        minY = Math.min(minY, y0, y1);
        maxY = Math.max(maxY, y0, y1);
      }
    }
    if (!ex0.length) return;
    const id = fi + 1;
    const ys = Math.max(0, Math.floor(minY)), ye = Math.min(h - 1, Math.ceil(maxY));
    const xs: number[] = [];
    for (let y = ys; y <= ye; y++) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let e = 0; e < ex0.length; e++) {
        const a = ey0[e], b = ey1[e];
        if ((sy >= a && sy < b) || (sy >= b && sy < a)) {
          xs.push(ex0[e] + ((sy - a) / (b - a)) * (ex1[e] - ex0[e]));
        }
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      const row = y * w;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.max(0, Math.ceil(xs[k] - 0.5));
        const x1 = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5));
        for (let x = x0; x <= x1; x++) out[row + x] = id;
      }
    }
  });
  return out;
}

export function idAt(g: GeoData, lat: number, lon: number): number {
  const x = Math.min(g.idW - 1, Math.max(0, Math.floor(((((lon + 180) % 360) + 360) % 360) / 360 * g.idW)));
  const y = Math.min(g.idH - 1, Math.max(0, Math.floor(((90 - lat) / 180) * g.idH)));
  return g.ids[y * g.idW + x];
}

/** Selection mask renderer: anti-aliased fill of the chosen countries. */
export class SelectionPainter {
  canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private path: ReturnType<typeof geoPath>;
  constructor(private g: GeoData) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = SEL_W;
    this.canvas.height = SEL_H;
    this.ctx = this.canvas.getContext("2d")!;
    this.path = geoPath(projection(SEL_W, SEL_H), this.ctx);
  }
  paint(selected: (id: number) => boolean) {
    const { ctx } = this;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SEL_W, SEL_H);
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    this.g.features.forEach((f, i) => {
      if (selected(i + 1)) this.path(f as GeoPermissibleObjects);
    });
    ctx.fill();
  }
}

export function vec3(lat: number, lon: number, r = 1): [number, number, number] {
  const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180;
  return [r * Math.cos(a) * Math.sin(b), r * Math.sin(a), r * Math.cos(a) * Math.cos(b)];
}
