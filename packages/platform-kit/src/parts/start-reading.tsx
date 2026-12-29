"use client";

import { useStoppedAt } from "#lib/in-browser";
import { ButtonLink } from "#parts/button";

export type StartReadingProps = {
  course: number;
  /** The course's lessons, in reading order. */
  lessons: { id: number; title: string; href: string }[];
  /** The lessons this reader finished, when the site knows. */
  finished?: number[];
};

/**
 * The course page's main button: to the lesson this reader opened last in this browser, or else to the first one they
 * didn't finish. The server and a browser without the script don't know the first.
 */
export function StartReading({ course, lessons, finished = [] }: StartReadingProps) {
  const stopped = useStoppedAt(course);
  const isNew = (lesson: { id: number }) => !finished.includes(lesson.id);
  const last = lessons.findIndex((lesson) => lesson.id === stopped && isNew(lesson));
  const at = last >= 0 || !finished.length ? last : lessons.findIndex(isNew);
  const to = lessons[at] ?? lessons[0];
  if (!to) return null;
  const all = !lessons.some(isNew);
  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <ButtonLink variant="primary" size="lg" iconEnd="arrow-right" href={to.href}>
        {all ? "Read it again" : at < 0 ? "Start reading" : `Go on with lesson ${at + 1}`}
      </ButtonLink>
      {/* Its line is kept from the start, so nothing below moves when the browser says where the reader was. */}
      <p className="min-h-[calc(1lh+0.2em)] max-w-full truncate py-[0.1em] text-muted-foreground">
        {all && "You finished every lesson"}
        {at >= 0 && (
          <>
            {last >= 0 ? "You stopped at " : "Next is "}
            <bdi>{to.title}</bdi>
          </>
        )}
      </p>
    </div>
  );
}
