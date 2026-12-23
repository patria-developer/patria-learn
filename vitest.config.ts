import { defineConfig } from "vitest/config";

/** The quick tests. The ones in e2e/ need the whole site: `bun run test:site`. */
export default defineConfig({
  test: { include: ["{scripts,packages}/**/*.test.ts"] },
});
