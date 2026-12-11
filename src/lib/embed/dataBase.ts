/** The Globalizer site; change here if it moves to a custom domain. */
export const SITE = "https://globes-svg.vercel.app";

declare const __PKG__: string | undefined; // "name@version", set by the package build

/**
 * Where the map files are. From a <script> tag: the folder the script came from (the package's
 * dist/ on a CDN). Bundled from npm: the same version on jsDelivr. Neither: the Globalizer site.
 */
export function defaultDataBase(): string {
  try {
    const src = (document.currentScript as HTMLScriptElement | null)?.src;
    if (src) return new URL(".", src).href.replace(/\/$/, "");
  } catch {
    // no document (server render) or an odd script URL
  }
  return typeof __PKG__ === "string" ? `https://cdn.jsdelivr.net/npm/${__PKG__}/dist` : SITE;
}
