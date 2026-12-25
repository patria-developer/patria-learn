import type { ReactNode } from "react";
import type { CoverKind } from "#lib/covers";
import { lessonsSaid } from "#lib/lesson-count";
import Link from "#lib/link";
import { cn } from "#lib/utils";
import { Avatar } from "#parts/avatar";
import { CourseCover } from "#parts/course-cover";

export type { CoverKind };

export type CourseHeaderProps = {
  /** The course's number, so its cover can move from page to page. */
  id?: number;
  title: string;
  description?: string;
  /** Without `href` it is only named. */
  topic?: { name: string; href?: string };
  level?: { name: "Beginner" | "Intermediate" | "Advanced"; href?: string };
  author?: { name: string; image?: string; href?: string };
  lessonCount?: number;
  /** Said when there are more than one. */
  chapterCount?: number;
  cover?: CoverKind;
  /** The author's own picture, as the server sends it. It is shown instead of the default cover. */
  picture?: { src: string; width: number; height: number; across: number; down: number; zoom: number } | null;
  /** What to do, usually a StartReading. */
  action?: ReactNode;
};

/* Where the count of lessons stands on a default cover, clear of its shapes. */
const counts: Record<CoverKind, string> = {
  indigo: "left-5 bg-brand-white",
  sky: "right-5 bg-brand-white",
  soft: "left-5 bg-brand-sky",
  close: "left-5 bg-brand-sky",
};

/** What a course is: its cover and its facts, beside or above its lessons. It draws the page's h1. */
export function CourseHeader({ id, title, description, topic, level, author, lessonCount, chapterCount = 1, cover = "indigo", picture, action }: CourseHeaderProps) {
  const lessons = lessonCount === undefined ? undefined : lessonCount === 0 ? "no lessons yet" : `${lessonsSaid(lessonCount)}${chapterCount > 1 ? ` in ${chapterCount} chapters` : ""}`;
  const fact = (each: { name: string; href?: string } | undefined) =>
    each &&
    (each.href ? (
      <Link key={each.name} href={each.href} className="rounded-sm py-0.5 wrap-anywhere underline underline-offset-[3px] hover:text-foreground">
        {each.name}
      </Link>
    ) : (
      <bdi key={each.name} className="wrap-anywhere">
        {each.name}
      </bdi>
    ));
  const facts = [fact(topic), fact(level), lessons && <span key="lessons">{lessons}</span>].filter(Boolean);
  const name = author && (
    <>
      <Avatar name={author.name} src={author.image} size="sm" decorative />
      <bdi className="min-w-0 pt-1 font-semibold text-foreground wrap-anywhere">{author.name}</bdi>
    </>
  );
  // A CourseCover is given more than it takes today, so it can show the picture once it knows how.
  const art: { kind: CoverKind; picture?: CourseHeaderProps["picture"] } = { kind: cover, picture };

  return (
    <div className="grid min-w-0 content-start grid-cols-1 gap-5 min-[40rem]:max-[64rem]:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] min-[40rem]:max-[64rem]:items-start min-[40rem]:max-[64rem]:gap-8">
      <div
        className="@container relative aspect-[2/1] min-w-0 overflow-hidden rounded-leaf-cover min-[64rem]:rounded-leaf-front"
        style={id === undefined ? undefined : { viewTransitionName: `course-${id}` }}
      >
        {picture ? (
          <div className="h-full *:h-full">
            <CourseCover {...art} />
          </div>
        ) : (
          // The card's own cover, made as large as the frame: the ratio of the two widths, worked out by the style sheet.
          <div className="absolute top-0 left-0 h-[9.5rem] w-[19rem] origin-top-left [scale:tan(atan2(100cqw,19rem))] [&>[aria-hidden]]:h-full">
            <CourseCover {...art} />
            {lessonCount !== undefined && (
              <span className={cn("absolute bottom-3 rounded-[4px_10px_10px_10px] px-2.5 py-0.5 text-meta font-semibold whitespace-nowrap text-brand-ink", counts[cover])}>
                {lessonsSaid(lessonCount)}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3 min-[64rem]:gap-3.5">
        {/* A very long title steps down a size, so the page still starts with the course and not only its name. */}
        <h1 className={cn("max-w-full self-stretch wrap-anywhere", [...title].length > 70 ? "text-h2" : "text-title")}>{title}</h1>
        {description && <p className="max-w-[40rem] self-stretch text-read text-muted-foreground wrap-anywhere">{description}</p>}
        {author && (
          <div className="flex max-w-full min-w-0 items-start gap-1.5">
            <span className="pt-1 text-muted-foreground">By</span>
            {author.href ? (
              <Link href={author.href} className="flex min-w-0 items-start gap-2 rounded-md hover:underline pointer-coarse:pb-2">
                {name}
              </Link>
            ) : (
              <span className="flex min-w-0 items-start gap-2">{name}</span>
            )}
          </div>
        )}
        {facts.length > 0 && <p className="text-muted-foreground">{facts.flatMap((each, at) => (at ? [", ", each] : [each]))}</p>}
        {action && <div className="mt-2 flex w-full min-w-0 flex-col">{action}</div>}
      </div>
    </div>
  );
}
