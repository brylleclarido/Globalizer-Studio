import * as THREE from "three";
import { getRes0Cells, cellToChildren, cellToBoundary, cellToLatLng } from "h3-js";
import { ARCS, CITIES, CONT_CENTER, CORE_CITIES, fixedRoutes, fullPal, randomRoute, routeCities, type GlobeConfig, type FullPalette } from "../config";
import { idAt, SelectionPainter, vec3, type GeoData } from "../geo";
import * as S from "./shaders";

THREE.ColorManagement.enabled = false; // colors and shaders work in display space, like the prototype

const D = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const L_DAY = new THREE.Vector3(-0.45, 0.5, 0.74).normalize();
const L_NIGHT = new THREE.Vector3(0.92, 0.3, 0.1).normalize();
const BASE_SCALE = 0.36;
const START_YAW = -30;
export const clampZoom = (z: number) => Math.max(0.55, Math.min(2.4, z));

export interface HoverInfo {
  name: string;
  x: number;
  y: number;
}

export interface EngineEvents {
  onHover?: (h: HoverInfo | null) => void;
  onPick?: (countryId: number) => void;
}

const MODE: Record<GlobeConfig["style"], number> = {
  dots: 0, halftone: 0, wire: 0, hex: 0, shaded: 1, night: 2, holo: 3, photo: 4,
};

function qAxis(axis: THREE.Vector3, a: number) {
  return new THREE.Quaternion().setFromAxisAngle(axis, a);
}
export function orientFor(lat: number, lon: number) {
  return qAxis(X, lat * D).multiply(qAxis(Y, -lon * D));
}
const col = (h: string) => new THREE.Color(h);

