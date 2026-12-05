import * as THREE from "three";
import { geoGraticule, geoOrthographic, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { ARCS, CITIES, fullPal, mixHex, rgb, routeCities } from "./config";
import { vec3 } from "./geo";
import type { GlobeEngine } from "./engine/GlobeEngine";

const D = Math.PI / 180;
const f2 = (n: number) => Math.round(n * 100) / 100;
const L = new THREE.Vector3(-0.45, 0.5, 0.74).normalize();

/** Finds the d3 rotate([λ, φ, γ]) that matches the engine's current orientation. */
function solveRotation(q: THREE.Quaternion, R: number, cx: number, cy: number) {
  const inv = q.clone().invert();
  const c = new THREE.Vector3(0, 0, 1).applyQuaternion(inv);
  const lat = Math.asin(Math.max(-1, Math.min(1, c.y))) / D;
  const lon = Math.atan2(c.x, c.z) / D;
  const tests = [
    [0.5, 0.2], [-0.3, 0.6], [0.1, -0.7],
  ].map(([x, y]) => {
    const v = new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y)).applyQuaternion(inv);
    const ll: [number, number] = [Math.atan2(v.x, v.z) / D, Math.asin(v.y) / D];
    return { ll, sx: cx + x * R, sy: cy - y * R };
  });
  const err = (g: number) => {
    const p = geoOrthographic().rotate([-lon, -lat, g]).scale(R).translate([cx, cy]);
    let e = 0;
    for (const t of tests) {
      const s = p(t.ll);
      if (!s) return Infinity;
      e += (s[0] - t.sx) ** 2 + (s[1] - t.sy) ** 2;
    }
    return e;
  };
  let best = 0, be = Infinity;
  for (let g = -180; g < 180; g += 1) { const e = err(g); if (e < be) { be = e; best = g; } }
  for (let g = best - 1; g <= best + 1; g += 0.01) { const e = err(g); if (e < be) { be = e; best = g; } }
  return { rotate: [-lon, -lat, best] as [number, number, number] };
}

