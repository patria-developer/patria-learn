import { readFileSync } from "node:fs";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { buttonClasses } from "../src/lib/button-classes";
import { Avatar } from "../src/parts/avatar";
import { CheckGroup } from "../src/parts/check-group";
import { CodeBlock, InlineCode } from "../src/parts/code-block";
import { Callout } from "../src/parts/callout";
import { Breadcrumb } from "../src/parts/breadcrumb";
import { Button } from "../src/parts/button";
import { CourseCard } from "../src/parts/course-card";
import { CourseCover } from "../src/parts/course-cover";
import { CourseGrid } from "../src/parts/course-grid";
import { CourseHeader } from "../src/parts/course-header";
import { Field } from "../src/parts/field";
import { Emphasis, LineBreak, Strong } from "../src/parts/inline-text";
import { BulletList } from "../src/parts/lesson-body";
import { LessonList } from "../src/parts/lesson-list";
import { PickMenu } from "../src/parts/pick-menu";
import { CourseEnd, LessonNav } from "../src/parts/lesson-nav";
import { CourseOutline } from "../src/parts/course-outline";
import { StartReading } from "../src/parts/start-reading";
import { MentorCard } from "../src/parts/mentor-card";
import { MentorHeader } from "../src/parts/mentor-header";
import { OutlineEditor } from "../src/parts/outline-editor";
import { Page } from "../src/parts/page";
import { PageHeader } from "../src/parts/page-header";
import { Pagination } from "../src/parts/pagination";
import { SearchBox } from "../src/parts/search-box";
import { QuickFilter } from "../src/parts/quick-filter";
import { SessionState } from "../src/parts/session-state";
import { SidebarLayout } from "../src/parts/sidebar-layout";
import { SiteHeader } from "../src/parts/site-header";
import { Skeleton } from "../src/parts/skeleton";
import { SkipLink } from "../src/parts/skip-link";
import { TextLink } from "../src/parts/text-link";

const text = (markup: string) => markup.replace(/<[^>]*>/g, "");
/** The text of the links or spans marked as the current page. */
const current = (markup: string) => [...markup.matchAll(/<(a|span)\b[^>]*aria-current="page"[^>]*>(.*?)<\/\1>/g)].map((match) => text(match[2]!));

test.each([
  ["Rina Putri", "RP"],
  ["Rina", "R"],
  ["rina ayu putri", "RP"],
  ["Rina Putri (she/her)", "RP"],
  ["Budi [Team A] Santoso - ", "BS"],
  ["(Budi)", "B"],
  ["“Budi” Santoso", "BS"],
  ["😀 Budi", "😀B"],
  ["李 小龙", "李小"],
  ["Rina Putri ™", "RP"],
  ["♥ Rina ♥", "R"],
  ["Rina Putri 🇮🇩", "RP"],
  ["🇮🇩 Rina Putri", "RP"],
  ["Budi 2", "B2"],
  ["Rina {x}", "R"],
  ["Rina (she/her) Putri (x", "RP"],
  ["山田 太郎（やまだ たろう）", "山太"],
  ["【Team】Budi Santoso", "BS"],
  [" ...", "."],
])("the letters of an avatar for %s", (name, letters) => expect(/data-initials="(.*?)"/.exec(html(h(Avatar, { name })))?.[1]).toBe(letters));

test("SearchBox keeps the other values in the address", () => {
  const markup = html(h(SearchBox, { keep: { topic: "backend", level: "beginner" } }));
  expect(markup).toContain('<input type="hidden" name="topic" value="backend"/>');
  expect(markup).toContain('<input type="hidden" name="level" value="beginner"/>');
});

