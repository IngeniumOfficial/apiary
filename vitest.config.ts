import { defineConfig, defaultExclude } from "vitest/config";
import solid from "@solidjs/vite-plugin";

// Default unit test run. Integration tests (which need a real PostgreSQL) are
// excluded here and run via `pnpm test:integration`.
//
// `@solidjs/vite-plugin` compiles the Solid 2 JSX in `*.test.tsx`; the
// `browser`/`development` conditions make `@solidjs/web` resolve to its DOM
// runtime (not the server entry) for component tests.
export default defineConfig({
  plugins: [solid()],
  resolve: {
    conditions: ["browser", "development"],
  },
  test: {
    exclude: [...defaultExclude, "**/*.integration.test.ts"],
  },
});
