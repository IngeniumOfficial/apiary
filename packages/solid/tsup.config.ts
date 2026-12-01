import { defineConfig } from "tsup";
import { solidPlugin } from "esbuild-plugin-solid";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  target: "es2022",
  external: ["solid-js", "solid-js/web", "solid-js/store"],
  esbuildPlugins: [solidPlugin()],
});