test("LessonNav puts previous before next, each with its own address", () => {
  const markup = html(h(LessonNav, { previous: { title: "One", href: "/one" }, next: { title: "Three", href: "/three" } }));
  const links = [...markup.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map((match) => [match[1], text(match[2]!)]);
  expect(links).toEqual([["/one", "Previous"], ["/three", "Next Three"]]);
  // The buttons say one short word, and their names say which lesson.
  expect([...markup.matchAll(/<a [^>]*aria-label="([^"]*)"/g)].map((match) => match[1])).toEqual(["Previous: One", "Next: Three"]);
});

describe("the current one is marked", () => {
  test("lesson", () => {
    const lessons = [{ id: "a", title: "A", href: "/a" }, { id: "b", title: "B", href: "/b", current: true }];
    expect(current(html(h(LessonList, { chapters: [{ id: "1", title: "Start", lessons }] })))).toEqual(["2B"]);
  });
  test("topic, beside the page and above it", () => {
    const choices = [{ label: "All", href: "/" }, { label: "Data", href: "/data", current: true }];
    expect(current(html(h(QuickFilter, { label: "Topics", choices })))).toEqual(["Data"]);
    expect(current(html(h(PickMenu, { label: "Level", listLabel: "Levels", choices })))).toEqual(["Data"]);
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

test("CourseHeader draws the h1, and counts lessons the way a CourseCard does", () => {
  const facts = { title: "Git", author: { name: "Rina" } };
  const header = html(h(CourseHeader, { ...facts, lessonCount: 6 }));
  expect(header).toMatch(/<h1\b[^>]*>Git<\/h1>/);
  // The name is closed off from the words around it, whatever its direction.
  expect(header).toMatch(/<bdi[^>]*>Rina<\/bdi>/);
  const card = html(h(CourseCard, { ...facts, href: "/git", lessonCount: 6 }));
  expect(card).toMatch(/<bdi[^>]*>Rina<\/bdi>/);
  expect(card).toContain(">6 lessons<");
  expect(header).toContain(">6 lessons</span>");
  expect(html(h(CourseHeader, { title: "Git", lessonCount: 1 }))).toContain(">1 lesson</span>");
  expect(html(h(CourseHeader, { title: "Git", lessonCount: 0 }))).toContain(">no lessons yet</span>");
  expect(html(h(CourseHeader, { title: "Git", lessonCount: 5, chapterCount: 2 }))).toContain(">5 lessons in 2 chapters</span>");
});

test("lesson text is marked up as what it is", () => {
  expect(html(h(Strong, { children: "a" }))).toBe("<strong>a</strong>");
  expect(html(h(Emphasis, { children: "b" }))).toMatch(/^<em[^>]*>b<\/em>$/);
  expect(html(h(LineBreak))).toBe("<br/>");
});

test("a numbered BulletList can start anywhere", () => {
  expect(html(h(BulletList, { items: ["a"], numbered: true, start: 4 }))).toMatch(/<ol dir="auto" start="4"/);
  expect(html(h(BulletList, { items: ["a"], start: 4 }))).not.toContain("start=");
});

test("TextLink passes rel on, and keeps an outside address as it is", () => {
  for (const href of ["https://git-scm.com/doc?a=1#b", "mailto:someone@example.com"]) {
    const link = html(h(TextLink, { href, rel: "noreferrer", children: "x" }));
    expect(link).toContain(`href="${href}"`);
    expect(link).toContain('rel="noreferrer"');
  }
});

test("PageHeader puts the eyebrow between what is above and the title", () => {
  const markup = html(h(PageHeader, { above: h("i", null, "crumbs"), eyebrow: "lesson 2 of 4", title: "Commits" }));
  expect(text(markup)).toBe("crumbslesson 2 of 4Commits");
});

test("the way to the next lesson isn't a main button on a page that has another one", () => {
  const next = { title: "Two", href: "/two" };
  expect(html(h(LessonNav, { next }))).toContain("bg-primary");
  expect(html(h(LessonNav, { next, quiet: true }))).not.toContain("bg-primary");
});

test("a byline without a count, or without a name, says only what it knows", () => {
  for (const part of [h(CourseHeader, { title: "Git", author: { name: "Rina" } }), h(CourseCard, { title: "Git", href: "/git", author: { name: "Rina" } })]) {
    expect(html(part)).toMatch(/Rina<\/bdi><\/span>/);
    expect(html(part)).not.toContain("undefined");
    expect(html(part)).not.toContain("lesson");
  }
  expect(html(h(CourseHeader, { title: "Git", lessonCount: 2 }))).toContain(">2 lessons</span>");
});

test("CourseHeader shows everything it is given", () => {
  const markup = html(
    h(CourseHeader, {
      id: 7,
      title: "Git",
      description: "Save your work.",
      topic: { name: "Backend", href: "/?topic=1" },
      level: { name: "Beginner" },
      author: { name: "Rina", href: "/?author=a" },
      cover: "soft",
      action: h("button", null, "Start reading"),
    }),
  );
  expect(text(markup)).toBe("GitSave your work.ByRinaBackend, BeginnerStart reading");
  expect(markup).toContain(html(h(CourseCover, { kind: "soft" })));
  expect(markup).toContain('href="/?topic=1"');
  expect(markup).toContain('href="/?author=a"');
  expect(markup).toContain("view-transition-name:course-7");
});

test("a mentor's card says what it is given, and nothing about what is missing", () => {
  const card = (props: object) => text(html(h(MentorCard, { name: "Rina Putri", href: "/mentors/a", open: true, ...props })));
  expect(card({ headline: "Backends.", topics: ["Backend", "SQL"], courseCount: 4 })).toBe("Rina PutriBackends.BackendSQLOpen for sessions4 courses");
  expect(card({ courseCount: 1 })).toBe("Rina PutriOpen for sessions1 course");
  expect(card({ open: false, courseCount: 0 })).toBe("Rina PutriClosed for new sessions");
});

test("a mentor's card is one link with the name, and loads no picture", () => {
  const markup = html(h(MentorCard, { name: "Rina Putri", href: "/mentors/a", topics: ["Backend"], open: true, headingLevel: 3 }));
  expect(markup.match(/<a\b/g)).toHaveLength(1);
  expect(markup).toMatch(/<h3 [^>]*><a [^>]*href="\/mentors\/a"[^>]*>Rina Putri<\/a><\/h3>/);
  expect(markup).not.toContain("<img");
});

test("MentorHeader shows everything it is given, and no empty facts", () => {
  const full = html(
    h(MentorHeader, {
      name: "Rina Putri",
      headline: "Backends.",
      about: "Ten years.\nAsk me.",
      topics: [{ name: "Backend", href: "/mentors?topic=1" }, { name: "SQL" }],
      languages: ["Indonesian", "العربية"],
      timeZone: "Jakarta (UTC+7)",
      open: true,
      action: h("button", null, "Book a session"),
    }),
  );
  expect(text(full)).toBe("Rina PutriBackends.Open for sessionsBook a sessionTen years.\nAsk me.TopicsBackend, SQLLanguagesIndonesian, العربيةTime zoneJakarta (UTC+7)");
  expect(full).toContain('href="/mentors?topic=1"');
  // A name in another direction doesn't pull the comma to its other side.
  expect(full).toContain("<bdi>العربية</bdi>");
  const bare = html(h(MentorHeader, { name: "Bayu", open: false }));
  expect(text(bare)).toBe("BayuClosed for new sessions");
  expect(bare).not.toContain("<dl");
});

test("every state of a session has a word of its own", () => {
  const states = ["pending", "confirmed", "declined", "cancelled", "completed", "not-answered"] as const;
  expect(states.map((state) => text(html(h(SessionState, { state }))))).toEqual(["Pending", "Confirmed", "Declined", "Cancelled", "Completed", "Not answered"]);
});

/* Sizes and direction need a browser. These only notice when a rule is taken away. */
test("things to tap are bigger on a touch screen", () => {
  const lessons = [{ id: "a", title: "A", href: "/a" }];
  const tapped = [
    html(h(LessonList, { courseTitle: "Git", courseHref: "/git", chapters: [{ id: "1", title: "Start", lessons }] })),
    html(h(QuickFilter, { label: "Topics", choices: [{ label: "All", href: "/" }] })),
    html(h(PickMenu, { label: "Level", listLabel: "Levels", choices: [{ label: "All", href: "/" }] })),
    html(h(Pagination, { page: 2, pageCount: 3, hrefFor: (page: number) => `/${page}` })),
    html(h(LessonNav, { previous: { title: "One", href: "/one" }, next: { title: "Two", href: "/two" } })),
    html(h(CourseEnd, { courseTitle: "Git", courseHref: "/git", catalogHref: "/", previous: { title: "One", href: "/one" } })),
    html(h(CourseOutline, { course: 1, chapters: [{ id: "1", title: "Start", lessons: [{ id: 1, title: "A", href: "/a" }] }] })),
    html(h(SidebarLayout, { sidebar: "list", children: "page" })),
  ];
  for (const markup of tapped) {
    for (const tag of markup.match(/<(a\b|summary|span aria-disabled)[^>]*>/g)!) {
      if (!tag.includes('href="#content"')) expect(tag).toContain("pointer-coarse:");
    }
  }
});

test("code runs left to right in any lesson, and a callout follows its own words", () => {
  expect(html(h(CodeBlock, { code: "git add ." }))).toContain('<pre dir="ltr"');
  expect(html(h(InlineCode, { children: "git add ." }))).toContain('<code dir="ltr"');
  expect(html(h(Callout, { children: "words" }))).toContain('<div dir="auto"');
});

test("a field's text is at least 16px on a phone, and the field big enough for a finger", () => {
  expect(html(h(SearchBox))).toMatch(/<input type="search"[^>]*class="[^"]* text-ui pointer-coarse:min-h-11 pointer-coarse:text-read /);
});

test("a square button is as wide as it is tall", () => {
  const markup = (size: "sm" | "md" | "lg") => buttonClasses({ size, square: true }).split(" ");
  expect(markup("sm")).toEqual(expect.arrayContaining(["min-h-8", "w-8"]));
  expect(markup("md")).toEqual(expect.arrayContaining(["min-h-10", "w-10"]));
  expect(markup("lg")).toEqual(expect.arrayContaining(["min-h-11", "w-11"]));
});

test("a crumb is one cut-off line on a small screen", () => {
  const markup = html(h(Breadcrumb, { items: [{ label: "Catalog", href: "/" }, { label: "Git", href: "/git" }] }));
  expect(markup.match(/<(a|span aria-current)\b[^>]*max-sm:truncate/g)).toHaveLength(2);
});

test("a SidebarLayout begins with a way past its list", () => {
  expect(html(h(SidebarLayout, { sidebar: "list", children: "page" }))).toMatch(/^<div [^>]*><section aria-label="All lessons"[^>]*><a href="#content"/);
});

test("a title is closed off from the words and numbers before it, whatever its direction", () => {
  const title = "أول commit!";
  const markup = [
    html(h(PageHeader, { eyebrow: "Lesson 1 of 2", within: title, title: "Commits" })),
    html(h(LessonNav, { previous: { title, href: "/1" }, next: { title, href: "/2" } })),
    html(h(LessonList, { courseTitle: title, chapters: [{ id: "1", title, lessons: [] }] })),
    html(h(OutlineEditor, { chapters: [{ key: "a", title, lessons: [] }], onChange: () => undefined, maxTitle: 120, maxChapters: 30, maxLessons: 100, newKey: () => "b" })),
  ];
  expect(markup.map((one) => one.split(`<bdi>${title}</bdi>`).length - 1)).toEqual([1, 1, 1, 1]);
  // A chapter's title has a line of its own in the list of lessons, and takes its direction from itself there.
});

test("text takes its direction from what it says", () => {
  const css = readFileSync(new URL("../src/styles/index.css", import.meta.url), "utf8");
  expect(css).toMatch(/:where\(p, h1, h2, h3, h4, li,[^)]*, input, textarea\) \{ unicode-bidi: plaintext; \}/);
});

describe("the lessons a reader finished", () => {
  const lessons = [{ id: 1, title: "A", href: "/a", finished: true }, { id: 2, title: "B", href: "/b" }, { id: 3, title: "C", href: "/c" }];
  const rows = (markup: string) => [...markup.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((row) => text(row[1]!));

  test("are named in both lists, not only drawn, and counted on the course's page", () => {
    const outline = html(h(CourseOutline, { course: 1, chapters: [{ id: "1", title: "Start", lessons }] }));
    expect(rows(outline)).toEqual(["1AFinished", "2B", "3C"]);
    expect(text(outline)).toContain("1 of 3 finished");
    expect(rows(html(h(LessonList, { chapters: [{ id: "1", title: "Start", lessons: lessons.map((lesson) => ({ ...lesson, id: String(lesson.id) })) }] })))).toEqual(["1AFinished", "2B", "3C"]);
    expect(text(html(h(CourseOutline, { course: 1, chapters: [{ id: "1", title: "Start", lessons: [lessons[1]!] }] })))).not.toContain("finished");
  });

  test("the main button leads to the first one that is left", () => {
    const button = (finished?: number[]) => {
      const markup = html(h(StartReading, { course: 1, lessons, finished }));
      return [/href="([^"]*)"/.exec(markup)![1], text(markup)];
    };
    expect(button()).toEqual(["/a", "Start reading"]);
    expect(button([])).toEqual(["/a", "Start reading"]);
    expect(button([1])).toEqual(["/b", "Go on with lesson 2Next is B"]);
    expect(button([1, 2])).toEqual(["/c", "Go on with lesson 3Next is C"]);
    expect(button([2])).toEqual(["/a", "Go on with lesson 1Next is A"]);
    expect(button([1, 2, 3])).toEqual(["/a", "Read it againYou finished every lesson"]);
  });
});

describe("CheckGroup", () => {
  const options = ["Frontend", "Backend", "Mobile"].map((label, at) => ({ value: String(at), label }));
  const boxes = (value: string[], most?: number) =>
    [...html(h(CheckGroup, { label: "Topics", options, value, onValueChange: () => {}, most })).matchAll(/<[^>]*role="checkbox"[^>]*>/g)].map(([box]) => ({ checked: box.includes('aria-checked="true"'), disabled: box.includes("data-disabled") }));

  test("with the most checked, only the others wait: a checked one can still be taken off", () => {
    expect(boxes(["0", "2"], 2)).toEqual([{ checked: true, disabled: false }, { checked: false, disabled: true }, { checked: true, disabled: false }]);
    expect(boxes(["0"], 2).some((box) => box.disabled)).toBe(false);
    expect(boxes(["0", "1", "2"]).some((box) => box.disabled)).toBe(false);
  });

  test("the group takes its name, its help and its error from the Field around it", () => {
    const markup = html(h(Field, { label: "Topics", help: "At most 5.", error: "Pick fewer.", children: h(CheckGroup, { options, value: [], onValueChange: () => {} }) }));
    const [group] = markup.match(/<div[^>]*role="group"[^>]*>/)!;
    const named = (attribute: string) => group.match(new RegExp(`${attribute}="([^"]*)"`))![1]!.split(" ").map((id) => text(markup.match(new RegExp(`<(\\w+)[^>]* id="${id}"[^>]*>.*?</\\1>`))![0]));
    expect(named("aria-labelledby")).toEqual(["Topics"]);
    expect(named("aria-describedby").join(" ")).toContain("Pick fewer.");
  });
});
