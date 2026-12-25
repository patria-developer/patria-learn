import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, test } from "vitest";
import * as outline from "../src/lib/outline";
import { announceDelay } from "../src/lib/save-announce";
import { CoverPicker } from "../src/parts/cover-picker";
import { OutlineEditor, type OutlineEditorProps } from "../src/parts/outline-editor";
import { SaveState } from "../src/parts/save-state";

/** "A: a b | B: | C: c" */
const list = (text: string): outline.OutlineChapter[] =>
  text.split("|").map((part) => {
    const [key, lessons] = part.split(":");
    return { key: key!.trim(), title: key!.trim(), lessons: lessons!.split(" ").filter(Boolean).map((one) => ({ key: one, title: one })) };
  });
const show = (chapters: outline.OutlineChapter[]) => chapters.map((chapter) => `${chapter.key}: ${chapter.lessons.map((lesson) => lesson.key).join(" ")}`.trim()).join(" | ");
const start = list("A: a b | B: | C: c");

/** Steps a lesson until it can't go further, and lists where it was on the way. */
function walk(key: string, step: -1 | 1) {
  let chapters = start;
  const seen = [show(chapters)];
  for (let place = outline.stepLessonPlace(chapters, key, step); place; place = outline.stepLessonPlace(chapters, key, step)) {
    chapters = outline.moveLesson(chapters, key, place);
    seen.push(show(chapters));
  }
  return seen;
}

describe("moving a lesson", () => {
  test("down, through the end of each chapter and into an empty one", () => {
    expect(walk("a", 1)).toEqual(["A: a b | B: | C: c", "A: b a | B: | C: c", "A: b | B: a | C: c", "A: b | B: | C: a c", "A: b | B: | C: c a"]);
  });
  test("up, to the end of the chapter before", () => {
    expect(walk("c", -1)).toEqual(["A: a b | B: | C: c", "A: a b | B: c | C:", "A: a b c | B: | C:", "A: a c b | B: | C:", "A: c a b | B: | C:"]);
  });
  test("to a place, counted without the lesson itself", () => {
    expect(show(outline.moveLesson(start, "a", { chapter: "A", index: 1 }))).toBe("A: b a | B: | C: c");
    expect(show(outline.moveLesson(start, "c", { chapter: "A", index: 0 }))).toBe("A: c a b | B: | C:");
    expect(show(outline.moveLesson(start, "a", { chapter: "C", index: 99 }))).toBe("A: b | B: | C: c a");
  });
  test("to where it is, or nowhere that exists, gives the same list back", () => {
    for (const [key, chapter, index] of [["a", "A", 0], ["b", "A", 9], ["a", "nowhere", 0], ["gone", "A", 0]] as const) {
      expect(outline.moveLesson(start, key, { chapter, index })).toBe(start);
    }
  });
  test("never changes the list it was given, and never loses or doubles a lesson", () => {
    const before = JSON.stringify(start);
    for (const key of ["a", "b", "c"]) {
      for (const chapter of ["A", "B", "C"]) {
        for (let index = -1; index < 4; index++) {
          const next = outline.moveLesson(start, key, { chapter, index });
          expect(next.flatMap((one) => one.lessons.map((lesson) => lesson.key)).sort()).toEqual(["a", "b", "c"]);
        }
      }
    }
    expect(JSON.stringify(start)).toBe(before);
  });
});

test("a chapter moves with its lessons", () => {
  expect(show(outline.moveChapter(start, "C", 0))).toBe("C: c | A: a b | B:");
  expect(show(outline.moveChapter(start, "A", 9))).toBe("B: | C: c | A: a b");
  expect(outline.moveChapter(start, "A", -1)).toBe(start);
  expect(outline.moveChapter(start, "gone", 1)).toBe(start);
});

test("where the focus goes after a delete", () => {
  expect(outline.afterLesson(start, "a")).toEqual({ lesson: "b" });
  expect(outline.afterLesson(start, "b")).toEqual({ lesson: "a" });
  expect(outline.afterLesson(start, "c")).toEqual({ chapter: "C" });
  expect(outline.afterChapter(start, "A")).toBe("B");
  expect(outline.afterChapter(start, "C")).toBe("B");
  expect(outline.afterChapter(list("A:"), "A")).toBeUndefined();
});

test("what is said uses titles, not keys", () => {
  const chapters = [{ key: "k9", title: "Basics", lessons: [{ key: "k1", title: "One" }, { key: "k2", title: "Two" }] }];
  expect(outline.lessonSpot(chapters, "k2")).toBe("position 2 of 2 in chapter “Basics”");
  expect(outline.chapterSpot(chapters, "k9")).toBe("position 1 of 1");
  expect(outline.chapterLoss(0)).toBe("It has no lessons.");
  expect(outline.chapterLoss(1)).toBe("1 lesson goes with it, and its text is deleted too.");
  expect(outline.chapterLoss(3)).toBe("3 lessons go with it, and their text is deleted too.");
});

