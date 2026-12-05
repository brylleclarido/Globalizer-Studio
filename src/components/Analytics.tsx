"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { GA_ID, analyticsAllowed, initGtag } from "@/lib/analytics";
import { useIntro } from "@/lib/intro";

/**
 * Loads gtag.js once the intro has fully finished, so it never competes with the loader or the
 * reveal animation. Renders nothing when there's no Measurement ID or the visitor opted out.
 */
export default function Analytics() {
  const done = useIntro((s) => s.phase === "done");
  const [allowed, setAllowed] = useState(false);

  // reads navigator and localStorage, so it runs after hydration
  useEffect(() => {
    if (GA_ID) queueMicrotask(() => setAllowed(analyticsAllowed()));
  }, []);

  useEffect(() => {
    if (allowed && done) initGtag();
  }, [allowed, done]);

  if (!allowed || !done) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />;
}
