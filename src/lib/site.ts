/**
 * One place for the site's public address and the words search engines and link previews see.
 * Set NEXT_PUBLIC_SITE_URL on Vercel once a custom domain is live; until then the vercel.app address is used.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://globes-svg.vercel.app").replace(/\/$/, "");

export const SITE_NAME = "Globalizer Studio";

/** Shown as the Google result title and the browser tab. Leads with what people search for. */
export const SITE_TITLE = "Globalizer Studio: free 3D globe generator with SVG & PNG export";

/** Shown under the title in Google results (keep it under ~155 characters). */
export const SITE_DESCRIPTION =
  "Design a custom 3D globe in your browser. Pick a style (dotted, halftone, wireframe, hex, night lights), set your colors, then export SVG, PNG or a preset. Free.";

export const SITE_KEYWORDS = [
  "globe generator",
  "3D globe maker",
  "SVG globe",
  "dotted globe",
  "interactive globe",
  "world globe PNG",
  "globe illustration",
  "globe for website",
];