export function buildSvg(engine: GlobeEngine, opts: { background: boolean }) {
  const { cfg, geo } = engine;
  const P = fullPal(cfg.colors);
  const W = Math.round(engine.W), H = Math.round(engine.H);
  const R = engine.Rpx, cx = W / 2, cy = H / 2;
  const q = engine.root.quaternion.clone();
  const { rotate } = solveRotation(q, R, cx, cy);
  const proj = geoOrthographic().rotate(rotate).scale(R).translate([cx, cy]).clipAngle(90).precision(0.2);
  const path = geoPath(proj).digits(2);
  const view = (lat: number, lon: number, r = 1) => new THREE.Vector3(...vec3(lat, lon, r)).applyQuaternion(q);
  const out: string[] = [];
  const st = cfg.style;
  const act = engine.hlActive();
  const isSel = engine.isSel;

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  const ro = 1.25 + cfg.glow * 0.45;
  // Same curve as the GPU halo: fade in under the limb, cubic falloff to zero.
  const atmoStops = [0.94, 0.97, 1, 1.04, 1.08, 1.13, 1.2, 1.3, 1.45, 1.6, ro]
    .filter((r, i, a) => r <= ro && (i === a.length - 1 || r < ro))
    .map((r) => {
      const f = Math.min(1, Math.max(0, (r - 1) / (ro - 1)));
      const e = Math.min(1, Math.max(0, (r - 0.94) / 0.06));
      const a = 0.3 * cfg.glow * (1 - f) ** 3 * e * e * (3 - 2 * e);
      return `<stop offset="${f2(r / ro)}" stop-color="${P.glow}" stop-opacity="${a.toFixed(3)}"/>`;
    })
    .join("");
  out.push(`<defs>

<radialGradient id="atmo" gradientUnits="userSpaceOnUse" cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R * ro)}">
${atmoStops}</radialGradient>
<radialGradient id="sea" gradientUnits="userSpaceOnUse" cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R)}" fx="${f2(cx - R * 0.35)}" fy="${f2(cy - R * 0.4)}">
<stop offset="0.1" stop-color="${P.sea}" stop-opacity="${cfg.oceanOp}"/><stop offset="1" stop-color="#000000" stop-opacity="${f2(cfg.oceanOp * 0.9)}"/></radialGradient>
<radialGradient id="rim" gradientUnits="userSpaceOnUse" cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R)}">
<stop offset="0.6" stop-color="${P.glow}" stop-opacity="0"/><stop offset="0.8" stop-color="${P.glow}" stop-opacity="${f2(0.25 * (0.24 * cfg.glow + 0.04) * cfg.oceanOp)}"/><stop offset="1" stop-color="${P.glow}" stop-opacity="${f2((0.24 * cfg.glow + 0.04) * cfg.oceanOp)}"/></radialGradient>
</defs>`);
  if (opts.background) out.push(`<rect width="${W}" height="${H}" fill="#0e0f11"/>`);
  if (cfg.glow > 0) out.push(`<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R * ro)}" fill="url(#atmo)"/>`);
  if (cfg.oceanOp > 0.001) {
    out.push(`<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R)}" fill="url(#sea)"/>`);
    out.push(`<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(R)}" fill="url(#rim)"/>`);
  }

  if (st === "dots" || st === "halftone") {
    const halftone = st === "halftone";
    const base = cfg.spacing * D * cfg.dotSize * 0.55;
    const groups: Record<string, string[]> = { ocean: [], land: [], sel: [] };
    const d = engine.dotData;
    for (let i = 0; i < d.length; i += 4) {
      const isL = d[i + 2] > 0.5;
      if (!isL && !cfg.oceanDots && !halftone) continue;
      const v = view(d[i], d[i + 1]);
      if (v.z <= 0.02) continue;
      let r = base * (0.35 + 0.65 * Math.sqrt(v.z));
      if (halftone) {
        const lam = Math.max(0, v.dot(L));
        r = base * 1.25 * (isL ? 0.25 + lam : 0.12 + lam * 0.45);
        if (r * R < 0.25) continue;
      }
      let kind = "land";
      if (!isL) { kind = "ocean"; if (!halftone) r *= 0.55; }
      else if (act && isSel(d[i + 3])) { kind = "sel"; r = halftone ? Math.max(r, base * 0.7) : r * 1.15; }
      const x = cx + v.x * R, y = cy - v.y * R, rp = r * R;
      groups[kind].push(
        cfg.dotShape === "square"
          ? `<rect x="${f2(x - rp)}" y="${f2(y - rp)}" width="${f2(rp * 2)}" height="${f2(rp * 2)}"/>`
          : `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(rp)}"/>`,
      );
    }
    out.push(`<g id="ocean-dots" fill="${P.ocean}" fill-opacity="${f2((act ? 0.45 : 1) * cfg.oceanOp)}">${groups.ocean.join("")}</g>`);
    out.push(`<g id="land-dots" fill="${P.land}" fill-opacity="${act ? 0.28 : 1}">${groups.land.join("")}</g>`);
    out.push(`<g id="highlight-dots" fill="${P.accent}">${groups.sel.join("")}</g>`);
  } else if (st === "wire") {
    const grat = geoGraticule().step([15, 15]).extentMinor([[-180, -89.999], [180, 89.999]])();
    out.push(`<path id="graticule" d="${path(grat as GeoPermissibleObjects)}" fill="none" stroke="${P.lines}" stroke-opacity="${f2(0.9 * Math.max(0.2, cfg.oceanOp))}" stroke-width="0.6"/>`);
    if (act) {
      const sel = geo.features.filter((_, i) => isSel(i + 1));
      out.push(`<path id="highlight" d="${path({ type: "FeatureCollection", features: sel } as GeoPermissibleObjects)}" fill="${P.accent}" fill-opacity="0.45"/>`);
    }
    out.push(`<path id="borders" d="${path(geo.borders)}" fill="none" stroke="${P.lines}" stroke-opacity="0.55" stroke-width="0.6"/>`);
    out.push(`<path id="coastline" d="${path(geo.coastline)}" fill="none" stroke="${P.land}" stroke-width="0.9"/>`);
  } else if (st === "hex") {
    const parts: string[] = [];
    const [r0, g0, b0] = rgb(P.ocean), [r1, g1, b1] = rgb(P.land), [r2, g2, b2] = rgb(P.accent);
    for (const c of engine.hexCells) {
      const v = view(c.center[0], c.center[1]);
      if (v.z <= 0.03) continue;
      const C = new THREE.Vector3(...vec3(c.center[0], c.center[1]));
      const pts = c.boundary.map(([la, ln]) => {
        const b = new THREE.Vector3(...vec3(la, ln));
        const p = C.clone().add(b.sub(C).multiplyScalar(0.86)).normalize().applyQuaternion(q);
        return `${f2(cx + p.x * R)},${f2(cy - p.y * R)}`;
      });
      const t = c.val;
      const mix = t < 0.5
        ? [r0 + (r1 - r0) * t * 2, g0 + (g1 - g0) * t * 2, b0 + (b1 - b0) * t * 2]
        : [r1 + (r2 - r1) * (t - 0.5) * 2, g1 + (g2 - g1) * (t - 0.5) * 2, b1 + (b2 - b1) * (t - 0.5) * 2];
      const s = 0.35 + Math.max(0, v.dot(L)) * 0.75;
      let fill = `rgb(${mix.map((x) => Math.min(255, Math.round(x * s))).join(",")})`;
      let op = 1;
      if (act) {
        if (isSel(c.id)) { fill = P.accent; } else { op = 0.35; fill = `rgb(${mix.map((x) => Math.round(x * s * 0.5)).join(",")})`; }
      }
      parts.push(`<polygon points="${pts.join(" ")}" fill="${fill}"${op < 1 ? ` fill-opacity="${op}"` : ""}/>`);
    }
    out.push(`<g id="hex-bins">${parts.join("")}</g>`);
  } else {
    // shaded, night, hologram and photo-real export as flat land shapes
    const landFill = st === "night" ? mixHex(P.ocean, P.land, 0.22) : st === "holo" ? P.glow : st === "photo" ? "#3f5a2a" : P.land;
    const landOp = st === "holo" ? 0.55 : 1;
    const dim = act ? (st === "night" ? P.sea : mixHex(P.land, P.ocean, 0.7)) : landFill;
    const other = geo.features.filter((_, i) => !isSel(i + 1));
    const sel = geo.features.filter((_, i) => isSel(i + 1));
    out.push(`<path id="land" d="${path({ type: "FeatureCollection", features: other } as GeoPermissibleObjects)}" fill="${act ? dim : landFill}" fill-opacity="${landOp}"/>`);
    if (sel.length) out.push(`<path id="highlight" d="${path({ type: "FeatureCollection", features: sel } as GeoPermissibleObjects)}" fill="${P.accent}"/>`);
  }

  if (cfg.arcs) {
    const segs: string[] = [];
    for (const [a, b] of engine.arcPairs ?? ARCS) {
      const A = new THREE.Vector3(...vec3(CITIES[a][1], CITIES[a][2]));
      const B = new THREE.Vector3(...vec3(CITIES[b][1], CITIES[b][2]));
      const om = Math.acos(Math.max(-1, Math.min(1, A.dot(B))));
      const so = Math.sin(om) || 1;
      const hgt = 0.08 + om * 0.12;
      let cur: string[] = [];
      const flush = () => { if (cur.length > 1) segs.push(`M${cur.join("L")}`); cur = []; };
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const v = A.clone().multiplyScalar(Math.sin((1 - t) * om) / so).add(B.clone().multiplyScalar(Math.sin(t * om) / so))
          .multiplyScalar(1 + hgt * Math.sin(Math.PI * t)).applyQuaternion(q);
        const vis = v.z > 0 || v.x * v.x + v.y * v.y > 1;
        if (vis) cur.push(`${f2(cx + v.x * R)},${f2(cy - v.y * R)}`);
        else flush();
      }
      flush();
    }
    out.push(`<path id="arcs" d="${segs.join("")}" fill="none" stroke="${P.arc}" stroke-opacity="${f2(Math.min(1, 0.55 * cfg.arcIntensity))}" stroke-width="1.2" stroke-linecap="round"/>`);
  }

  const mk: string[] = [];
  const shown = new Set(routeCities(cfg));
  CITIES.forEach((c, i) => {
    const isMain = i === cfg.main;
    if (!isMain && !(cfg.markers && shown.has(i))) return;
    const v = view(c[1], c[2]);
    if (v.z <= 0.05) return;
    const x = f2(cx + v.x * R), y = f2(cy - v.y * R);
    if (isMain) {
      mk.push(`<g id="main-marker"><circle cx="${x}" cy="${y}" r="${f2(R * 0.16)}" fill="url(#main-glow)"/>
<circle cx="${x}" cy="${y}" r="${f2(R * 0.067)}" fill="none" stroke="${P.accent}" stroke-opacity="${f2(Math.min(1, 0.5 * cfg.markerIntensity))}" stroke-width="1.5"/>
<circle cx="${x}" cy="${y}" r="${f2(R * 0.0155)}" fill="${P.accent}"/></g>`);
    } else {
      mk.push(`<circle cx="${x}" cy="${y}" r="${f2(R * 0.066)}" fill="url(#marker-glow)"/>`);
    }
  });
  if (mk.length) {
    // Glow-only markers: radial falloffs that match the GPU shader's soft centre and halo.
    const k = cfg.markerIntensity, dim = cfg.main >= 0 ? 0.85 : 1;
    const op = (a: number) => f2(Math.min(1, a * k));
    out.push(`<defs><radialGradient id="marker-glow">
<stop offset="0" stop-color="${P.accent}" stop-opacity="${op(1.1 * dim)}"/>
<stop offset="0.25" stop-color="${P.accent}" stop-opacity="${op(0.6 * dim)}"/>
<stop offset="0.5" stop-color="${P.accent}" stop-opacity="${op(0.2 * dim)}"/>
<stop offset="1" stop-color="${P.accent}" stop-opacity="0"/></radialGradient>
<radialGradient id="main-glow">
<stop offset="0" stop-color="${P.accent}" stop-opacity="${op(0.6)}"/>
<stop offset="0.25" stop-color="${P.accent}" stop-opacity="${op(0.33)}"/>
<stop offset="0.5" stop-color="${P.accent}" stop-opacity="${op(0.11)}"/>
<stop offset="1" stop-color="${P.accent}" stop-opacity="0"/></radialGradient></defs>`);
    out.push(`<g id="markers">${mk.join("")}</g>`);
  }
  out.push(`</svg>`);
  return out.join("\n");
}
