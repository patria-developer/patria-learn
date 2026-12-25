/**
 * Moving, adding and removing in a course outline, and the sentences said about it.
 * No React, so it can be tested without a browser. Nothing here changes the list it is given.
 */

export type OutlineLesson = { key: string; title: string; /** A short remark, such as "Empty, readers don't see it". */ note?: string; /** It has no text yet, so its row offers to write it. */ empty?: boolean; /** Where its text is written. */ href?: string };
export type OutlineChapter = { key: string; title: string; lessons: OutlineLesson[] };

/** Where something goes: its index once it has been taken out of the list. */
export type LessonPlace = { chapter: string; index: number };

const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
const insert = <T>(list: T[], index: number, item: T) => [...list.slice(0, index), item, ...list.slice(index)];

export const lessonCount = (chapters: OutlineChapter[]) => chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);

export function findLesson(chapters: OutlineChapter[], key: string) {
  for (const chapter of chapters) {
    const index = chapter.lessons.findIndex((lesson) => lesson.key === key);
    if (index >= 0) return { chapter, index, lesson: chapter.lessons[index]! };
  }
  return undefined;
}

export function moveLesson(chapters: OutlineChapter[], key: string, to: LessonPlace): OutlineChapter[] {
  const from = findLesson(chapters, key);
  if (!from || !chapters.some((chapter) => chapter.key === to.chapter)) return chapters;
  const without = removeLesson(chapters, key);
  const target = without.find((chapter) => chapter.key === to.chapter)!;
  const index = clamp(to.index, target.lessons.length);
  if (from.chapter.key === to.chapter && from.index === index) return chapters;
  return without.map((chapter) => (chapter === target ? { ...chapter, lessons: insert(chapter.lessons, index, from.lesson) } : chapter));
}

export function moveChapter(chapters: OutlineChapter[], key: string, to: number): OutlineChapter[] {
  const from = chapters.findIndex((chapter) => chapter.key === key);
  const index = clamp(to, chapters.length - 1);
  if (from < 0 || from === index) return chapters;
  return insert(chapters.filter((_, at) => at !== from), index, chapters[from]!);
}

/**
 * One step up or down. Past the end of its chapter a lesson goes into the next one, and past the
 * start into the one before. Undefined when there is nowhere left to go.
 */
export function stepLessonPlace(chapters: OutlineChapter[], key: string, step: -1 | 1): LessonPlace | undefined {
  const from = findLesson(chapters, key);
  if (!from) return undefined;
  const index = from.index + step;
  if (index >= 0 && index < from.chapter.lessons.length) return { chapter: from.chapter.key, index };
  const next = chapters[chapters.indexOf(from.chapter) + step];
  return next && { chapter: next.key, index: step === 1 ? 0 : next.lessons.length };
}

export const addChapter = (chapters: OutlineChapter[], key: string, title: string): OutlineChapter[] => [...chapters, { key, title, lessons: [] }];

export const addLesson = (chapters: OutlineChapter[], chapterKey: string, key: string, title: string): OutlineChapter[] =>
  chapters.map((chapter) => (chapter.key === chapterKey ? { ...chapter, lessons: [...chapter.lessons, { key, title }] } : chapter));

export const renameChapter = (chapters: OutlineChapter[], key: string, title: string): OutlineChapter[] =>
  chapters.map((chapter) => (chapter.key === key ? { ...chapter, title } : chapter));

export const renameLesson = (chapters: OutlineChapter[], key: string, title: string): OutlineChapter[] =>
  chapters.map((chapter) => ({ ...chapter, lessons: chapter.lessons.map((lesson) => (lesson.key === key ? { ...lesson, title } : lesson)) }));

export const removeChapter = (chapters: OutlineChapter[], key: string): OutlineChapter[] => chapters.filter((chapter) => chapter.key !== key);

export const removeLesson = (chapters: OutlineChapter[], key: string): OutlineChapter[] =>
  chapters.map((chapter) => (chapter.lessons.some((lesson) => lesson.key === key) ? { ...chapter, lessons: chapter.lessons.filter((lesson) => lesson.key !== key) } : chapter));

/** What takes the focus once a lesson is gone: the lesson after it, the one before, or its chapter. */
export function afterLesson(chapters: OutlineChapter[], key: string): { lesson: string } | { chapter: string } | undefined {
  const at = findLesson(chapters, key);
  if (!at) return undefined;
  const next = at.chapter.lessons[at.index + 1] ?? at.chapter.lessons[at.index - 1];
  return next ? { lesson: next.key } : { chapter: at.chapter.key };
}

/** The chapter after the one that goes, or the one before. Undefined when it was the only one. */
export function afterChapter(chapters: OutlineChapter[], key: string): string | undefined {
  const index = chapters.findIndex((chapter) => chapter.key === key);
  return index < 0 ? undefined : (chapters[index + 1] ?? chapters[index - 1])?.key;
}

/** "position 2 of 3 in chapter “Basics”" */
export function lessonSpot(chapters: OutlineChapter[], key: string) {
  const at = findLesson(chapters, key);
  return at ? `position ${at.index + 1} of ${at.chapter.lessons.length} in chapter “${at.chapter.title}”` : "";
}

export function chapterSpot(chapters: OutlineChapter[], key: string) {
  return `position ${chapters.findIndex((chapter) => chapter.key === key) + 1} of ${chapters.length}`;
}

export function chapterLoss(lessons: number) {
  if (lessons === 0) return "It has no lessons.";
  return lessons === 1 ? "1 lesson goes with it, and its text is deleted too." : `${lessons} lessons go with it, and their text is deleted too.`;
}

/** While dragging: how many rows the pointer is below the middle of, which is the index to drop at. */
export const dropIndex = (rows: { top: number; height: number }[], y: number) => rows.filter((row) => y > row.top + row.height / 2).length;

/** The box the pointer is in, or else the closest one. */
export function nearestBox<T extends { top: number; height: number }>(boxes: T[], y: number): T | undefined {
  const away = (box: T) => Math.max(box.top - y, y - box.top - box.height, 0);
  return [...boxes].sort((a, b) => away(a) - away(b))[0];
}