export class GlobeEngine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  root = new THREE.Group();
  geo: GeoData;
  cfg: GlobeConfig;
  pal: FullPalette;
  events: EngineEvents = {};
  /** Embeds can turn these off: no drag-rotate, or no wheel/pinch zoom (so the host page scrolls). */
  allowDrag = true;
  allowZoom = true;

  // view state
  W = 1; H = 1; Rpx = 1; zoom = 1; zoomT = 1;
  vx = 0; vy = 0;
  fly: THREE.Quaternion | null = null;
  drag: { x: number; y: number; x0: number; y0: number } | null = null;
  time = 0;
  hoverId = 0;
  hoverMarker = -1;
  /** country under the pointer (1-based, 0 = none), even when hover highlighting is off */
  hoverCountry = 0;
  private pointers = new Map<number, [number, number]>();
  private pinch = 0;
  /** eased zoom tween for the page-load intro; any user zoom cancels it */
  private zoomTween: { from: number; to: number; t0: number; ms: number } | null = null;
  private raf = 0;
  private last = performance.now();
  private reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  private ro: ResizeObserver;
  private selKey = "";

  // textures
  landTex: THREE.DataTexture;
  selTex: THREE.DataTexture;
  selArr = new Uint8Array(256);
  selMaskTex: THREE.CanvasTexture;
  painter: SelectionPainter;
  photoTex: THREE.Texture | null = null;

  // layers
  surfaceU: Record<string, THREE.IUniform>;
  surface: THREE.Mesh;
  surfaceBack: THREE.Mesh;
  atmo: THREE.Mesh;
  atmoU: Record<string, THREE.IUniform>;
  dots: THREE.Mesh;
  dotsU: Record<string, THREE.IUniform>;
  dotsStep = -1;
  dotData: Float32Array = new Float32Array(); // lat, lon, land, id per dot
  wire = new THREE.Group();
  wireU: { grat: Record<string, THREE.IUniform>; coast: Record<string, THREE.IUniform>; border: Record<string, THREE.IUniform> };
  lights: THREE.Points;
  lightsU: Record<string, THREE.IUniform>;
  clouds: THREE.Mesh;
  cloudsU: Record<string, THREE.IUniform>;
  hex: THREE.Mesh | null = null;
  hexU: Record<string, THREE.IUniform>;
  hexCells: { boundary: [number, number][]; center: [number, number]; val: number; id: number }[] = [];
  arcs = new THREE.Group();
  /** current city pair per arc slot; starts as ARCS, changes when routes are randomized */
  arcPairs: [number, number][] = ARCS.map((a) => [a[0], a[1]]);
  private arcPhase: number[] = [];
  private arcMat!: THREE.ShaderMaterial;
  private arcKey = "";
  arcsU: Record<string, THREE.IUniform>;
  markers: THREE.Mesh[] = [];

  constructor(private canvas: HTMLCanvasElement, geo: GeoData, cfg: GlobeConfig) {
    this.geo = geo;
    this.cfg = cfg;
    this.pal = fullPal(cfg.colors);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.camera.position.set(0, 0, 10);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(this.root);

    // land mask
    this.landTex = new THREE.DataTexture(geo.land, geo.landW, geo.landH, THREE.RedFormat, THREE.UnsignedByteType);
    this.landTex.generateMipmaps = true;
    this.landTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.landTex.magFilter = THREE.LinearFilter;
    this.landTex.wrapS = THREE.RepeatWrapping;
    this.landTex.unpackAlignment = 1;
    this.landTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.landTex.needsUpdate = true;

    this.selTex = new THREE.DataTexture(this.selArr, 256, 1, THREE.RedFormat, THREE.UnsignedByteType);
    this.selTex.unpackAlignment = 1;
    this.selTex.needsUpdate = true;

    this.painter = new SelectionPainter(geo);
    this.selMaskTex = new THREE.CanvasTexture(this.painter.canvas);
    this.selMaskTex.flipY = false;
    this.selMaskTex.wrapS = THREE.RepeatWrapping;
    this.selMaskTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.selMaskTex.colorSpace = THREE.NoColorSpace;

    // surface
    const sphere = new THREE.SphereGeometry(1, 160, 120);
    this.surfaceU = {
      uMode: { value: 0 }, uWire: { value: 0 }, uBack: { value: 0 },
      uLand: { value: this.landTex }, uSelMask: { value: this.selMaskTex },
      uPhoto: { value: null }, uHasPhoto: { value: 0 }, uHlActive: { value: 0 },
      cLand: { value: col("#fff") }, cOcean: { value: col("#fff") }, cSea: { value: col("#fff") },
      cAcc: { value: col("#fff") }, cGlow: { value: col("#fff") },
      uOcean: { value: 1 }, uGlow: { value: 0.5 }, uTime: { value: 0 }, uScanPole: { value: 0 },
      uSpacing: { value: 2 }, uDotSize: { value: 0.6 },
      uL: { value: L_DAY }, uLn: { value: L_NIGHT },
    };
    const surfMat = new THREE.ShaderMaterial({
      uniforms: this.surfaceU, vertexShader: S.SURFACE_VERT, fragmentShader: S.SURFACE_FRAG,
      transparent: true, depthWrite: true,
    });
    this.surface = new THREE.Mesh(sphere, surfMat);
    this.surface.renderOrder = 0;
    const backU = { ...this.surfaceU, uBack: { value: 1 } };
    const backMat = new THREE.ShaderMaterial({
      uniforms: backU, vertexShader: S.SURFACE_VERT, fragmentShader: S.SURFACE_FRAG,
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    });
    this.surfaceBack = new THREE.Mesh(sphere, backMat);
    this.surfaceBack.renderOrder = -1;
    this.root.add(this.surfaceBack, this.surface);

    // atmosphere (camera-facing, not rotated)
    this.atmoU = { cGlow: { value: col("#fff") }, uGlow: { value: 0.5 }, uSize: { value: 2 } };
    this.atmo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.atmoU, vertexShader: S.ATMO_VERT, fragmentShader: S.ATMO_FRAG,
        transparent: true, depthWrite: false, depthTest: false,
      }),
    );
    this.atmo.renderOrder = -2;
    this.scene.add(this.atmo);

    // dots
    this.dotsU = {
      uSize: { value: 0.01 }, uHalftone: { value: 0 }, uOceanDots: { value: 0 }, uHlActive: { value: 0 },
      uMinR: { value: 0 }, uSel: { value: this.selTex }, uL: { value: L_DAY },
      cLand: { value: col("#fff") }, cOcean: { value: col("#fff") }, cAcc: { value: col("#fff") },
      uOcean: { value: 1 }, uSquare: { value: 0 },
    };
    this.dots = new THREE.Mesh(
      new THREE.InstancedBufferGeometry(),
      new THREE.ShaderMaterial({
        uniforms: this.dotsU, vertexShader: S.DOTS_VERT, fragmentShader: S.DOTS_FRAG,
        // Billboards are flat camera-facing quads; depth-testing them against the curved
        // sphere clips half of each disc. Back-facing dots are already culled in the shader.
        transparent: true, depthWrite: false, depthTest: false,
      }),
    );
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 1;
    this.root.add(this.dots);

    // wireframe
    this.wireU = { grat: this.lineU(), coast: this.lineU(), border: this.lineU() };
    this.buildWire();
    this.root.add(this.wire);

    // night lights
    this.lightsU = { uPx: { value: 300 }, uScale: { value: 1 }, uLn: { value: L_NIGHT }, uColor: { value: col("#fff") } };
    this.lights = this.buildLights();
    this.root.add(this.lights);

    // clouds (photo-real)
    this.cloudsU = { uL: { value: L_DAY }, uTime: { value: 0 } };
    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.012, 128, 96),
      new THREE.ShaderMaterial({
        uniforms: this.cloudsU, vertexShader: S.SURFACE_VERT, fragmentShader: S.CLOUD_FRAG,
        transparent: true, depthWrite: false,
      }),
    );
    this.clouds.renderOrder = 2;
    this.root.add(this.clouds);

    // hex bins (built lazily)
    this.hexU = {
      uHeight: { value: 0.35 }, uHlActive: { value: 0 }, uSel: { value: this.selTex }, uL: { value: L_DAY },
      cLand: { value: col("#fff") }, cOcean: { value: col("#fff") }, cAcc: { value: col("#fff") },
    };

    // arcs
    this.arcsU = { uColor: { value: col("#fff") }, uTime: { value: 0 }, uIntensity: { value: 1 }, uRand: { value: 0 } };
    this.buildArcs();
    this.root.add(this.arcs);

    // markers
    CITIES.forEach((c, i) => {
      const u = {
        uSize: { value: 0.06 }, uColor: { value: col("#fff") }, uAcc: { value: col("#fff") },
        uTime: { value: 0 }, uSeed: { value: i }, uMain: { value: 0 }, uHover: { value: 0 }, uDim: { value: 1 },
        uIntensity: { value: 1 },
      };
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          uniforms: u, vertexShader: S.MARKER_VERT, fragmentShader: S.MARKER_FRAG,
          transparent: true, depthWrite: false, depthTest: false,
        }),
      );
      m.position.set(...vec3(c[1], c[2], 1.003));
      m.renderOrder = 4;
      m.frustumCulled = false;
      this.markers.push(m);
      this.root.add(m);
    });

    this.root.quaternion.copy(this.homeQuat());
    this.attachInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
    this.setConfig(cfg, true);
    this.raf = requestAnimationFrame(this.loop);
  }

  /* ---------------- builders ---------------- */
  private lineU() {
    return { uColor: { value: col("#fff") }, uAlpha: { value: 1 } };
  }

  private lineMat(u: Record<string, THREE.IUniform>) {
    return new THREE.ShaderMaterial({
      uniforms: u, vertexShader: S.LINE_VERT, fragmentShader: S.LINE_FRAG, transparent: true, depthWrite: false,
    });
  }

  private buildWire() {
    const pts: number[] = [];
    const push = (a: [number, number], b: [number, number], r = 1.001) => {
      pts.push(...vec3(a[1], a[0], r), ...vec3(b[1], b[0], r));
    };
    for (let lat = -75; lat <= 75; lat += 15) for (let lon = -180; lon < 180; lon += 3) push([lon, lat], [lon + 3, lat]);
    for (let lon = -180; lon < 180; lon += 15) for (let lat = -90; lat < 90; lat += 3) push([lon, lat], [lon, lat + 3]);
    const grat = new THREE.BufferGeometry();
    grat.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const lines = (ml: GeoJSON.MultiLineString) => {
      const p: number[] = [];
      for (const line of ml.coordinates) {
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1] as [number, number], b = line[i] as [number, number];
          // drop artificial antimeridian cuts and the south-pole edge of Antarctica
          if (Math.abs(a[0]) > 179.99 && Math.abs(b[0]) > 179.99) continue;
          if (a[1] < -89.9 && b[1] < -89.9) continue;
          if (a[1] < -84.5 && b[1] < -84.5 && Math.abs(a[1] - b[1]) < 1e-6) continue;
          p.push(...vec3(a[1], a[0], 1.0015), ...vec3(b[1], b[0], 1.0015));
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      return g;
    };
    const gm = new THREE.LineSegments(grat, this.lineMat(this.wireU.grat));
    const bm = new THREE.LineSegments(lines(this.geo.borders), this.lineMat(this.wireU.border));
    const cm = new THREE.LineSegments(lines(this.geo.coastline), this.lineMat(this.wireU.coast));
    [gm, bm, cm].forEach((m, i) => {
      m.renderOrder = 1 + i * 0.1;
      m.frustumCulled = false;
      this.wire.add(m);
    });
  }

  private buildLights() {
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pos: number[] = [];
    const w: number[] = [];
    for (let lat = -60; lat < 72; lat += 0.6)
      for (let lon = -180; lon < 180; lon += 0.6) {
        if (idAt(this.geo, lat, lon) && r() < 0.42) {
          pos.push(...vec3(lat + r() * 0.5, lon + r() * 0.5));
          w.push(r());
        }
      }
    for (const c of CITIES.slice(0, CORE_CITIES))
      for (let i = 0; i < 22; i++) {
        pos.push(...vec3(c[1] + (r() - 0.5) * 2.4, c[2] + (r() - 0.5) * 2.4));
        w.push(1.6);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aW", new THREE.Float32BufferAttribute(w, 1));
    const p = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.lightsU, vertexShader: S.LIGHTS_VERT, fragmentShader: S.LIGHTS_FRAG,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    p.renderOrder = 1;
    p.frustumCulled = false;
    return p;
  }

  private arcGeo(a: [number, number], ai: number) {
    const A = new THREE.Vector3(...vec3(CITIES[a[0]][1], CITIES[a[0]][2]));
    const B = new THREE.Vector3(...vec3(CITIES[a[1]][1], CITIES[a[1]][2]));
    const om = Math.acos(Math.max(-1, Math.min(1, A.dot(B))));
    const so = Math.sin(om) || 1;
    const hgt = 0.08 + om * 0.12;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const s1 = Math.sin((1 - t) * om) / so, s2 = Math.sin(t * om) / so;
      pts.push(A.clone().multiplyScalar(s1).add(B.clone().multiplyScalar(s2)).multiplyScalar(1 + hgt * Math.sin(Math.PI * t)));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.0032, 6, false);
    const n = g.attributes.position.count;
    g.setAttribute("aOff", new THREE.Float32BufferAttribute(new Array(n).fill(ai * 0.137), 1));
    return g;
  }

  private buildArcs() {
    this.arcMat = new THREE.ShaderMaterial({
      uniforms: this.arcsU, vertexShader: S.ARC_VERT, fragmentShader: S.ARC_FRAG, transparent: true, depthWrite: false,
    });
  }

  /** Replaces every arc with the given routes, one mesh per route. */
  private setArcs(pairs: [number, number][]) {
    for (const m of [...this.arcs.children]) {
      (m as THREE.Mesh).geometry.dispose();
      this.arcs.remove(m);
    }
    this.arcPairs = pairs.map((p) => [p[0], p[1]]);
    this.arcPhase = pairs.map(() => 0);
    this.arcPairs.forEach((pair, ai) => {
      const m = new THREE.Mesh(this.arcGeo(pair, ai), this.arcMat);
      m.renderOrder = 3;
      this.arcs.add(m);
    });
  }

  /** Keeps arcs in step with the marker and arc counts and the random-routes switch. */
  private syncArcs(cfg: GlobeConfig) {
    const key = `${cfg.markerCount}|${cfg.arcCount}|${cfg.main}|${cfg.randomRoutes}`;
    if (key === this.arcKey) return;
    this.arcKey = key;
    if (!cfg.randomRoutes) return this.setArcs(fixedRoutes(cfg));
    // Random: keep routes that still connect shown cities, then top up or trim to the count.
    const ids = routeCities(cfg);
    const shown = new Set(ids);
    const keep = this.arcPairs.filter(([a, b]) => shown.has(a) && shown.has(b)).slice(0, cfg.arcCount);
    while (keep.length < cfg.arcCount) {
      const r = randomRoute(ids, keep, [-1, -1]);
      if (r[0] < 0) break;
      keep.push(r);
    }
    this.setArcs(keep);
  }

  /** With random routes on, swap an arc's endpoints each time its glow finishes a pass. */
  private updateRoutes(t: number) {
    const rand = this.cfg.randomRoutes;
    const ids = rand ? routeCities(this.cfg) : [];
    this.arcs.children.forEach((m, ai) => {
      const phase = (((t * 0.22 + ai * 0.137) % 1.6) + 1.6) % 1.6;
      const wrapped = phase < this.arcPhase[ai];
      this.arcPhase[ai] = phase;
      if (!rand || !wrapped) return;
      const pair = randomRoute(ids, this.arcPairs, this.arcPairs[ai]);
      this.arcPairs[ai] = pair;
      const mesh = m as THREE.Mesh;
      mesh.geometry.dispose();
      mesh.geometry = this.arcGeo(pair, ai);
    });
  }

  private buildDots(step: number) {
    const base = new THREE.PlaneGeometry(2, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.attributes.position);
    const pos: number[] = [], land: number[] = [], ids: number[] = [], meta: number[] = [];
    for (let lat = -88 + step / 2; lat < 88; lat += step) {
      const n = Math.max(1, Math.round((360 * Math.cos(lat * D)) / step));
      for (let j = 0; j < n; j++) {
        const lon = -180 + ((j + 0.5) * 360) / n;
        const id = idAt(this.geo, lat, lon);
        pos.push(...vec3(lat, lon));
        land.push(id ? 1 : 0);
        ids.push(id);
        meta.push(lat, lon, id ? 1 : 0, id);
      }
    }
    g.setAttribute("aPos", new THREE.InstancedBufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("aLand", new THREE.InstancedBufferAttribute(new Float32Array(land), 1));
    g.setAttribute("aId", new THREE.InstancedBufferAttribute(new Float32Array(ids), 1));
    g.instanceCount = land.length;
    this.dots.geometry.dispose();
    this.dots.geometry = g;
    this.dotsStep = step;
    this.dotData = new Float32Array(meta);
  }

  private buildHex() {
    const cells: string[] = [];
    for (const c0 of getRes0Cells()) cells.push(...cellToChildren(c0, 3));
    // deterministic fake data: city hotspots + noise
    const hot = CITIES.slice(0, CORE_CITIES).map((c) => new THREE.Vector3(...vec3(c[1], c[2])));
    const geoPos: number[] = [], nrm: number[] = [], top: number[] = [], val: number[] = [], idA: number[] = [];
    const index: number[] = [];
    let vi = 0;
    this.hexCells = [];
    for (const h of cells) {
      const [clat, clng] = cellToLatLng(h);
      const bnd = cellToBoundary(h);
      let id = idAt(this.geo, clat, clng);
      if (!id) {
        for (const [la, ln] of bnd) { id = idAt(this.geo, la, ln); if (id) break; }
      }
      if (!id) continue;
      const C = new THREE.Vector3(...vec3(clat, clng));
      let v = 0;
      for (const p of hot) v += Math.exp(-(C.distanceToSquared(p)) / 0.012);
      const hs = Math.sin(clat * 12.9898 + clng * 78.233) * 43758.5453;
      v = Math.min(1, v * 0.9 + (hs - Math.floor(hs)) * 0.18);
      this.hexCells.push({ boundary: bnd.map(([la, ln]) => [la, ln]), center: [clat, clng], val: v, id });
      const ring = bnd.map(([la, ln]) => {
        const b = new THREE.Vector3(...vec3(la, ln));
        return C.clone().add(b.sub(C).multiplyScalar(0.86)).normalize();
      });
      // top cap: centre + ring
      const cIdx = vi;
      geoPos.push(C.x, C.y, C.z); nrm.push(C.x, C.y, C.z); top.push(1); val.push(v); idA.push(id); vi++;
      for (const r of ring) { geoPos.push(r.x, r.y, r.z); nrm.push(C.x, C.y, C.z); top.push(1); val.push(v); idA.push(id); vi++; }
      const n = ring.length;
      for (let k = 0; k < n; k++) index.push(cIdx, cIdx + 1 + k, cIdx + 1 + ((k + 1) % n));
      // sides
      for (let k = 0; k < n; k++) {
        const a = ring[k], b = ring[(k + 1) % n];
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const sn = mid.clone().sub(C).normalize();
        const s0 = vi;
        for (const [p, t] of [[a, 1], [b, 1], [a, 0], [b, 0]] as [THREE.Vector3, number][]) {
          geoPos.push(p.x, p.y, p.z); nrm.push(sn.x, sn.y, sn.z); top.push(t); val.push(v); idA.push(id); vi++;
        }
        index.push(s0, s0 + 2, s0 + 1, s0 + 1, s0 + 2, s0 + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(geoPos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute("aTop", new THREE.Float32BufferAttribute(top, 1));
    g.setAttribute("aVal", new THREE.Float32BufferAttribute(val, 1));
    g.setAttribute("aId", new THREE.Float32BufferAttribute(idA, 1));
    g.setIndex(index);
    this.hex = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.hexU, vertexShader: S.HEX_VERT, fragmentShader: S.HEX_FRAG,
        transparent: true, depthWrite: true, side: THREE.DoubleSide,
      }),
    );
    this.hex.renderOrder = 1;
    this.hex.frustumCulled = false;
    this.root.add(this.hex);
  }

  /* ---------------- config ---------------- */
  homeQuat() {
    return orientFor(0, START_YAW).premultiply(qAxis(X, this.cfg.tilt * D));
  }

  setConfig(cfg: GlobeConfig, first = false) {
    const prev = this.cfg;
    this.cfg = cfg;
    const P = (this.pal = fullPal(cfg.colors));
    const st = cfg.style;
    const mode = MODE[st];

    const su = this.surfaceU;
    su.uMode.value = mode;
    su.uWire.value = st === "wire" ? 1 : 0;
    (su.cLand.value as THREE.Color).set(P.land);
    (su.cOcean.value as THREE.Color).set(P.ocean);
    (su.cSea.value as THREE.Color).set(P.sea);
    (su.cAcc.value as THREE.Color).set(P.accent);
    (su.cGlow.value as THREE.Color).set(P.glow);
    su.uOcean.value = cfg.oceanOp;
    su.uGlow.value = cfg.glow;
    su.uSpacing.value = cfg.spacing;
    su.uDotSize.value = cfg.dotSize;
    su.uScanPole.value = cfg.scanPole ? 1 : 0;
    this.surfaceBack.visible = st === "holo";

    (this.atmoU.cGlow.value as THREE.Color).set(P.glow);
    this.atmoU.uGlow.value = cfg.glow;
    this.atmoU.uSize.value = 1.25 + cfg.glow * 0.45 + 0.02;
    this.atmo.visible = cfg.glow > 0;

    const dotsOn = st === "dots" || st === "halftone";
    this.dots.visible = dotsOn;
    if (dotsOn && this.dotsStep !== cfg.spacing) this.buildDots(cfg.spacing);
    const du = this.dotsU;
    du.uSize.value = cfg.spacing * D * cfg.dotSize * 0.55;
    du.uHalftone.value = st === "halftone" ? 1 : 0;
    du.uOceanDots.value = cfg.oceanDots ? 1 : 0;
    du.uSquare.value = cfg.dotShape === "square" ? 1 : 0;
    du.uOcean.value = cfg.oceanOp;
    (du.cLand.value as THREE.Color).set(P.land);
    (du.cOcean.value as THREE.Color).set(P.ocean);
    (du.cAcc.value as THREE.Color).set(P.accent);

    this.wire.visible = st === "wire";
    (this.wireU.grat.uColor.value as THREE.Color).set(P.lines);
    this.wireU.grat.uAlpha.value = 0.9 * Math.max(0.2, cfg.oceanOp);
    (this.wireU.border.uColor.value as THREE.Color).set(P.lines);
    this.wireU.border.uAlpha.value = 0.55;
    (this.wireU.coast.uColor.value as THREE.Color).set(P.land);

    this.lights.visible = st === "night";
    (this.lightsU.uColor.value as THREE.Color).set(P.accent);
    this.lightsU.uScale.value = cfg.dotSize + 0.4;

    this.clouds.visible = st === "photo";

    if (st === "hex" && !this.hex) this.buildHex();
    if (this.hex) this.hex.visible = st === "hex";
    this.hexU.uHeight.value = cfg.hexHeight;
    (this.hexU.cLand.value as THREE.Color).set(P.land);
    (this.hexU.cOcean.value as THREE.Color).set(P.ocean);
    (this.hexU.cAcc.value as THREE.Color).set(P.accent);

    this.arcs.visible = cfg.arcs;
    (this.arcsU.uColor.value as THREE.Color).set(P.arc);
    this.arcsU.uIntensity.value = cfg.arcIntensity;
    this.arcsU.uRand.value = cfg.randomRoutes ? 1 : 0;
    this.syncArcs(cfg);

    const shown = new Set(routeCities(cfg));
    this.markers.forEach((m, i) => {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      const isMain = i === cfg.main;
      m.visible = isMain || (cfg.markers && shown.has(i));
      u.uMain.value = isMain ? 1 : 0;
      u.uSize.value = isMain ? 0.17 : 0.07;
      u.uDim.value = cfg.main >= 0 ? 0.85 : 1;
      u.uIntensity.value = cfg.markerIntensity;
      (u.uColor.value as THREE.Color).set(P.marker);
      (u.uAcc.value as THREE.Color).set(P.accent);
    });

    if (!first && prev.tilt !== cfg.tilt) {
      this.root.quaternion.copy(this.homeQuat());
      this.vx = this.vy = 0;
    }
    this.updateSelection();
  }

  setPhoto(tex: THREE.Texture | null) {
    this.photoTex?.dispose();
    this.photoTex = tex;
    this.surfaceU.uPhoto.value = tex;
    this.surfaceU.uHasPhoto.value = tex ? 1 : 0;
  }

  /** highlight actually shown: hover wins over the picked region */
  effectiveHl() {
    const c = this.cfg;
    if (c.hoverHl && this.hoverId) return { mode: "country" as const, id: this.hoverId };
    return c.hl;
  }
  hlActive() {
    const h = this.effectiveHl();
    return h.mode !== "off" && !!h.id;
  }
  isSel = (ci: number) => {
    const h = this.effectiveHl();
    if (!ci || h.mode === "off" || !h.id) return false;
    return h.mode === "country" ? ci === h.id : this.geo.countries[ci - 1]?.continent === h.id;
  };

  private updateSelection() {
    const h = this.effectiveHl();
    const key = `${h.mode}:${h.id}`;
    const act = this.hlActive();
    this.surfaceU.uHlActive.value = act ? 1 : 0;
    this.dotsU.uHlActive.value = act ? 1 : 0;
    this.hexU.uHlActive.value = act ? 1 : 0;
    if (key === this.selKey) return;
    this.selKey = key;
    for (let i = 0; i < 256; i++) this.selArr[i] = act && this.isSel(i) ? 255 : 0;
    this.selTex.needsUpdate = true;
    if (act) {
      this.painter.paint(this.isSel);
      this.selMaskTex.needsUpdate = true;
    }
  }

  flyToSelection() {
    const h = this.cfg.hl;
    if (h.mode === "country" && h.id) {
      const c = this.geo.countries[h.id - 1];
      if (c) this.flyTo(c.lat, c.lng);
    } else if (h.mode === "continent" && h.id) {
      const c = CONT_CENTER[h.id];
      if (c) this.flyTo(c[0], c[1]);
    }
  }
  flyTo(lat: number, lon: number) {
    this.fly = orientFor(lat, lon);
    this.vx = this.vy = 0;
  }
  reset() {
    this.zoomT = 1;
    this.vx = this.vy = 0;
    this.fly = null;
    this.root.quaternion.copy(this.homeQuat());
  }
  zoomBy(f: number) {
    this.zoomT = clampZoom(this.zoomT * f);
  }
  /** Jump straight to a zoom level, outside the usual clamp (the intro starts zoomed in). */
  setZoomNow(z: number) {
    this.zoomTween = null;
    this.zoom = this.zoomT = z;
    this.updateCamera();
  }
  /** Ease from the current zoom to `to` over `ms` (ease-out quint), for the intro. */
  easeZoomTo(to: number, ms: number) {
    if (this.reduce) return this.setZoomNow(to);
    this.zoomTween = { from: this.zoom, to, t0: performance.now(), ms };
    this.zoomT = to;
  }

  /* ---------------- frame ---------------- */
  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.W = Math.max(1, r.width);
    this.H = Math.max(1, r.height);
    this.renderer.setSize(this.W, this.H, false);
    this.updateCamera();
  }
  private updateCamera() {
    this.Rpx = Math.min(this.W, this.H) * BASE_SCALE * this.zoom;
    const hw = this.W / 2 / this.Rpx, hh = this.H / 2 / this.Rpx;
    this.camera.left = -hw; this.camera.right = hw; this.camera.top = hh; this.camera.bottom = -hh;
    this.camera.updateProjectionMatrix();
    const dpr = this.renderer.getPixelRatio();
    this.dotsU.uMinR.value = 0.25 / (this.Rpx * dpr);
    this.lightsU.uPx.value = this.Rpx * dpr;
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  };

  private step(dt: number) {
    if (!this.reduce) this.time += dt;
    const z0 = this.zoom;
    const tw = this.zoomTween;
    if (tw && this.zoomT !== tw.to) this.zoomTween = null; // the user zoomed: hand control back
    if (this.zoomTween && tw) {
      const k = Math.min(1, (performance.now() - tw.t0) / tw.ms);
      this.zoom = tw.from + (tw.to - tw.from) * (1 - Math.pow(1 - k, 5));
      if (k >= 1) this.zoomTween = null;
    } else {
      this.zoom += (this.zoomT - this.zoom) * Math.min(1, dt * 12);
    }
    if (Math.abs(this.zoom - z0) > 1e-5) this.updateCamera();
    const q = this.root.quaternion;
    if (!this.drag) {
      const k = Math.pow(0.94, dt * 60);
      this.vx *= k; this.vy *= k;
      if (Math.abs(this.vx) + Math.abs(this.vy) > 1e-5) this.rotateView(this.vx * dt * 60, this.vy * dt * 60);
      if (this.fly) {
        q.slerp(this.fly, Math.min(1, dt * 5));
        if (q.angleTo(this.fly) < 1e-3) { q.copy(this.fly); this.fly = null; }
      } else if (!this.reduce && this.cfg.speed > 0 && !this.hlActive()) {
        q.multiply(qAxis(Y, this.cfg.speed * dt * 24 * D));
      }
    }
    q.normalize();
    const t = this.time;
    this.surfaceU.uTime.value = t;
    this.arcsU.uTime.value = t;
    this.updateRoutes(t);
    this.cloudsU.uTime.value = t;
    this.markers.forEach((m, i) => {
      const u = (m.material as THREE.ShaderMaterial).uniforms;
      u.uTime.value = t;
      u.uHover.value = this.hoverMarker === i ? 1 : 0;
    });
    this.updateSelection();
  }

  rotateView(ax: number, ay: number) {
    const r = qAxis(Y, ax).multiply(qAxis(X, ay));
    this.root.quaternion.premultiply(r);
  }

  /* ---------------- picking ---------------- */
  latLonAt(mx: number, my: number): [number, number] | null {
    const x = (mx - this.W / 2) / this.Rpx, y = (this.H / 2 - my) / this.Rpx;
    const rr = x * x + y * y;
    if (rr > 1) return null;
    const v = new THREE.Vector3(x, y, Math.sqrt(1 - rr)).applyQuaternion(this.root.quaternion.clone().invert());
    return [Math.asin(Math.max(-1, Math.min(1, v.y))) / D, Math.atan2(v.x, v.z) / D];
  }
  countryAt(mx: number, my: number) {
    const ll = this.latLonAt(mx, my);
    return ll ? idAt(this.geo, ll[0], ll[1]) : 0;
  }
  project(lat: number, lon: number, r = 1): [number, number, number] {
    const v = new THREE.Vector3(...vec3(lat, lon, r)).applyQuaternion(this.root.quaternion);
    return [this.W / 2 + v.x * this.Rpx, this.H / 2 - v.y * this.Rpx, v.z];
  }
  private markerAt(mx: number, my: number) {
    let best = -1, bd = (this.Rpx * 0.05) ** 2;
    CITIES.forEach((c, i) => {
      if (!this.markers[i].visible) return;
      const p = this.project(c[1], c[2]);
      if (p[2] <= 0.05) return;
      const d = (p[0] - mx) ** 2 + (p[1] - my) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  private attachInput() {
    const cv = this.canvas;
    const local = (e: PointerEvent | MouseEvent) => {
      const r = cv.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    cv.addEventListener("pointerdown", (e) => {
      cv.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.pointers.size === 1) {
        this.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
        this.vx = this.vy = 0;
        this.fly = null;
      } else {
        const [a, b] = [...this.pointers.values()];
        this.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.drag = null;
      }
    });
    cv.addEventListener("pointermove", (e) => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (this.pinch && this.allowZoom) this.zoomT = this.zoom = clampZoom((this.zoom * d) / this.pinch);
        this.updateCamera();
        this.pinch = d;
        return;
      }
      if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
        if (Math.hypot(e.clientX - this.drag.x0, e.clientY - this.drag.y0) < 4) return;
        this.drag.x = e.clientX; this.drag.y = e.clientY;
        if (this.allowDrag) {
          const k = 1 / this.Rpx;
          this.rotateView(dx * k, dy * k);
          this.vx = dx * k * 0.5; this.vy = dy * k * 0.5;
        }
        this.setHover(0, -1, null);
        return;
      }
      const [mx, my] = local(e);
      const mk = this.markerAt(mx, my);
      if (mk >= 0) {
        cv.style.cursor = "";
        const p = this.project(CITIES[mk][1], CITIES[mk][2]);
        this.setHover(0, mk, { name: CITIES[mk][0], x: p[0], y: p[1] });
        return;
      }
      const ci = this.countryAt(mx, my);
      const c = this.cfg;
      if (c.hoverHl || c.hl.mode !== "off") {
        cv.style.cursor = ci && c.hl.mode !== "off" ? "pointer" : "";
        const name = !ci
          ? null
          : c.hl.mode === "continent" && !c.hoverHl
            ? this.geo.continents[this.geo.countries[ci - 1].continent]
            : this.geo.countries[ci - 1].name;
        this.hoverCountry = name ? ci : 0;
        this.setHover(c.hoverHl ? ci : 0, -1, name ? { name, x: mx, y: my } : null);
        return;
      }
      cv.style.cursor = "";
      this.setHover(0, -1, null);
    });
    const end = (e: PointerEvent) => {
      if (
        e.type === "pointerup" && this.pointers.size === 1 && this.drag &&
        Math.hypot(e.clientX - this.drag.x0, e.clientY - this.drag.y0) < 4
      ) {
        const [mx, my] = local(e);
        const ci = this.countryAt(mx, my);
        if (ci) this.events.onPick?.(ci);
      }
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = 0;
      if (this.pointers.size === 0) this.drag = null;
      else {
        const p = [...this.pointers.values()][0];
        this.drag = { x: p[0], y: p[1], x0: p[0], y0: p[1] };
      }
    };
    cv.addEventListener("pointerup", end);
    cv.addEventListener("pointercancel", end);
    cv.addEventListener("pointerleave", () => this.setHover(0, -1, null));
    cv.addEventListener(
      "wheel",
      (e) => {
        if (!this.allowZoom) return; // let the page scroll
        e.preventDefault();
        this.zoomT = clampZoom(this.zoomT * Math.exp(-e.deltaY * 0.0015));
      },
      { passive: false },
    );
    cv.addEventListener("dblclick", () => this.reset());
    cv.addEventListener("keydown", (e) => {
      const a = 0.12;
      const m = ({ ArrowLeft: [-a, 0], ArrowRight: [a, 0], ArrowUp: [0, -a], ArrowDown: [0, a] } as Record<string, number[]>)[e.key];
      if (m) { e.preventDefault(); this.rotateView(m[0], m[1]); }
      else if (e.key === "+" || e.key === "=") this.zoomBy(1.15);
      else if (e.key === "-") this.zoomBy(1 / 1.15);
      else if (e.key === "0") this.reset();
    });
  }

  private setHover(ci: number, mk: number, info: HoverInfo | null) {
    if (!info || mk >= 0) this.hoverCountry = 0;
    this.hoverId = ci;
    this.hoverMarker = mk;
    this.events.onHover?.(info);
  }

  /** Pause or resume the render loop, e.g. while an embed is scrolled out of view. */
  setRunning(on: boolean) {
    if (!on) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.loop);
    }
  }

  /* ---------------- offscreen use (sample cards) ---------------- */
  /** Stop the built-in loop; the caller drives frames with renderAt. */
  stopLoop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  /** Render one frame at a given animation time, spun yawDeg from the home pose. */
  renderAt(time: number, yawDeg: number) {
    this.time = time;
    this.vx = this.vy = 0;
    this.fly = null;
    this.root.quaternion.copy(this.homeQuat()).multiply(qAxis(Y, yawDeg * D));
    this.step(0);
    this.renderer.render(this.scene, this.camera);
  }

  /* ---------------- export ---------------- */
  async snapshot(scale = 2, background?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): Promise<Blob> {
    const prev = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(this.W, this.H, false);
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const out = document.createElement("canvas");
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext("2d")!;
    if (background) background(ctx, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    this.renderer.setPixelRatio(prev);
    this.renderer.setSize(this.W, this.H, false);
    this.updateCamera();
    return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error("PNG export failed"))), "image/png"));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // free the context, or repeated opens of the samples modal pile them up
  }
}
