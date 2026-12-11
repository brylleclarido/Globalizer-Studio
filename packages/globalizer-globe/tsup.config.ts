import { cpSync } from "node:fs";
import { defineConfig } from "tsup";
import pkg from "./package.json" with { type: "json" };

const define = {
  "process.env.NODE_ENV": '"production"',
  __PKG__: JSON.stringify(`${pkg.name}@${pkg.version}`),
};

// Bundled into the package so it works with zero setup; React stays the app's own copy.
const BUNDLED = ["three", "h3-js", "d3-geo", "d3-array", "topojson-client"];

export default defineConfig([
  {
    // npm: ESM for bundlers, with types. Everything but React is bundled in.
    entry: { index: "src/index.ts", react: "src/react.ts" },
    format: ["esm"],
    dts: true,
    minify: true,
    target: "es2020",
    external: ["react", "react/jsx-runtime"],
    noExternal: BUNDLED,
    // Next.js and other React Server Component setups need this to treat it as client code
    banner: { js: '"use client";' },
    define,
    esbuildOptions: (o) => {
      o.jsx = "automatic";
    },
    onSuccess: async () => {
      // map data next to the script, so CDN users load it from the CDN too
      cpSync("../../public/data", "dist/data", { recursive: true });
    },
  },
  {
    // <script src="…/globalizer.js">: one self-contained file.
    entry: { globalizer: "src/script.ts" },
    format: ["iife"],
    minify: true,
    target: "es2020",
    noExternal: [/.*/],
    define,
    outExtension: () => ({ js: ".js" }),
  },
]);
