"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { PlacedPicture } from "#lib/cover-placing";
import type { CoverKind } from "#lib/covers";
import Link from "#lib/link";
import { cn } from "#lib/utils";
import { CoverMark } from "#parts/cover-mark";

export type CourseRow = {
  id: number;
  title: string;
  /** Where the title leads. Without it the title is only text. */
  href?: string;
  author: string;
  topic?: string;
  /** Such as "published 3 days ago". */
  when: string;
  cover?: CoverKind;
  /** The author's own picture in place of the cover. */
  picture?: PlacedPicture;
  /** The one thing that can be done with it. */
  actions?: ReactNode;
};

export type CourseRowsProps = {
  /** What the list holds. Read out by screen readers. */
  label: string;
  rows: CourseRow[];
  /** Gives each row a name of its own, so it can be seen moving to another list. Not for more than a hundred rows. */
  named?: boolean;
  /**
   * For rows with two buttons, or with buttons that differ from row to row: they stand under the title in a narrow list,
   * and in a column of one width where there is room, so the columns before it stay in line. Such rows have no topic.
   */
  wideActions?: boolean;
  /** Under the list: how many are shown, and a link that shows more. */
  more?: { shown: string; next?: { href: string; label: string } };
};

/**
 * Courses as rows: the cover, the title, who wrote it, when, and one button. In a narrow list the facts stand under the
 * title; where there is room they are columns, so a list in order of author reads down.
 */
export function CourseRows({ label, rows, named, wideActions, more }: CourseRowsProps) {
  const list = useRef<HTMLUListElement>(null);
  /** The number of rows when "Show more" was pressed. */
  const from = useRef<number>(undefined);
  // The cursor goes to the first course that was added, so a keyboard goes on from there.
  useEffect(() => {
    if (from.current === undefined || rows.length <= from.current) return;
    const added = list.current?.children[from.current];
    from.current = undefined;
    added?.querySelector<HTMLElement>("a, button")?.focus();
  }, [rows.length]);
  const topics = !wideActions && rows.some((row) => row.topic);
  const columns = topics ? "@[52rem]:grid-cols-[2.75rem_minmax(0,2.6fr)_minmax(0,1fr)_8rem_9.25rem_auto]" : "@[52rem]:grid-cols-[2.75rem_minmax(0,2.6fr)_minmax(0,1fr)_9.25rem_auto]";
  const wide = "@[52rem]:grid-cols-[2.75rem_minmax(0,2.6fr)_minmax(0,1fr)_9.25rem_11rem] @[64rem]:grid-cols-[2.75rem_minmax(0,2.6fr)_minmax(0,1fr)_9.25rem_19rem]";
  return (
    <div className="@container min-w-0">
      <ul ref={list} aria-label={label} className="min-w-0 divide-y border-y empty:hidden">
        {rows.map((row) => (
          <li key={row.id} style={named ? { viewTransitionName: `c-${row.id}` } : undefined} className={cn("grid items-center gap-3 bg-background py-2.5 @[52rem]:gap-4", wideActions ? `grid-cols-[2.75rem_minmax(0,1fr)] ${wide}` : `grid-cols-[2.75rem_minmax(0,1fr)_auto] ${columns}`)}>
            <CoverMark title={row.title} cover={row.cover} picture={row.picture} />
            <div className="min-w-0">
              <h3 className="-my-[0.1em] line-clamp-2 py-[0.1em] text-read leading-snug font-semibold tracking-normal wrap-anywhere">
                {row.href ? (
                  <Link href={row.href} className="rounded-sm underline-offset-4 -outline-offset-2 hover:underline">
                    {row.title}
                  </Link>
                ) : (
                  row.title
                )}
              </h3>
              <p className="text-meta text-muted-foreground wrap-anywhere @[52rem]:hidden">
                <bdi>{row.author}</bdi>
                {" · "}
                {row.topic && (
                  <>
                    <bdi>{row.topic}</bdi>
                    {" · "}
                  </>
                )}
                {row.when}
              </p>
            </div>
            <span className="hidden min-w-0 truncate text-ui @[52rem]:block" title={row.author}>
              <bdi>{row.author}</bdi>
            </span>
            {topics && (
              <span className="hidden min-w-0 truncate text-meta text-muted-foreground @[52rem]:block">
                <bdi>{row.topic}</bdi>
              </span>
            )}
            <span className="hidden text-meta text-muted-foreground @[52rem]:block">{row.when}</span>
            <div role="group" aria-label={row.title} className={cn("flex gap-1", wideActions ? "col-start-2 flex-wrap gap-2 @[52rem]:col-start-auto @[52rem]:justify-end" : "flex-col items-end")}>
              {row.actions}
            </div>
          </li>
        ))}
      </ul>
      {more && (
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          {more.next && (
            <Link href={more.next.href} scroll={false} onClick={() => (from.current = rows.length)} className="inline-flex min-h-9 items-center rounded-lg border border-outline px-4 text-ui font-semibold hover:bg-muted pointer-coarse:min-h-11">
              {more.next.label}
            </Link>
          )}
          <span className="text-meta text-muted-foreground">{more.shown}</span>
        </p>
      )}
    </div>
  );
}
