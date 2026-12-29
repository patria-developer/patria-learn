"use client";

import type { ReactNode } from "react";
import Link from "#lib/link";
import { MoreRows, useMoreRows, type More } from "#lib/more-rows";

export type NoteRow = {
  id: number;
  /** The lesson it is about. */
  title: string;
  href: string;
  course: string;
  /** Such as "written 3 days ago". */
  when: string;
  /** What they wrote, with its own lines. Only the start of a long one shows. Nothing for a lesson that is only bookmarked. */
  text?: string;
  /** Small buttons. */
  actions?: ReactNode;
};

export type NoteRowsProps = {
  /** What the list holds. Read out by screen readers. */
  label: string;
  rows: NoteRow[];
  more?: More;
};

/** What a member wrote under their lessons, one after the other to read again. Each lesson is a heading right under the title of the page. */
export function NoteRows({ label, rows, more }: NoteRowsProps) {
  const { list, asked } = useMoreRows(rows.length);
  return (
    <div className="min-w-0">
      <ul ref={list} aria-label={label} className="min-w-0 divide-y border-y">
        {rows.map((row) => (
          <li key={row.id} className="flex min-w-0 flex-col gap-2 py-4">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="min-w-0">
                <h2 className="text-read leading-snug font-semibold tracking-normal wrap-anywhere">
                  <Link href={row.href} className="rounded-sm underline-offset-4 -outline-offset-2 hover:underline">
                    {row.title}
                  </Link>
                </h2>
                <p className="text-meta text-muted-foreground wrap-anywhere">
                  <bdi>{row.course}</bdi>
                  {" · "}
                  {row.when}
                </p>
              </div>
              {row.actions && (
                <div role="group" aria-label={row.title} className="flex flex-wrap gap-2">
                  {row.actions}
                </div>
              )}
            </div>
            {row.text && (
              <p dir="auto" className="line-clamp-6 max-w-[62ch] whitespace-pre-wrap wrap-anywhere">
                {row.text}
              </p>
            )}
          </li>
        ))}
      </ul>
      {more && <MoreRows more={more} onAsk={asked} />}
    </div>
  );
}
