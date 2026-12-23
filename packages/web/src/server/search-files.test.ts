import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { beforeAll, expect, test, vi } from "vitest";
import { chapters, courses, lessons, topics } from "./db/schema";
import { useTestDatabase } from "./db/for-tests";
import { publishedAddresses } from "./courses";
import { sitemapXml } from "./search-files";

const site = "https://learn.example.org";

beforeAll(async () => {
  const database = await useTestDatabase();
  const [topic] = await database.select().from(topics).limit(1);
  const course = async (title: string, status: "published" | "draft" | "unpublished", bodies: boolean[]) => {
    const [{ id } = { id: 0 }] = await database
      .insert(courses)
      .values({ title, level: "Beginner", topicId: topic!.id, authorName: "Rina", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: courses.id });
    const [chapter] = await database.insert(chapters).values({ courseId: id, title: "One", position: 0 }).returning({ id: chapters.id });
    for (const [position, empty] of bodies.entries())
      await database.insert(lessons).values({ chapterId: chapter!.id, title: `${title} ${position}`, position, body: {}, empty });
  };
  await course("Git", "published", [false, false, true]);
  await course("Secret draft", "draft", [false]);
  await course("Taken back", "unpublished", [false]);
  await course("Empty", "published", []);
  const example = parseEnv(readFileSync(resolve("deploy/settings.example.env"), "utf8"));
  for (const [name, value] of Object.entries({ ...example, S3_SECRET_ACCESS_KEY: "x", AUTH_SECRET: "a".repeat(32), SITE_ADDRESS: site })) vi.stubEnv(name, value!);
});

/** The settings are read once and kept, so each test sets them before the first read of a fresh copy. */
async function ask(open: "yes" | "no") {
  vi.stubEnv("OPEN_TO_SEARCH", open);
  vi.resetModules();
  const routes = { robots: (await import("../app/robots.txt/route")).GET, sitemap: (await import("../app/sitemap.xml/route")).GET };
  const [first, second] = [routes.robots(), await routes.sitemap()];
  return { robots: first, sitemap: second };
}

test("while the site isn't open, robots may read everything, and there is no sitemap", async () => {
  const { robots, sitemap } = await ask("no");
  expect(await robots.text()).toBe("User-agent: *\nAllow: /\n");
  expect(robots.headers.get("cache-control")).toBe("no-cache");
  expect(sitemap.status).toBe(404);
  expect(sitemap.headers.get("cache-control")).toBe("no-cache");
  expect(await sitemap.text()).not.toContain("/courses/");
});

test("open: robots names the sitemap, which lists published courses and lessons and nothing else", async () => {
  const { robots, sitemap } = await ask("yes");
  expect(await robots.text()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
  expect(sitemap.status).toBe(200);
  expect(sitemap.headers.get("content-type")).toBe("application/xml; charset=utf-8");
  expect(sitemap.headers.get("cache-control")).toBe("no-cache");
  const listed = [...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((each) => each[1]!.replace(site, ""));
  // Newest first. A lesson nobody wrote in isn't there, nor anything of a draft or an unpublished course.
  expect(listed).toEqual([
    "/",
    "/privacy",
    expect.stringMatching(/^\/courses\/\d+-empty$/),
    expect.stringMatching(/^\/courses\/\d+-git$/),
    expect.stringMatching(/^\/courses\/\d+-git\/\d+-git-0$/),
    expect.stringMatching(/^\/courses\/\d+-git\/\d+-git-1$/),
  ]);
});

test("the list stops at the most it was asked for, and an address is safe in XML", async () => {
  expect(await publishedAddresses(1)).toHaveLength(1);
  expect(sitemapXml(site, ["/?topic=1&page=2"])).toContain(`<loc>${site}/?topic=1&amp;page=2</loc>`);
});
