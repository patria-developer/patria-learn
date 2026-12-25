"use client";

/**
 * What the front table says when the reader's browser remembers a lesson (lib/last-lesson.ts). The server can't know
 * that, so the page arrives with "Start reading", and the script changes it. Nothing is sent: the links that go on are
 * not fetched ahead, or the server would learn what was read last.
 */
import { useEffect, useState } from "react";
import { readLastLesson, type LastLesson } from "#lib/last-lesson";
import Link from "#lib/link";

function useLastLesson() {
  const [last, setLast] = useState<LastLesson>();
  useEffect(() => {
    const read = () => {
      const kept = readLastLesson();
      // "//host" would be another site.
      setLast(kept && !kept.href.startsWith("//") ? kept : undefined);
    };
    read();
    // Back can show the page as it was left.
    addEventListener("pageshow", read);
    return () => removeEventListener("pageshow", read);
  }, []);
  return last;
}

const goOn = (last: LastLesson) => `Go on with lesson ${last.at + 1} of ${last.of}`;

export type ReadButtonProps = { course: number; href: string };

/** "Start reading", or "Go on with lesson 3 of 5" for the course the reader was in. */
export function ReadButton({ course, href }: ReadButtonProps) {
  const last = useLastLesson();
  const same = last?.course === course ? last : undefined;
  return (
    <Link
      href={same ? same.href : href}
      prefetch={same ? false : undefined}
      className="inline-flex min-h-11 items-center rounded-leaf bg-brand-sky px-5 py-3 font-extrabold text-brand-ink transition-transform duration-150 motion-safe:hover:-translate-y-0.5"
    >
      {same ? goOn(same) : "Start reading"}
    </Link>
  );
}

/**
 * Takes the room of the ReadingBlock before anything is drawn, when the browser remembers another course: then nothing
 * jumps when the words arrive. It is written into the page, so it uses nothing from outside itself.
 */
function keepRoom(course: number) {
  try {
    const kept = JSON.parse(localStorage.getItem("last-lesson") ?? "null") as { course?: unknown } | null;
    if (kept && typeof kept.course === "number" && kept.course !== course) document.querySelector<HTMLElement>("[data-reading]")!.hidden = false;
  } catch {
    // Nothing kept, or nothing that can be read.
  }
}

export type ReadingBlockProps = { course: number };

/** "You were reading …", for a reader whose last lesson was in another course than the one on the front table. */
export function ReadingBlock({ course }: ReadingBlockProps) {
  const last = useLastLesson();
  const other = last && last.course !== course ? last : undefined;
  return (
    <>
      <div data-reading="" hidden={!other} suppressHydrationWarning className="w-full min-w-0 rounded-[8px_20px_20px_20px] bg-brand-white px-5 py-3.5 text-meta text-brand-ink [&_:focus-visible]:outline-brand-ink">
        <p className="truncate font-semibold">
          {"You were reading "}
          <bdi>{other?.courseTitle}</bdi>
        </p>
        <p className="truncate text-ui font-semibold">
          {other ? (
            <Link href={other.href} prefetch={false} className="rounded-sm py-0.5 underline underline-offset-4">
              {`${goOn(other)}: `}
              <bdi>{other.title}</bdi>
            </Link>
          ) : (
            // Holds the line open.
            "\u00a0"
          )}
        </p>
        <span aria-hidden="true" className="mt-2 flex h-1 gap-[3px]">
          {Array.from({ length: Math.min(other?.of ?? 0, 20) }, (_, at) => (
            <i key={at} className={at <= other!.at ? "h-1 w-7 min-w-0 rounded-sm bg-brand" : "h-1 w-7 min-w-0 rounded-sm bg-brand/25"} />
          ))}
        </span>
      </div>
      <script type={typeof window === "undefined" ? undefined : "application/json"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `(${keepRoom})(${Number(course)})` }} />
    </>
  );
}
