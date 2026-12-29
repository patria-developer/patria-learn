"use client";

import { useId, useState, type ReactNode } from "react";
import { hasWords, manyLessons } from "#lib/find-lesson";
import { FinishedMark } from "#lib/finished-mark";
import { useStoppedAt } from "#lib/in-browser";
import { lessonsSaid } from "#lib/lesson-count";
import Link from "#lib/link";
import { cn } from "#lib/utils";
import { LessonSearch, NoLessonFound } from "#parts/lesson-search";

export type CourseOutlineProps = {
  course: number;
  chapters: { id: string; title: string; lessons: { id: number; title: string; href: string; /** This reader finished it. */ finished?: boolean }[] }[];
  /** Where to go instead, when the course has no lessons yet. ButtonLinks. */
  none?: ReactNode;
  /** The landmark's name, for a second outline on a page, such as a preview. Left out, its heading names it. */
  label?: string;
};

/** A course's chapters and lessons, on its own page. Lessons are numbered through the whole course. */
export function CourseOutline({ course, chapters, none, label }: CourseOutlineProps) {
  const heading = useId();
  const [words, setWords] = useState("");
  const stopped = useStoppedAt(course);
  const all = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);

  if (!all) {
    return (
      <div className="flex min-w-0 flex-col items-start gap-4">
        <h2 className="text-h2">This course has no lessons yet</h2>
        {none && <div className="flex flex-wrap gap-3">{none}</div>}
      </div>
    );
  }

  const many = all > manyLessons;
  // One long chapter, or a single chapter: then a chapter takes the whole row, with its lessons in columns.
  const long = chapters.length === 1 || chapters.some((chapter) => chapter.lessons.length > 8);
  const before = chapters.map((_, index) => chapters.slice(0, index).reduce((sum, chapter) => sum + chapter.lessons.length, 0));
  const found = chapters.map((chapter, index) =>
    chapter.lessons.map((lesson, at) => ({ ...lesson, number: before[index]! + at + 1 })).filter((lesson) => hasWords(words, lesson.number, lesson.title)),
  );
  const shown = found.reduce((sum, lessons) => sum + lessons.length, 0);
  const total = `${lessonsSaid(all)}${chapters.length > 1 ? ` in ${chapters.length} chapters` : ""}`;
  const finished = chapters.reduce((sum, chapter) => sum + chapter.lessons.filter((lesson) => lesson.finished).length, 0);

  return (
    <nav aria-label={label} aria-labelledby={label ? undefined : heading} className="min-w-0">
      <div className="mb-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id={heading} className="text-h2">
          Lessons
        </h2>
        <span role="status" className="mr-auto text-muted-foreground">
          {many && (words.trim() ? `${shown} of ${lessonsSaid(all)}` : total)}
          {finished > 0 && !words.trim() && `${many ? ", " : ""}${finished} of ${all} finished`}
        </span>
        {many && (
          <div className="min-w-0 grow-0 basis-72">
            <LessonSearch value={words} onChange={setWords} />
          </div>
        )}
      </div>
      {/* Beside chapters that take the whole width, a short one shares its row with its short neighbors, or takes it all. */}
      <div className={cn("items-start gap-x-12 gap-y-8", long ? "flex flex-wrap" : "grid grid-cols-[repeat(auto-fit,minmax(min(17rem,100%),1fr))]")}>
        {chapters.map((chapter, index) => {
          // Many lessons stand in columns. A short chapter keeps one, so a long title isn't squeezed.
          const columns = long && chapter.lessons.length > 3;
          if (!found[index]!.length) return null;
          return (
            <div key={chapter.id} className={cn("min-w-0", long && (columns ? "basis-full" : "grow basis-[17rem]"))}>
              <div dir="auto" className="flex min-w-0 items-baseline gap-3 border-b pb-2">
                <h3 className="min-w-0 text-card-title wrap-anywhere">{chapter.title}</h3>
                <span dir="ltr" className="ms-auto shrink-0 text-meta text-muted-foreground">
                  {lessonsSaid(chapter.lessons.length)}
                </span>
              </div>
              <ol aria-label={chapter.title} className={cn("pt-1", columns && "columns-[14rem] gap-x-10")}>
                {found[index]!.map((lesson) => (
                  <li key={lesson.id} className="break-inside-avoid">
                    <Link
                      href={lesson.href}
                      // The number stands where the title's language starts.
                      dir="auto"
                      className={cn(
                        "-mx-2 grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-1 p-2 text-read leading-[1.45] pointer-coarse:py-2.5",
                        lesson.id === stopped ? "rounded-leaf bg-accent font-semibold text-accent-foreground forced-colors:underline" : "rounded-md font-medium hover:bg-muted",
                      )}
                    >
                      <span className={cn("text-meta font-normal tabular-nums", lesson.id !== stopped && "text-muted-foreground")}>{lesson.number}</span>
                      <span className="min-w-0 wrap-anywhere">{lesson.title}</span>
                      {(lesson.id === stopped || lesson.finished) && (
                        <span dir="ltr" className="flex items-center gap-1 self-center ps-2 text-meta font-semibold whitespace-nowrap">
                          {lesson.id === stopped && "You stopped here"}
                          {lesson.finished && <FinishedMark />}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
      {!shown && <NoLessonFound words={words} onShowAll={() => setWords("")} />}
    </nav>
  );
}
