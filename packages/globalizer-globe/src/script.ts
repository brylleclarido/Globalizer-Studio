// Script-tag build: registers <globalizer-globe> and exposes window.Globalizer.
import { defineGlobalizerGlobe } from "../../../src/lib/embed/element";
import { mountGlobe } from "../../../src/lib/embed/controller";

defineGlobalizerGlobe();
(window as unknown as { Globalizer: unknown }).Globalizer = { mountGlobe };
