import { defineConfig } from "vitest/config";

/** The quick tests. The ones in e2e/ need the whole site: `bun run test:site`. */
export default defineConfig({
  test: {
    include: ["{scripts,packages}/**/*.test.ts"],
    // Starting a database takes a second alone, and over ten when every test file does it at once.
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
