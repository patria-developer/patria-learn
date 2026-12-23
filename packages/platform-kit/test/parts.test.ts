import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Breadcrumb } from "../src/parts/breadcrumb";
import { Button } from "../src/parts/button";
import { CourseGrid } from "../src/parts/course-grid";
import { LessonList } from "../src/parts/lesson-list";
import { LessonNav } from "../src/parts/lesson-nav";
import { Page } from "../src/parts/page";
import { Pagination } from "../src/parts/pagination";
import { SearchBox } from "../src/parts/search-box";
import { Skeleton } from "../src/parts/skeleton";
import { SkipLink } from "../src/parts/skip-link";
import { TopicFilter } from "../src/parts/topic-filter";

const text = (markup: string) => markup.replace(/<[^>]*>/g, "");
/** The text of the links or spans marked as the current page. */
const current = (markup: string) => [...markup.matchAll(/<(a|span)\b[^>]*aria-current="page"[^>]*>(.*?)<\/\1>/g)].map((match) => text(match[2]!));

test("SearchBox keeps the other values in the address", () => {
  const markup = html(h(SearchBox, { keep: { topic: "backend", level: "beginner" } }));
  expect(markup).toContain('<input type="hidden" name="topic" value="backend"/>');
  expect(markup).toContain('<input type="hidden" name="level" value="beginner"/>');
});

test("LessonNav puts previous before next, each with its own address", () => {
  const markup = html(h(LessonNav, { previous: { title: "One", href: "/one" }, next: { title: "Three", href: "/three" } }));
  const links = [...markup.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map((match) => [match[1], text(match[2]!)]);
  expect(links).toEqual([["/one", "Previous: One"], ["/three", "Next: Three"]]);
});

describe("the current one is marked", () => {
  test("lesson", () => {
    const lessons = [{ id: "a", title: "A", href: "/a" }, { id: "b", title: "B", href: "/b", current: true }];
    expect(current(html(h(LessonList, { chapters: [{ id: "1", title: "Start", lessons }] })))).toEqual(["2B"]);
  });
  test("topic", () => {
    expect(current(html(h(TopicFilter, { topics: [{ label: "All", href: "/" }, { label: "Data", href: "/data", current: true }] })))).toEqual(["Data"]);
  });
  test("page number", () => {
    expect(current(html(h(Pagination, { page: 2, pageCount: 3, hrefFor: (page: number) => `/${page}` })))).toEqual(["2"]);
  });
  test("breadcrumb", () => {
    expect(current(html(h(Breadcrumb, { items: [{ label: "Catalog", href: "/" }, { label: "Git", href: "/git" }] })))).toEqual(["Git"]);
  });
});

test("a loading Button is turned off", () => {
  expect(html(h(Button, { loading: true, children: "Saving" }))).toContain('aria-disabled="true"');
  expect(html(h(Button, { children: "Save" }))).not.toContain('aria-disabled="');
});

test("the skip link's target is on the Page, and can take the focus", () => {
  const target = html(h(SkipLink)).match(/href="#([^"]+)"/)![1];
  const main = html(h(Page, { children: "text" })).match(/^<main [^>]*>/)![0];
  expect(main).toContain(`id="${target}"`);
  expect(main).toContain('tabindex="-1"');
  expect(html(h(Page, { embedded: true, children: "text" }))).not.toContain(`id="${target}"`);
});

test("a Skeleton of three course cards fills three cells", () => {
  const markup = html(h(CourseGrid, { children: h(Skeleton, { shape: "course-card", count: 3 }) }));
  expect(markup.match(/<li\b/g)).toHaveLength(3);
});
