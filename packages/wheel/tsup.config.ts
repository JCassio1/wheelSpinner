import { defineConfig, type Options } from "tsup";

const shared: Options = {
  format: ["esm"],
  dts: true,
  sourcemap: true,
  target: "es2020",
  outDir: "dist",
  // Leave tsup's `treeshake` option off: it post-processes with Rollup, which
  // strips the "use client" banner. esbuild already drops unused code.
  // The build script empties dist/ once up front; cleaning here would let the
  // two parallel builds below delete each other's output.
  clean: false,
};

export default defineConfig([
  {
    // Server-safe logic. Must NOT carry "use client", or React Server
    // Components would receive client references instead of real functions.
    ...shared,
    entry: { core: "src/core/index.ts" },
    platform: "neutral",
  },
  {
    // React components. esbuild drops module-level directives while bundling,
    // so "use client" is added back as a banner on the output file.
    ...shared,
    entry: { index: "src/index.ts" },
    platform: "browser",
    banner: { js: '"use client";' },
  },
]);
