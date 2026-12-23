import { eq } from "drizzle-orm";
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { beforeEach, expect, test } from "vitest";
import { LessonBlocks } from "../lesson-blocks";
import { listPublished, publishedCourse, publishedLesson } from "../server/courses";
import { useTestDatabase } from "../server/db/for-tests";
import { courses, lessons, topics } from "../server/db/schema";
import { addIntroToGit } from "./sample";

let database: Awaited<ReturnType<typeof useTestDatabase>>;
beforeEach(async () => {
  database = await useTestDatabase();
});

const added = async () => (await listPublished()).courses;

test("adds the published course, with its chapters and lessons in order", async () => {
  expect(await addIntroToGit()).toBe('Added "Intro to Git" by Patria Developer, published in the topic Backend.');
  const [listed] = await added();
  expect(listed).toMatchObject({ title: "Intro to Git", level: "Beginner", cover: "indigo", author: "Patria Developer", topic: { name: "Backend" }, lessonCount: 5 });
  const course = (await publishedCourse(listed!.id))!;
  expect(course.chapters.map((chapter) => [chapter.title, chapter.lessons.map((lesson) => lesson.title)])).toEqual([
    ["Getting started", ["What Git is", "Your first commit", "Undo a mistake"]],
    ["Working with others", ["Branches", "Pull requests"]],
  ]);

  let all = "";
  for (const { id } of course.chapters.flatMap((chapter) => chapter.lessons)) {
    const markup = html(h(LessonBlocks, { body: (await publishedLesson(course.id, id))!.lesson.body }));
    expect(markup).not.toContain("can&#x27;t be shown");
    expect(markup).not.toContain("lesson is empty");
    all += markup;
  }
  // Every kind of block and mark is used somewhere, and shown.
  for (const tag of ["p", "h2", "h3", "ul", "ol", "li", "pre", "br", "strong", "em", "code", "a"]) expect(all, tag).toMatch(new RegExp(`<${tag}[ />]`));
  expect(all).toContain("rounded-leaf");
});

test.each(["draft", "published", "unpublished"] as const)("adds nothing when the course is there as %s", async (status) => {
  await addIntroToGit();
  await database.update(courses).set({ status });
  expect(await addIntroToGit()).toBe('Nothing was added: "Intro to Git" by Patria Developer is already there.');
  expect(await database.$count(courses)).toBe(1);
  expect(await database.$count(lessons)).toBe(5);
});

test("another author's course with the same title doesn't count", async () => {
  await addIntroToGit();
  await database.update(courses).set({ authorName: "Sam" });
  await addIntroToGit();
  expect(await database.$count(courses)).toBe(2);
});

test("the same author's course with another title doesn't count", async () => {
  await addIntroToGit();
  await database.update(courses).set({ title: "Intro to Figma" });
  await addIntroToGit();
  expect(await database.$count(courses)).toBe(2);
});

const rename = (from: string, to: string) => database.update(topics).set({ name: to }).where(eq(topics.name, from));
const hide = (name: string) => database.update(topics).set({ hidden: true }).where(eq(topics.name, name));
const firstShown = async () => (await database.select().from(topics).where(eq(topics.hidden, false)).orderBy(topics.position))[0]!.name;

test.each([["renamed", () => rename("Backend", "Servers")], ["hidden", () => hide("Backend")]])("uses Other when Backend is %s", async (_, change) => {
  await change();
  expect(await addIntroToGit()).toContain("topic Other.");
  expect((await added())[0]!.topic.name).toBe("Other");
});

test("uses the first shown topic when Backend and Other are gone", async () => {
  await rename("Backend", "Servers");
  await rename("Other", "Misc");
  await hide(await firstShown());
  const expected = await firstShown();
  await addIntroToGit();
  expect((await added())[0]!.topic.name).toBe(expected);
});

test("with no shown topic it adds nothing and says why", async () => {
  await database.update(topics).set({ hidden: true });
  await expect(addIntroToGit()).rejects.toThrow("no topic is shown");
  expect(await database.$count(courses)).toBe(0);
});

test("a failure halfway leaves no half course", async () => {
  await database.execute("alter table lessons add constraint one_lesson check (title <> 'Branches')");
  await expect(addIntroToGit()).rejects.toThrow();
  expect(await database.$count(courses)).toBe(0);
});
