import type { ReactNode } from "react";
import { buttonClasses } from "#lib/button-classes";
import Link from "#lib/link";
import { Avatar } from "#parts/avatar";
import { SessionState, type SessionStateKind } from "#parts/session-state";

export type { SessionStateKind };

export type SessionRow = {
  id: string | number;
  state: SessionStateKind;
  /** The other person: the mentor in a student's list, the student in a mentor's. */
  person: { name: string; href?: string };
  /** Such as "Thursday, 14 January 2027". */
  day: string;
  /** Such as "19:00 to 19:30". */
  time: string;
  /** What the student wants to talk about. */
  purpose?: string;
  /** What else was written, and by whom: "Note from Rina", "Why it was cancelled". */
  notes?: { label: string; text: string }[];
  /** The address of the call, only for who may see it. */
  callHref?: string;
  /** The file for a calendar. */
  calendarHref?: string;
  /** What can be done with it: buttons that ask first, such as a ConfirmDialog. */
  actions?: ReactNode;
};

export type SessionRowsProps = {
  /** What the list holds. Read out by screen readers. */
  label: string;
  /** The time zone in words, such as "Jakarta (UTC+7)". It is always on screen. */
  zone: string;
  /** Without any this is nothing: the page says what an empty list means. */
  rows: SessionRow[];
  headingLevel?: 2 | 3;
};

/** Booked sessions, one row each: when, with whom, what became of it, what it is about, and what can be done. Below each other with little room. */
export function SessionRows({ label, zone, rows, headingLevel = 3 }: SessionRowsProps) {
  const Name = `h${headingLevel}` as const;
  if (!rows.length) return null;
  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <p>
        All times are in <span className="font-semibold">{zone}</span>.
      </p>
      <ul aria-label={label} className="min-w-0 divide-y border-y">
        {rows.map(({ id, state, person, day, time, purpose, notes = [], callHref, calendarHref, actions }) => {
          // Buttons of several rows have the same words. These tell them apart for a screen reader.
          const which = `${person.name}, ${day}, ${time}`;
          return (
            <li key={id} className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-3 py-4 @[48rem]:grid-cols-[13rem_minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="font-semibold">{day}</p>
                <p className="text-muted-foreground tabular-nums">{time}</p>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                  <div className="flex max-w-full min-w-0 items-center gap-2">
                    <Avatar name={person.name} size="sm" decorative />
                    <Name className="min-w-0 text-read leading-snug font-semibold tracking-normal wrap-anywhere">
                      {person.href ? (
                        <Link href={person.href} className="rounded-sm underline decoration-outline underline-offset-4 hover:decoration-primary pointer-coarse:inline-block pointer-coarse:py-2.5">
                          {person.name}
                        </Link>
                      ) : (
                        person.name
                      )}
                    </Name>
                  </div>
                  <SessionState state={state} />
                </div>
                {purpose && <p className="whitespace-pre-line wrap-anywhere">{purpose}</p>}
                {notes.map((note) => (
                  <div key={note.label} className="min-w-0 text-muted-foreground">
                    <p className="text-meta font-semibold">{note.label}</p>
                    <p className="whitespace-pre-line wrap-anywhere">{note.text}</p>
                  </div>
                ))}
                {(callHref || calendarHref) && (
                  <div className="mt-1 flex min-w-0 flex-wrap gap-2">
                    {callHref && (
                      // The call is on another site, which isn't told where its visitor came from.
                      <a href={callHref} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "sm" })}>
                        <span>
                          Open the call<span className="sr-only">{` with ${which}`}</span>
                        </span>
                      </a>
                    )}
                    {calendarHref && (
                      <a href={calendarHref} download className={buttonClasses({ variant: "ghost", size: "sm" })}>
                        <span>
                          Add to calendar<span className="sr-only">{`: ${which}`}</span>
                        </span>
                      </a>
                    )}
                  </div>
                )}
              </div>
              {actions && (
                <div role="group" aria-label={which} className="flex min-w-0 flex-wrap items-start gap-2 @[48rem]:max-w-[14rem] @[48rem]:justify-end">
                  {actions}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
