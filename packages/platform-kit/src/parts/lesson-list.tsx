"use client";

import { useState } from "react";
import { hasWords, manyLessons } from "#lib/find-lesson";
import { FinishedMark } from "#lib/finished-mark";
import Link from "#lib/link";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { cn } from "#lib/utils";
import { LessonSearch, NoLessonFound } from "#parts/lesson-search";

export type Lesson = { id: string; title: string; href: string; current?: boolean; /** This reader finished it. */ finished?: boolean };
export type Chapter = { id: string; title: string; lessons: Lesson[] };

export type LessonListProps = {
  chapters: Chapter[];
  courseTitle?: string;
  courseHref?: string;
  label?: string;
};

/**
 * A course's outline, beside a lesson: its name, a box to find a lesson when there are many, and every lesson by
 * chapter. Where its height is limited, the lessons scroll, fade out at both ends and open at the current one.
 */
export function LessonList({ chapters, courseTitle, courseHref, label = "Lessons" }: LessonListProps) {
  const [words, setWords] = useState("");
  const before = chapters.map((_, index) => chapters.slice(0, index).reduce((sum, chapter) => sum + chapter.lessons.length, 0));
  const all = chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0);
  const found = chapters.map((chapter, index) =>
    chapter.lessons.map((lesson, at) => ({ ...lesson, number: before[index]! + at + 1 })).filter((lesson) => hasWords(words, lesson.number, lesson.title)),
  );
  return (
    <nav aria-label={label} className="flex min-h-0 min-w-0 flex-col">
      {courseTitle && (
        // The box that cuts off a long name is a little higher than its lines, or it also cuts the accent of an "É".
        <p className="line-clamp-2 shrink-0 px-2 py-[0.15em] text-ui leading-[1.3] font-extrabold tracking-[-0.02em] wrap-anywhere">
          {courseHref ? (
            <Link href={courseHref} className="rounded-sm hover:underline focus-visible:-outline-offset-2 pointer-coarse:inline-block pointer-coarse:py-3">
              <bdi>{courseTitle}</bdi>
            </Link>
          ) : (
            <bdi>{courseTitle}</bdi>
          )}
        </p>
      )}
      {chapters.length === 0 && <p className="px-2 py-2 text-ui text-muted-foreground">No lessons yet.</p>}
      {all > manyLessons && (
        <div className="shrink-0 px-2 pt-2">
          <LessonSearch value={words} onChange={setWords} />
        </div>
      )}
      <ScrollToCurrent
        keep={courseHref}
        className="min-h-0 overflow-y-auto overscroll-contain pt-3 pb-6 scroll-pt-4 scroll-pb-8 [mask-image:linear-gradient(transparent,black_0.75rem,black_calc(100%-1.5rem),transparent)] [scrollbar-width:thin] print:[mask-image:none]"
      >
        {chapters.map((chapter, index) =>
          found[index]!.length === 0 ? null : (
            <div key={chapter.id} className="[&:first-child>p]:pt-0">
              <p className="px-2 pt-3 pb-1 text-meta font-semibold text-muted-foreground wrap-anywhere">{chapter.title}</p>
              {/* Named without an id: a SidebarLayout draws this list twice, and server parts would repeat the id. */}
              <ol aria-label={chapter.title}>
                {found[index]!.map((lesson) => (
                  <li key={lesson.id}>
                    <Link
                      href={lesson.href}
                      dir="auto"
                      aria-current={lesson.current ? "page" : undefined}
                      className={cn(
                        "grid min-h-9 grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-1 p-2 text-ui leading-snug focus-visible:-outline-offset-2 pointer-coarse:py-3",
                        lesson.current ? "rounded-leaf bg-accent font-semibold text-accent-foreground forced-colors:underline" : "rounded-md hover:bg-muted",
                      )}
                    >
                      <span className={cn("text-meta font-normal tabular-nums", !lesson.current && "text-muted-foreground")}>{lesson.number}</span>
                      <span className="min-w-0 wrap-anywhere">{lesson.title}</span>
                      {lesson.finished && <FinishedMark />}
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ),
        )}
        {all > 0 && found.every((lessons) => !lessons.length) && <NoLessonFound words={words} onShowAll={() => setWords("")} />}
      </ScrollToCurrent>
    </nav>
  );
}
