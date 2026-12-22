import { defineConfig, type Options } from "tsup";

const shared: Options = {
  format: ["esm"],
  dts: true,
  sourcemap: true,
  target: "es2020",
  outDir: "dist",
  clean: false,
};

const importCoreFromItsOwnBundle: NonNullable<Options["esbuildPlugins"]>[number] = {
  name: "import-core-from-its-own-bundle",
  setup(build) {
    build.onResolve({ filter: /^\.\.?\/core(\/|$)/ }, () => ({ path: "./core.js", external: true }));
  },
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
    esbuildPlugins: [importCoreFromItsOwnBundle],
    banner: { js: '"use client";' },
  },
]);
