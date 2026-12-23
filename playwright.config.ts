import { defineConfig } from "@playwright/test";

const look = { baseURL: process.env.SITE ?? "http://127.0.0.1:4100" };

/** Every page test runs in light, in dark and on a phone. */
export default defineConfig({
  testDir: "e2e",
  // Playwright empties this folder at the start. The release test keeps its files next to it.
  outputDir: "test-results/site",
  reporter: "list",
  forbidOnly: true,
  use: look,
  projects: [
    { name: "light", testIgnore: /broken/, use: { colorScheme: "light", viewport: { width: 1280, height: 800 } } },
    { name: "dark", testIgnore: /broken/, use: { colorScheme: "dark", viewport: { width: 1280, height: 800 } } },
    { name: "phone", testIgnore: /broken/, use: { colorScheme: "light", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    // Stops the database, so it runs alone and last.
    { name: "broken", testMatch: /broken/, dependencies: ["light", "dark", "phone"] },
  ],
});
