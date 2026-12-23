import { expect, test, vi } from "vitest";
import { coursePath } from "../address";
import { tagsFor } from "./link-tags";

const site = "https://learn.example.org";

const odd = {
  long: "A".repeat(120),
  emoji: "🌱🚀".repeat(60),
  arabic: "مقدمة إلى Git",
  markup: '"><script>alert(1)</script>',
  host: "//evil.example/@evil.example?x=#y",
};

test.each(Object.entries(odd))("an odd title stays a title, and every address stays on the site: %s", (_, title) => {
  const tags = tagsFor(site, { path: coursePath({ id: 7, title }), title, description: title.repeat(5), cover: "sky" });
  expect(tags.openGraph).toMatchObject({ title, siteName: "Patria Learn" });
  expect(tags.twitter).toMatchObject({ card: "summary_large_image", title });
  const description = tags.description!;
  expect([...description].length).toBeLessThanOrEqual(200);
  // No half of an emoji.
  expect(description).not.toMatch(/\p{Cs}/u);
  const [picture] = tags.openGraph!.images as { url: string; alt: string; width: number; height: number }[];
  for (const address of [tags.alternates!.canonical, tags.openGraph!.url, picture!.url]) expect(new URL(String(address)).origin).toBe(site);
  expect(picture).toMatchObject({ width: 1200, height: 630 });
  expect(picture!.alt).not.toBe("");
});

test("the front page has only the site's name, and another page has it after its title", () => {
  expect(tagsFor(site, { path: "/", description: "d" })).toMatchObject({ title: { absolute: "Patria Learn" }, alternates: { canonical: `${site}/` } });
  expect(tagsFor(site, { path: "/privacy", title: "Privacy", description: "d" }).title).toEqual({ absolute: "Privacy · Patria Learn" });
});

test("the address comes from the setting", async () => {
  vi.doMock("next/server", () => ({ connection: async () => {} }));
  vi.doMock("./settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://127.0.0.1:4200" }) }));
  vi.resetModules();
  const { pageTags } = await import("./link-tags");
  expect((await pageTags({ path: "/kit", description: "d" })).alternates!.canonical).toBe("http://127.0.0.1:4200/kit");
});
