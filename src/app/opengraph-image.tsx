import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE_NAME } from "@/lib/site";

/** The preview card shown when the link is shared (Slack, X, LinkedIn, iMessage…). */
export const alt = `${SITE_NAME}: design a 3D globe and export it as SVG or PNG`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const icon = await readFile(join(process.cwd(), "src/app/icon.svg"));
  const src = `data:image/svg+xml;base64,${icon.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: "0 96px",
          background: "#0b0c0e",
          color: "#ededee",
          fontFamily: "sans-serif",
        }}
      >
        <img src={src} width={280} height={280} alt="" />
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2 }}>{SITE_NAME}</div>
          <div style={{ fontSize: 36, color: "#a1a1aa", lineHeight: 1.3, maxWidth: 640 }}>
            Design a 3D globe in your browser. Export SVG, PNG or a preset.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
