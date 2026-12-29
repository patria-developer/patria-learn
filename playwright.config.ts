import { defineConfig } from "@playwright/test";

// A test that fails leaves a picture and a recording of the page in test-results/, which GitHub keeps for a week.
const look = { baseURL: process.env.SITE ?? "http://127.0.0.1:4100", screenshot: "only-on-failure", trace: "retain-on-failure" } as const;

const light = { colorScheme: "light", viewport: { width: 1280, height: 800 } } as const;
/** Someone who chose dark: the browser remembers it. The device stays light, because the site doesn't look at it. */
const dark = { ...light, storageState: { cookies: [], origins: [{ origin: new URL(look.baseURL).origin, localStorage: [{ name: "mode", value: "dark" }] }] } };
const phone = { colorScheme: "light", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } as const;
/** These run in a project of their own. */
const alone = [/broken/, /empty/, /sign-in/, /admin\.spec/, /my-courses/, /writing/, /images/, /files\.spec/];
/** What a page does, unlike how it looks, is the same in dark and on a phone. These pick the mode and the width themselves. */
const does = [
  /reading/,
  /roles/,
  /become-a-mentor/,
  /admin-mentors/,
  /my-learning/,
  /lesson-notes/,
  /my-notes/,
  /mentor-page/,
];
const looks = { testIgnore: [...alone, ...does], dependencies: ["load"] };
// Writing makes published courses, so in the test stack it runs after the tests that count them. Elsewhere it runs by itself.
const afterTheCounting = look.baseURL === "http://127.0.0.1:4300" ? ["light", "dark", "phone", "sign-in", "admin"] : ["load"];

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
    { name: "sign-in", testMatch: /sign-in\.spec/, dependencies: ["load"], use: light },
    // Takes courses off and changes topics, so it runs after the tests that count them.
    { name: "admin", testMatch: /(admin|my-courses)\.spec/, dependencies: ["light", "dark", "phone", "sign-in"], use: light },
    { name: "writing", testMatch: /(writing|writing-long|images|files)\.spec/, dependencies: afterTheCounting, use: light },
    { name: "writing-phone", testMatch: /writing/, grep: /main path|are dragged/, dependencies: afterTheCounting, use: phone },
    // Stops the database, so it runs alone and last.
    { name: "broken", testMatch: /broken/, dependencies: ["light", "dark", "phone", "sign-in", "admin", "writing", "writing-phone"] },
  ],
});
