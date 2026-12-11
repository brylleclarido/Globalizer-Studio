import Studio from "@/components/Studio";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/** Tells Google this page is a free web app, which helps it show the right kind of result. */
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "DesignApplication",
  operatingSystem: "Any (web browser)",
  browserRequirements: "Requires WebGL",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: [
    "Interactive 3D globe",
    "Dotted, halftone, wireframe, shaded, night lights, holographic, hex and photo styles",
    "Custom land, accent and ocean colors",
    "Highlight continents and countries",
    "Export as SVG, PNG or a JSON preset",
  ],
  creator: { "@type": "Person", name: "Brylle Clarido", url: "https://brylleclarido.com" },
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Studio />
    </>
  );
}
