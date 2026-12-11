import type { Metadata } from "next";
import EmbedGlobe from "@/components/EmbedGlobe";

export const metadata: Metadata = {
  title: "Globalizer globe",
  robots: { index: false, follow: false },
};

// Sets the background before first paint, so a transparent embed never flashes the studio's dark fill.
const BG_SCRIPT = `document.documentElement.dataset.embedBg=/[#&]bg=studio(&|$)/.test(location.hash)?"studio":"none"`;

export default function EmbedPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BG_SCRIPT }} />
      <EmbedGlobe />
    </>
  );
}
