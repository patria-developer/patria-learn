import Link from "#lib/link";
import { cn } from "#lib/utils";

export type Lesson = { id: string; title: string; href: string; current?: boolean };
export type Chapter = { id: string; title: string; lessons: Lesson[] };

export type LessonListProps = {
  chapters: Chapter[];
  courseTitle?: string;
  courseHref?: string;
  label?: string;
};

/** A course's chapters and lessons. Lessons are numbered through the whole course. */
export function LessonList({ chapters, courseTitle, courseHref, label = "Lessons" }: LessonListProps) {
  const before = chapters.map((_, index) => chapters.slice(0, index).reduce((sum, chapter) => sum + chapter.lessons.length, 0));
  return (
    <nav aria-label={label} className="min-w-0">
      {courseTitle && (
        <p className="px-2 text-base font-extrabold leading-tight tracking-[-0.025em]">
          {courseHref ? (
            <Link href={courseHref} className="rounded-sm hover:underline pointer-coarse:inline-block pointer-coarse:py-3">
              <bdi>{courseTitle}</bdi>
            </Link>
          ) : (
            <bdi>{courseTitle}</bdi>
          )}
        </p>
      )}
      {chapters.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">No lessons yet.</p>}
      {chapters.map((chapter, chapterIndex) => (
        <div key={chapter.id} className="[&:first-child>p]:pt-0">
          <p className="px-2 pt-3.5 pb-1 text-[0.78125rem] font-semibold text-muted-foreground">
            {chapterIndex + 1}. <bdi>{chapter.title}</bdi>
          </p>
          {/* Named without an id: a SidebarLayout draws this list twice, and server parts would repeat the id. */}
          <ol aria-label={`${chapterIndex + 1}. ${chapter.title}`}>
            {chapter.lessons.map((lesson, index) => (
              <li key={lesson.id}>
                <Link
                  href={lesson.href}
                  aria-current={lesson.current ? "page" : undefined}
                  className={cn(
                    "flex items-baseline gap-2 px-2 py-[7px] text-[0.90625rem] leading-snug pointer-coarse:py-3",
                    lesson.current ? "rounded-leaf bg-accent font-semibold text-accent-foreground forced-colors:underline" : "rounded-md hover:bg-accent/50",
                  )}
                >
                  <span className="min-w-5 shrink-0 text-[0.78125rem] tabular-nums">{(before[chapterIndex] ?? 0) + index + 1}</span>
                  <span className="min-w-0">{lesson.title}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </nav>
  );
}
