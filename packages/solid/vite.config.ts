import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";

export default defineConfig({
  plugins: [solid()],
  build: {
    target: "es2022",
    emptyOutDir: true,
    lib: {
      entry: fileURLToPath(new URL("src/index.ts", import.meta.url)),
      formats: ["es"],
      fileName: () => "index.js",
    },
    rollupOptions: {
      external: [
        "solid-js",
        /^solid-js\//,
        "@solidjs/web",
        /^@solidjs\/web\//,
        "@apiary-dev/core",
      ],
    },
  },
});
