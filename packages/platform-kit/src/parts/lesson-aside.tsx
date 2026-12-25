"use client";

import { useEffect, useState } from "react";
import Link from "#lib/link";

export type LessonAsideProps = {
  /** The lesson's headings, with the ids they have in its text. Shown when there are two or more. */
  parts?: { id: string; title: string }[];
  next?: { title: string; href: string };
  label?: string;
};

/** How far from the top of the screen a heading counts as reached, in pixels. */
const reached = 160;

/** What stands at the right of a lesson: its headings, with the one being read marked, and the next lesson. */
export function LessonAside({ parts = [], next, label = "On this page, and the next lesson" }: LessonAsideProps) {
  const [read, setRead] = useState<string>();
  const listed = parts.length > 1 ? parts : [];
  const ids = listed.map((part) => part.id).join(" ");
  useEffect(() => {
    if (!ids) return;
    let asked = 0;
    const mark = () => {
      asked = 0;
      setRead(ids.split(" ").findLast((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < reached));
    };
    const scrolled = () => {
      asked ||= requestAnimationFrame(mark);
    };
    addEventListener("scroll", scrolled, { passive: true });
    mark();
    return () => {
      removeEventListener("scroll", scrolled);
      cancelAnimationFrame(asked);
    };
  }, [ids]);

  if (!listed.length && !next) return null;
  return (
    <aside aria-label={label} className="flex min-w-0 flex-col gap-6 [&>div+div]:border-t [&>div+div]:pt-6">
      {listed.length > 0 && (
        <div className="min-w-0">
          <p className="text-meta font-semibold text-muted-foreground">On this page</p>
          <ul className="mt-1.5">
            {listed.map((part) => (
              <li key={part.id}>
                <a
                  href={`#${part.id}`}
                  aria-current={part.id === read ? "location" : undefined}
                  className="flex min-h-8 items-center border-l-2 py-1 pl-3 text-muted-foreground wrap-anywhere hover:text-foreground focus-visible:-outline-offset-2 aria-[current]:border-primary aria-[current]:font-semibold aria-[current]:text-foreground"
                >
                  <bdi className="min-w-0">{part.title}</bdi>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {next && (
        <div className="min-w-0">
          <p className="text-meta font-semibold text-muted-foreground">Next lesson</p>
          <Link href={next.href} className="mt-1 block rounded-sm py-0.5 font-semibold text-primary underline underline-offset-[3px] wrap-anywhere">
            <bdi>{next.title}</bdi>
          </Link>
        </div>
      )}
    </aside>
  );
}
