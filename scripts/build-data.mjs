// Builds public/data/world.json (topojson) and public/data/countries.json
// (name, continent, centroid) in the same order as the topojson features.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const countries = require("world-countries");
const topo = JSON.parse(readFileSync(require.resolve("world-atlas/countries-50m.json"), "utf8"));
const { feature } = require("topojson-client");
const { geoCentroid, geoArea } = require("d3-geo");

const CONT = ["", "Africa", "Asia", "Europe", "North America", "South America", "Oceania", "Antarctica"];
function continentOf(c) {
  if (c.region === "Africa") return 1;
  if (c.region === "Asia") return 2;
  if (c.region === "Europe") return 3;
  if (c.region === "Oceania") return 6;
  if (c.region === "Antarctic") return 7;
  if (c.region === "Americas") return c.subregion === "South America" ? 5 : 4;
  return 0;
}
const byNum = new Map(countries.map((c) => [String(c.ccn3).padStart(3, "0"), c]));
const byName = new Map(countries.map((c) => [c.name.common.toLowerCase(), c]));
const MANUAL = {
  Kosovo: { continent: 3, name: "Kosovo" },
  "N. Cyprus": { continent: 2, name: "Northern Cyprus" },
  Somaliland: { continent: 1, name: "Somaliland" },
  "Indian Ocean Ter.": { continent: 6, name: "Indian Ocean Territories" },
  "Ashmore and Cartier Is.": { continent: 6, name: "Ashmore and Cartier Islands" },
  "Siachen Glacier": { continent: 2, name: "Siachen Glacier" },
};
const fc = feature(topo, topo.objects.countries);
const out = [];
const missing = [];
fc.features.forEach((f) => {
  const nm = f.properties.name;
  let c = f.id ? byNum.get(String(f.id)) : null;
  if (!c) c = byName.get(String(nm).toLowerCase());
  let name, continent;
  if (c) { name = c.name.common; continent = continentOf(c); }
  else if (MANUAL[nm]) { ({ name, continent } = MANUAL[nm]); }
  else { name = nm; continent = 0; missing.push(nm); }
  if (nm === "Antarctica") continent = 7;
  // centroid of the largest polygon so flyTo lands on the mainland
  let g = f.geometry;
  if (g.type === "MultiPolygon") {
    let best = null, ba = -1;
    for (const p of g.coordinates) { const a = geoArea({ type: "Polygon", coordinates: p }); if (a > ba) { ba = a; best = p; } }
    g = { type: "Polygon", coordinates: best };
  }
  const [lng, lat] = geoCentroid(g);
  const big = geoArea(f.geometry) > 4e-5;
  // ISO 3166-1 alpha-2, the stable id embeds use in events (Kosovo has a user-assigned code)
  const iso = c ? c.cca2 : nm === "Kosovo" ? "XK" : null;
  out.push({ name, iso, continent, lat: +lat.toFixed(2), lng: +lng.toFixed(2), listed: big || !!(c && c.independent) });
});
if (missing.length) console.warn("Unmapped:", missing);
writeFileSync("public/data/world.json", JSON.stringify(topo));
writeFileSync("public/data/countries.json", JSON.stringify({ continents: CONT, countries: out }));
console.log("countries:", out.length, "unmapped:", missing.length, "zero-continent:", out.filter(o=>!o.continent).map(o=>o.name));
