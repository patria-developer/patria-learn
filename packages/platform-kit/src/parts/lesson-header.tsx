"use client";

import { ChevronDown, List } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { writeLastLesson, type LastLesson } from "#lib/last-lesson";
import { cn } from "#lib/utils";

export type LessonHeaderProps = {
  /** A Breadcrumb. */
  above?: ReactNode;
  title: string;
  /** This lesson's place among the course's lessons, from 1. */
  number: number;
  of: number;
  chapter?: string;
  /** The `sheetId` of the SidebarLayout around the page: on a phone a button under the title opens its list. */
  outlineId?: string;
  /** What the reader's browser keeps as the last lesson they opened. Leave it out for a lesson that isn't published. */
  remember?: LastLesson;
};

/** Up to this many lessons the line that shows how far the reader is has a piece for each. */
const pieces = 20;

/** The top of a lesson: its title, where in the course it is, and how far that is. It draws the page's h1. */
export function LessonHeader({ above, title, number, of, chapter, outlineId, remember }: LessonHeaderProps) {
  const last = remember && JSON.stringify(remember);
  useEffect(() => {
    if (!last) return;
    const write = () => writeLastLesson(JSON.parse(last) as LastLesson);
    write();
    // Also when Back shows the page as the browser kept it.
    const shown = (event: PageTransitionEvent) => event.persisted && write();
    addEventListener("pageshow", shown);
    return () => removeEventListener("pageshow", shown);
  }, [last]);

  const where = `Lesson ${number} of ${of}`;
  return (
    <div className="flex min-w-0 flex-col">
      {above}
      <h1 className="mt-1 text-title wrap-anywhere">{title}</h1>
      <p className={cn("mt-2 text-muted-foreground wrap-anywhere", outlineId && "max-[64rem]:hidden")}>
        {where}
        {chapter && (
          <>
            , <bdi>{chapter}</bdi>
          </>
        )}
      </p>
      {outlineId && (
        <button
          type="button"
          popoverTarget={outlineId}
          aria-haspopup="dialog"
          className="mt-3 flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-outline px-3 py-1.5 text-start font-semibold hover:bg-muted min-[64rem]:hidden print:hidden"
        >
          <List aria-hidden="true" className="size-[18px] shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            {where}
            {chapter && (
              <span className="font-normal text-muted-foreground">
                , <bdi>{chapter}</bdi>
              </span>
            )}
          </span>
          <ChevronDown aria-hidden="true" className="size-[18px] shrink-0" />
        </button>
      )}
      {of > 1 && (
        <div aria-hidden="true" className={cn("mt-3 flex h-2 items-center print:hidden", of <= pieces && "gap-1")}>
          {of <= pieces ? (
            Array.from({ length: of }, (_, index) => (
              <span key={index} className={cn("flex-1", index < number ? "bg-primary" : "bg-border", index === number - 1 ? "h-2" : "h-1")} />
            ))
          ) : (
            // Too many for pieces: one line, with this lesson marked on it.
            <>
              <span className="h-1 bg-primary" style={{ flexGrow: number - 1, flexBasis: 0 }} />
              <span className="h-2 min-w-1.5 bg-primary" style={{ flexGrow: 1, flexBasis: 0 }} />
              <span className="h-1 bg-border" style={{ flexGrow: of - number, flexBasis: 0 }} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
