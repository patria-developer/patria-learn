import { defineConfig } from "@playwright/test";

const look = { baseURL: process.env.SITE ?? "http://127.0.0.1:4100" };

const light = { colorScheme: "light", viewport: { width: 1280, height: 800 } } as const;
const dark = { ...light, colorScheme: "dark" } as const;
const phone = { colorScheme: "light", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } as const;
/** These run in a project of their own. */
const alone = [/broken/, /empty/];
// What a page does, unlike how it looks, is the same in dark and on a phone.
const looks = { testIgnore: [...alone, /reading/], dependencies: ["load"] };

/**
 * First the site without courses, then the courses go in (both only in the test stack), then the page tests:
 * how pages look in light, in dark and on a phone, and what they do once.
 */
export default defineConfig({
  testDir: "e2e",
  // Playwright empties this folder at the start. The release test keeps its files next to it.
  outputDir: "test-results/site",
  reporter: "list",
  forbidOnly: true,
  use: look,
  projects: [
    { name: "empty", testMatch: /empty/, use: light },
    { name: "load", testMatch: /load\.setup/, dependencies: ["empty"] },
    { name: "light", testIgnore: alone, dependencies: ["load"], use: light },
    { name: "dark", ...looks, use: dark },
    { name: "phone", ...looks, use: phone },
    // Stops the database, so it runs alone and last.
    { name: "broken", testMatch: /broken/, dependencies: ["light", "dark", "phone"] },
  ],
});