test("where a drop lands follows the middle of each row", () => {
  const rows = [{ top: 0, height: 40 }, { top: 50, height: 40 }];
  expect([0, 21, 71, 500].map((y) => outline.dropIndex(rows, y))).toEqual([0, 1, 2, 2]);
  expect(outline.nearestBox(rows, 46)).toBe(rows[1]);
  expect(outline.nearestBox(rows, -10)).toBe(rows[0]);
  expect(outline.nearestBox([], 3)).toBeUndefined();
});

test("adding, renaming and removing", () => {
  expect(show(outline.addLesson(outline.addChapter(start, "D", "D"), "B", "n", "New"))).toBe("A: a b | B: n | C: c | D:");
  expect(outline.renameLesson(start, "c", "See").at(2)!.lessons[0]!.title).toBe("See");
  expect(outline.renameChapter(start, "B", "Bee").at(1)!.title).toBe("Bee");
  expect(show(outline.removeChapter(outline.removeLesson(start, "a"), "C"))).toBe("A: b | B:");
});

test("“Saved” is read at most once in ten seconds, a problem at once, the rest never", () => {
  expect(announceDelay("saving", 0, null)).toBeNull();
  expect(announceDelay("unsaved", 0, null)).toBeNull();
  // Where only a button saves, "unsaved" stays until someone presses it.
  expect(announceDelay("unsaved", 0, null, true)).toBe(0);
  expect(announceDelay("problem", 1000, 900)).toBe(0);
  expect(announceDelay("saved", 1000, null)).toBe(0);
  expect(announceDelay("saved", 4000, 1000)).toBe(7000);
  expect(announceDelay("saved", 20_000, 1000)).toBe(0);
});

test("SaveState is quiet when the page opens", () => {
  expect(html(h(SaveState, { state: "saved", children: "Saved" }))).toContain('<span role="status" class="sr-only"></span>');
});

test("each cover has a word", () => {
  const markup = html(h(CoverPicker, { value: "sky", onValueChange: () => {} }));
  for (const word of ["Indigo", "Sky blue", "Neutral", "White on indigo"]) expect(markup).toContain(`>${word}</span>`);
  expect(markup.match(/role="radio"/g)).toHaveLength(4);
});

describe("OutlineEditor", () => {
  const draw = (props: Partial<OutlineEditorProps>) => html(h(OutlineEditor, { chapters: start, onChange: () => {}, maxTitle: 120, maxChapters: 30, maxLessons: 100, newKey: () => "new", ...props }));
  const button = (markup: string, words: string) => markup.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*>${words}</span></button>`))![0];

  test("says so when there is nothing yet", () => {
    expect(draw({ chapters: [] })).toContain("This course has no chapters yet. A chapter holds lessons.");
  });
  test("a title is a link, with a button to its text, only when it has somewhere to go", () => {
    const markup = draw({ chapters: [{ key: "A", title: "A", lessons: [{ key: "1", title: "Saved one", href: "/x" }, { key: "2", title: "New one", note: "Empty" }] }] });
    // The title and the button that opens the text: "Edit", as this lesson isn't empty.
    expect(markup.match(/<a [^>]*href="\/x"/g)).toHaveLength(2);
    expect(markup.match(/<a /g)).toHaveLength(2);
    expect(markup).toContain('aria-label="Edit “Saved one”"');
    expect(markup).not.toContain("data-write");
    expect(markup).toContain(">Empty</span>");
  });
  test("a folded chapter says how many lessons it hides", () => {
    const list = [{ key: "A", title: "A", lessons: [{ key: "1", title: "One" }] }, { key: "B", title: "B", lessons: [] }];
    const folds = (markup: string) => [...markup.matchAll(/aria-expanded="(true|false)"[^>]*class="flex w-full/g)].map((match) => match[1]);
    expect(folds(draw({ chapters: list }))).toEqual(["true", "true"]);
    const markup = draw({ chapters: list, startFolded: ["A"] });
    expect(folds(markup)).toEqual(["false", "true"]);
    expect(markup).toContain("1 lesson<");
    expect(markup.match(/<div hidden=""/g)).toHaveLength(1);
    expect(markup).toContain("Fold all chapters");
    expect(draw({ chapters: list, startFolded: ["A", "B"] })).toContain("Unfold all chapters");
    expect(draw({ chapters: list.slice(0, 1) })).not.toContain("old all chapters");
  });
  test("at a limit the add button is off and says why", () => {
    const markup = draw({ maxChapters: 3, maxLessons: 3 });
    expect(button(markup, "Add chapter")).toContain('disabled=""');
    expect(button(markup, "Add lesson")).toContain('disabled=""');
    expect(markup).toContain("A course can have at most 3 chapters.");
    expect(markup).toContain("A course can have at most 3 lessons.");
    expect(button(draw({}), "Add chapter")).not.toContain('disabled=""');
  });
});
