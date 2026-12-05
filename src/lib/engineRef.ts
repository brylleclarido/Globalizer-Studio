import type { GlobeEngine } from "./engine/GlobeEngine";
import type { GeoData } from "./geo";

/** The live engine and map data, shared with the export and preset panels. */
export const live: { engine: GlobeEngine | null; geo: GeoData | null } = { engine: null, geo: null };
