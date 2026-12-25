"use client";

import type { ReactNode } from "react";
import Link from "#lib/link";
import { ScrollToCurrent } from "#lib/scroll-to-current";
import { cn } from "#lib/utils";
import { Button } from "#parts/button";

export type OutlineLesson = { id: string | number; title: string; href: string; current?: boolean; /** Readers don't get it. */ empty?: boolean };
export type WritingChapter = { id: string | number; title: string; lessons: OutlineLesson[] };

export type WritingOutlineProps = {
  courseTitle: string;
  courseHref: string;
  /** The course's state, such as a Badge. */
  state?: ReactNode;
  chapters: WritingChapter[];
  /** Shows "Add a lesson" under each chapter. */
  onAddLesson?: (chapter: string | number) => void;
  /** Takes the place of one chapter's button, such as a field for the new lesson's title. */
  adding?: { chapter: string | number; form: ReactNode };
  label?: string;
};

/**
 * A course's chapters and lessons beside the lesson being written. Lessons are numbered through the whole course, the
 * current one is marked and in sight, and one that readers don't get says "Empty".
 */
export function WritingOutline({ courseTitle, courseHref, state, chapters, onAddLesson, adding, label = "Lessons of this course" }: WritingOutlineProps) {
  const before = chapters.map((_, index) => chapters.slice(0, index).reduce((sum, chapter) => sum + chapter.lessons.length, 0));
  return (
    <nav aria-label={label} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-none flex-col items-start gap-1 px-2 pb-2">
        <Link href={courseHref} className="-my-[0.1em] line-clamp-2 rounded-sm py-[0.1em] text-read leading-tight font-extrabold tracking-[-0.02em] wrap-anywhere hover:underline">
          <bdi>{courseTitle}</bdi>
        </Link>
        {state}
      </div>
      <ScrollToCurrent className="min-h-0 overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]">
        {chapters.map((chapter, chapterIndex) => (
          <div key={chapter.id}>
            <p className="px-2 pt-3 pb-1 text-meta font-semibold text-muted-foreground wrap-anywhere">
              <bdi>{chapter.title}</bdi>
            </p>
            <ol aria-label={chapter.title}>
              {chapter.lessons.map((lesson, index) => (
                <li key={lesson.id}>
                  <Link
                    href={lesson.href}
                    aria-current={lesson.current ? "page" : undefined}
                    className={cn(
                      "grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-1 p-2 text-ui leading-snug wrap-anywhere -outline-offset-2 pointer-coarse:py-3",
                      lesson.current ? "rounded-leaf bg-accent font-semibold text-accent-foreground forced-colors:underline" : "rounded-md hover:bg-muted",
                    )}
                  >
                    <span className="text-meta font-normal tabular-nums">{(before[chapterIndex] ?? 0) + index + 1}</span>
                    <bdi className="min-w-0">{lesson.title}</bdi>
                    {lesson.empty && <span className="pl-2 text-meta font-normal whitespace-nowrap">Empty</span>}
                  </Link>
                </li>
              ))}
            </ol>
            {adding?.chapter === chapter.id ? (
              <div className="py-2 pl-2">{adding.form}</div>
            ) : (
              onAddLesson && (
                <div className="pt-0.5 pl-7">
                  <Button variant="ghost" size="sm" icon="plus" onClick={() => onAddLesson(chapter.id)}>
                    Add a lesson
                  </Button>
                </div>
              )
            )}
          </div>
        ))}
      </ScrollToCurrent>
    </nav>
  );
}
