/** What a link preview and a search engine get. Read from the page as it is sent, the way they read it, without a browser. */
import { expect, test, type APIRequestContext } from "@playwright/test";
import { courseId, inTestStack } from "./helpers";

async function read(request: APIRequestContext, address: string, headers?: Record<string, string>) {
  const answer = await request.get(address, { headers });
  const body = await answer.text();
  const head = body.split("</head>")[0]!;
  const tag = (name: string) => new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(head)?.[1];
  return { status: answer.status(), body, head, tag, canonical: /<link rel="canonical" href="([^"]*)"/.exec(head)?.[1] };
}

test("the catalog, a course, a lesson and the other public pages say what they are", async ({ request, baseURL }) => {
  const catalog = await read(request, "/");
  const course = /href="(\/courses\/\d+-intro-to-git)"/.exec(catalog.body)![1]!;
  const lesson = /href="(\/courses\/[^"/]+\/[^"/]+)"/.exec((await read(request, course)).body)![1]!;
  for (const path of ["/", course, lesson, "/sign-in", "/privacy", "/kit"]) {
    const page = await read(request, path);
    const address = new URL(path, baseURL).href;
    expect(page.canonical, path).toBe(address);
    expect(page.tag("og:url"), path).toBe(address);
    expect(page.tag("og:title"), path).toBeTruthy();
    expect(page.tag("description"), path).toBeTruthy();
    expect(page.tag("twitter:card"), path).toBe("summary_large_image");
    const picture = page.tag("og:image")!;
    expect(new URL(picture).origin, path).toBe(new URL(address).origin);
    const file = await request.get(picture);
    expect(file.headers()["content-type"], path).toBe("image/png");
  }
  expect((await read(request, course)).tag("og:title")).toBe("Intro to Git");
  expect((await read(request, course)).tag("og:description")).toContain("By Patria Developer.");
});

test("a search has the catalog's address, and a preview never shows what was typed", async ({ request, baseURL }) => {
  const page = await read(request, "/?q=something+rude");
  expect(page.canonical).toBe(new URL("/", baseURL).href);
  expect(page.tag("og:title")).toBe("Patria Learn");
  expect(page.tag("og:description")).not.toContain("rude");
});

test("a draft's address gives nothing away", async ({ request }) => {
  const draft = await read(request, `/courses/${courseId("Draft about Git")}`);
  expect(draft.status).toBe(404);
  expect(draft.body).not.toContain("Draft about Git");
  expect(draft.canonical).toBeUndefined();
  expect(draft.tag("og:title")).toBeUndefined();
});

test("another name in the request never ends up in a tag", async ({ request, baseURL }) => {
  const page = await read(request, "/privacy", { Host: "evil.example", "X-Forwarded-Host": "evil.example" });
  expect(page.status).toBe(200);
  expect(page.body).not.toContain("evil.example");
  expect(page.canonical).toBe(new URL("/privacy", baseURL).href);
});

test("until the site is opened, search engines are asked to stay out and may still read", async ({ request }) => {
  test.skip(!inTestStack, "needs OPEN_TO_SEARCH=no, which the test stack has");
  for (const path of ["/", "/privacy", "/sign-in"]) expect((await read(request, path)).tag("robots"), path).toBe("noindex");
  const robots = await request.get("/robots.txt");
  expect(robots.headers()["cache-control"]).toBe("no-cache");
  expect(await robots.text()).toBe("User-agent: *\nAllow: /\n");
  expect((await request.get("/sitemap.xml")).status()).toBe(404);
});
