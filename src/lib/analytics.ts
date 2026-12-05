/*
 * Google Analytics 4, gated three ways: no Measurement ID means nothing loads at all; a visitor with
 * Do Not Track or Global Privacy Control on is never tracked; and anyone can opt out per browser by
 * opening the studio once with ?analytics=off (?analytics=on undoes it).
 *
 * Events carry small labels only (a style key, a format). Never send colors, preset JSON or
 * anything a visitor typed.
 */

const RAW_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "";
/** Only a well-formed G- ID is used, so a typo in the env var can't inject anything into the page. */
export const GA_ID = /^G-[A-Z0-9]{4,20}$/i.test(RAW_ID) ? RAW_ID.toUpperCase() : "";

const OPT_OUT_KEY = "globalizer:analytics-off";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
  interface Navigator {
    globalPrivacyControl?: boolean;
  }
}

/** Browser-only: whether this visitor may be tracked. Also applies a ?analytics=off|on toggle. */
export function analyticsAllowed(): boolean {
  if (!GA_ID || typeof window === "undefined") return false;
  try {
    const flag = new URLSearchParams(location.search).get("analytics");
    if (flag === "off") localStorage.setItem(OPT_OUT_KEY, "1");
    else if (flag === "on") localStorage.removeItem(OPT_OUT_KEY);
    if (localStorage.getItem(OPT_OUT_KEY)) return false;
  } catch {
    // storage blocked: fall through to the browser signals
  }
  const dnt = navigator.doNotTrack ?? (window as { doNotTrack?: string }).doNotTrack;
  if (dnt === "1" || dnt === "yes" || navigator.globalPrivacyControl) return false;
  return true;
}

/** Sets up the gtag queue and records the page view. Call once, right before gtag.js is requested. */
export function initGtag() {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js expects the arguments object itself, not an array
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", GA_ID);
}

type Params = Record<string, string | number | boolean>;

/** Sends a custom event. Does nothing when analytics is off or hasn't started. */
export function track(event: string, params?: Params) {
  if (typeof window === "undefined" || !window.gtag) return;
  window.gtag("event", event, params);
}
