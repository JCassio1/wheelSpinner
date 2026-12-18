import { defineConfig, type Options } from "tsup";

const shared: Options = {
  format: ["esm"],
  dts: true,
  sourcemap: true,
  target: "es2020",
  outDir: "dist",
  clean: false,
};

export default defineConfig([
  {
    ...shared,
    entry: { core: "src/core/index.ts" },
    platform: "neutral",
  },
  {
    ...shared,
    entry: { index: "src/index.ts" },
    platform: "browser",
    banner: { js: '"use client";' },
  },
]);
