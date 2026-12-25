import { useId } from "react";
import Link from "#lib/link";
import { cn } from "#lib/utils";
import { Avatar } from "#parts/avatar";
import type { CardAuthor } from "#parts/course-card";
import { CourseCover, type CoverKind, type CoverPicture } from "#parts/course-cover";
import { ReadButton, ReadingBlock } from "#parts/last-read";

export type FrontCourse = {
  id: number;
  title: string;
  href: string;
  description?: string;
  topic: string;
  level: string;
  author: CardAuthor;
  lessonCount: number;
  /** In reading order, each lesson with its address. */
  chapters: { id: number; title: string; lessons: { id: number; title: string; href: string }[] }[];
};

export type AlsoNewCourse = {
  id: number;
  title: string;
  href: string;
  level: string;
  author: CardAuthor;
  lessonCount: number;
  cover?: CoverKind;
  picture?: CoverPicture | null;
};

export type FrontTableProps = {
  course: FrontCourse;
  alsoNew: AlsoNewCourse[];
  /** The names of its two landmarks, for a second front table on a page, such as a preview. */
  labels?: { newest: string; alsoNew: string };
};

/** How many lessons the leaf names. */
const named = 6;
const lessonsSaid = (count: number) => (count === 1 ? "1 lesson" : `${count} lessons`);

function Member({ author }: { author: CardAuthor }) {
  const name = <bdi>{author.name}</bdi>;
  return author.href ? (
    <Link href={author.href} className="relative z-10 inline-block max-w-full truncate rounded-sm py-0.5 align-bottom underline underline-offset-4 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3">
      {name}
    </Link>
  ) : (
    name
  );
}

/**
 * The logo's shapes, large: the newest course on the indigo leaf, what is inside it on the sky leaf, and under that
 * where the reader left off. On a wide screen the next newest stand beside it. A phone gets the course and its button.
 */
export function FrontTable({ course, alsoNew, labels }: FrontTableProps) {
  const ids = useId();
  const first = course.chapters[0]?.lessons[0];
  let number = 0;
  // Only the first six lessons, under their chapters.
  const inside = course.chapters.flatMap((chapter) => {
    const lessons = chapter.lessons.slice(0, Math.max(0, named - number)).map((lesson) => ({ ...lesson, number: ++number }));
    return lessons.length ? [{ ...chapter, lessons }] : [];
  });
  const chapters = course.chapters.length;
  return (
    <div className={cn("grid min-w-0 gap-6", alsoNew.length > 0 && "min-[100rem]:grid-cols-[minmax(0,1fr)_27rem]")}>
      <section
        aria-label={labels?.newest ?? "Newest course"}
        className="grid min-w-0 items-center gap-x-6 gap-y-4 rounded-[24px_24px_24px_6px] bg-brand p-5 text-brand-white sm:rounded-leaf-front sm:p-6 min-[56rem]:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] min-[68rem]:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] min-[68rem]:gap-x-10 min-[68rem]:pr-8 min-[68rem]:pl-10 [&_:focus-visible]:outline-brand-white"
      >
        <div className="flex min-w-0 max-w-[40rem] flex-col items-start gap-2">
          <p className="text-meta font-semibold">Newest course</p>
          <h2 className="line-clamp-3 max-w-full py-[0.1em] text-title wrap-anywhere">
            <Link href={course.href} className="rounded-sm hover:underline hover:underline-offset-4">
              {course.title}
            </Link>
          </h2>
          {course.description && <p className="line-clamp-3 max-w-full text-read wrap-anywhere">{course.description}</p>}
          <div className="mt-2 flex max-w-full min-w-0 flex-wrap items-center gap-x-5 gap-y-2 [&>a:focus-visible]:outline-brand-white">
            {first && <ReadButton course={course.id} href={first.href} />}
            <div className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="max-sm:hidden">
                <Avatar name={course.author.name} src={course.author.image} size="sm" tone="white" decorative />
              </span>
              <p className="min-w-0 wrap-anywhere">
                {"By "}
                <Member author={course.author} />
                {". "}
                <bdi>{course.topic}</bdi>
                {`, ${course.level}`}
                <span className="sm:hidden">{`, ${lessonsSaid(course.lessonCount)}`}</span>.
              </p>
            </div>
          </div>
        </div>
        <div className="grid min-w-0 max-w-[30rem] justify-items-start gap-3 max-sm:has-[>[data-reading][hidden]]:hidden">
          {inside.length > 0 && (
            <div className="w-full min-w-0 rounded-leaf-front bg-brand-sky px-6 pt-4 pb-[1.125rem] text-brand-ink max-sm:hidden">
              <h3 className="mb-2 text-meta font-semibold tracking-normal">{`${lessonsSaid(course.lessonCount)}${chapters > 1 ? ` in ${chapters} chapters` : ""}`}</h3>
              <div className={chapters > 1 ? "grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-x-6 gap-y-1" : "columns-[2_10rem] gap-x-6"}>
                {inside.map((chapter) => (
                  <div key={chapter.id} className="min-w-0">
                    {chapters > 1 && <p className="truncate text-meta">{chapter.title}</p>}
                    <ol>
                      {chapter.lessons.map((lesson) => (
                        <li key={lesson.id} className="flex min-w-0 break-inside-avoid gap-3 py-px font-semibold">
                          <span className="w-5 shrink-0 font-normal tabular-nums">{lesson.number}</span>
                          <bdi className="truncate">{lesson.title}</bdi>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
              {course.lessonCount > number && <p className="mt-2 text-meta">{`and ${course.lessonCount - number} more`}</p>}
            </div>
          )}
          <ReadingBlock course={course.id} />
        </div>
      </section>
      {alsoNew.length > 0 && (
        <section aria-label={labels?.alsoNew} aria-labelledby={labels ? undefined : ids} data-view="list" className="hidden min-w-0 min-[100rem]:block">
          <h2 id={ids} className="mb-1 text-meta font-semibold tracking-normal text-muted-foreground">
            Also new
          </h2>
          {alsoNew.map((other) => (
            <article key={other.id} className="relative grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-4 rounded-lg p-2 hover:bg-muted">
              <CourseCover kind={other.cover} picture={other.picture} seed={other.id} letter={[...other.title.trim()][0] ?? "?"} />
              <div className="min-w-0">
                <h3 className="truncate text-read font-semibold tracking-normal">
                  <Link href={other.href} className="after:absolute after:inset-0">
                    {other.title}
                  </Link>
                </h3>
                <p className="truncate text-meta text-muted-foreground">
                  {`${other.level}, ${lessonsSaid(other.lessonCount)}, `}
                  <Member author={other.author} />
                </p>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
