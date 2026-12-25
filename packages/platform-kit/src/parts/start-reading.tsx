"use client";

import { useStoppedAt } from "#lib/in-browser";
import { ButtonLink } from "#parts/button";

export type StartReadingProps = {
  course: number;
  /** The course's lessons, in reading order. */
  lessons: { id: number; title: string; href: string }[];
};

/**
 * The course page's main button: to the first lesson, or to the one this reader opened last. The server and a browser
 * without the script say "Start reading".
 */
export function StartReading({ course, lessons }: StartReadingProps) {
  const stopped = useStoppedAt(course);
  const at = lessons.findIndex((lesson) => lesson.id === stopped);
  const to = lessons[at] ?? lessons[0];
  if (!to) return null;
  return (
    <div className="flex min-w-0 flex-col items-start gap-3">
      <ButtonLink variant="primary" size="lg" iconEnd="arrow-right" href={to.href}>
        {at < 0 ? "Start reading" : `Go on with lesson ${at + 1}`}
      </ButtonLink>
      {/* Its line is kept from the start, so nothing below moves when the browser says where the reader was. */}
      <p className="min-h-[calc(1lh+0.2em)] max-w-full truncate py-[0.1em] text-muted-foreground">
        {at >= 0 && (
          <>
            You stopped at <bdi>{to.title}</bdi>
          </>
        )}
      </p>
    </div>
  );
}
