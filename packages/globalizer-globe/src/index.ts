import { defineGlobalizerGlobe } from "../../../src/lib/embed/element";

export { GlobalizerGlobe as GlobalizerGlobeElement, defineGlobalizerGlobe } from "../../../src/lib/embed/element";
export { mountGlobe, NoWebGLError } from "../../../src/lib/embed/controller";
export type { CountryRef, EmbedEvents, GlobeController, MountOptions } from "../../../src/lib/embed/controller";
export type { EmbedOptions } from "../../../src/lib/share";

// Importing the package registers <globalizer-globe>.
defineGlobalizerGlobe();
export type { StyleKey, HighlightMode, DotShape } from "../../../src/lib/config";
